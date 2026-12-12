'use client';

import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { qk } from '@/lib/query-keys';
import {
  referenceLayersApi,
  type ReferenceLayer,
  type ReferenceLayerAttribute,
  type ReferenceLayerSource,
  type ReferenceLayerStyle,
} from '@/lib/api/reference-layers';
import { useMapLayersStore } from '@/stores/mapLayersStore';
import { MC } from '../../mapColors';
import { referenceLayerColour, referenceLayerLegend } from '../../referenceLayerStyles';
import { projectHeatmap, projectLayerStyle, referenceLayerKey } from '../../utils/referenceLayer';
import { useIsCompact } from '@/hooks/use-mobile';

/**
 * Catalog of the public reference layers (global, read-only, shared by every organization).
 * Ticking one adds it to the map as a normal layer: it gets a card in the draw-order list
 * above (visibility, opacity, order, zoom-to, remove), its style and attribute panels, and
 * is saved with the map. Unticking removes it from this map only.
 *
 * "Style" here is the project's (project_layers): colour, opacity and heatmap, saved for
 * every map of the project and applied to the layer on this map. Styles resolve as the
 * map's own style, then the project's, then the catalog's default.
 */
export function ReferenceLayersSection({ projectId }: { projectId: string }) {
  const { data } = useQuery({
    queryKey: qk.referenceLayers.list(),
    queryFn: referenceLayersApi.list,
    staleTime: Infinity,
  });
  const linksKey = qk.referenceLayers.projectLinks(projectId);
  const { data: links } = useQuery({
    queryKey: linksKey,
    queryFn: () => referenceLayersApi.projectLinks(projectId),
    staleTime: Infinity,
    enabled: !!projectId,
  });
  const mapLayers = useMapLayersStore((s) => s.layers);
  const addReferenceLayer = useMapLayersStore((s) => s.addReferenceLayer);
  const removeLayer = useMapLayersStore((s) => s.removeLayer);
  const setLayerStyle = useMapLayersStore((s) => s.setLayerStyle);
  const queryClient = useQueryClient();
  const linked = new Set((links ?? []).map((l) => l.name));
  const styles: Record<string, ReferenceLayerStyle> = Object.fromEntries(
    (links ?? []).map((l) => [l.name, l.style_override]),
  );
  const filters = Object.fromEntries((links ?? []).map((l) => [l.name, l.filter]));
  const [settingsFor, setSettingsFor] = useState<string | null>(null);
  const saveTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const isCompact = useIsCompact();

  /** Apply the project's style to the layer if it is on this map (the map then saves it). */
  const redraw = (ref: ReferenceLayer, style: ReferenceLayerStyle | undefined) => {
    const id = referenceLayerKey(ref.id);
    if (!useMapLayersStore.getState().layers[id]) return;
    const base = {
      color: ref.style?.colour ?? '#0e7490',
      fillColor: ref.style?.colour ?? '#0e7490',
      fillOpacity: ref.style?.fill ? (ref.style.fill_opacity ?? 0.2) : 0,
    };
    setLayerStyle(id, { ...base, ...projectLayerStyle(ref, style) });
    useMapLayersStore.getState().setReferenceMeta(id, { heatmap: projectHeatmap(ref, style) });
  };

  /** Show the project's style in the cache at once (the save follows). */
  const setCachedStyle = (ref: ReferenceLayer, next: ReferenceLayerStyle) => {
    const now = new Date().toISOString();
    const rest = (links ?? []).filter((l) => l.name !== ref.name);
    const current = (links ?? []).find((l) => l.name === ref.name);
    queryClient.setQueryData(linksKey, [
      ...rest,
      current
        ? { ...current, style_override: next }
        : {
            project_id: projectId, reference_layer_id: ref.id, name: ref.name,
            style_override: next, filter: null, added_at: now, updated_at: now,
          },
    ]);
  };

  const saveStyle = (ref: ReferenceLayer, next: ReferenceLayerStyle) =>
    referenceLayersApi.setProjectStyle(projectId, ref.name, next).catch(() => {
      toast.error('Could not save the layer style for this project. Members and admins can change it.');
      queryClient.invalidateQueries({ queryKey: linksKey });
    });

  /** Apply a style change now, and save it for the project a moment later. */
  const changeStyle = (ref: ReferenceLayer, next: ReferenceLayerStyle) => {
    setCachedStyle(ref, next);
    redraw(ref, next);
    clearTimeout(saveTimers.current.get(ref.name));
    saveTimers.current.set(ref.name, setTimeout(() => void saveStyle(ref, next), 400));
  };

  const resetStyle = (ref: ReferenceLayer) => {
    clearTimeout(saveTimers.current.get(ref.name));
    setCachedStyle(ref, {});
    redraw(ref, undefined);
    void saveStyle(ref, {});
  };

  const addToProject = (ref: ReferenceLayer) => {
    setCachedStyle(ref, styles[ref.name] ?? {});
    void saveStyle(ref, styles[ref.name] ?? {});
  };

  const removeFromProject = (ref: ReferenceLayer) => {
    clearTimeout(saveTimers.current.get(ref.name));
    queryClient.setQueryData(linksKey, (links ?? []).filter((l) => l.name !== ref.name));
    redraw(ref, undefined);
    referenceLayersApi.removeFromProject(projectId, ref.name).catch(() => {
      toast.error('Could not remove the layer from this project.');
      queryClient.invalidateQueries({ queryKey: linksKey });
    });
  };

  const toggle = (ref: ReferenceLayer, onMap: boolean) => {
    if (onMap) {
      removeLayer(referenceLayerKey(ref.id));
      return;
    }
    const style = styles[ref.name];
    addReferenceLayer(ref, {
      style: projectLayerStyle(ref, style),
      meta: { filter: filters[ref.name] ?? null, heatmap: projectHeatmap(ref, style) },
    });
  };

  if (!data?.items.length) return null;

  return (
    // In the compact bottom sheet, Leaflet's scale bar (z 1000) sits over the
    // sheet's last rows; the extra bottom padding keeps these rows above it.
    <div role="group" aria-label="Reference layers" style={{ padding: isCompact ? '8px 0 48px' : '8px 0 4px' }}>
      {[
        { title: 'This project', items: data.items.filter((r) => linked.has(r.name)) },
        { title: linked.size ? 'Public catalog' : 'Reference layers', items: data.items.filter((r) => !linked.has(r.name)) },
      ].filter((g) => g.items.length).map((group) => (
      <div key={group.title}>
      <div style={SECTION_LABEL}>{group.title}</div>
      {group.items.map((ref) => {
        const on = !!mapLayers[referenceLayerKey(ref.id)];
        const style = styles[ref.name];
        const colour = referenceLayerColour(ref.style, style);
        const legend = referenceLayerLegend(ref.style);
        const customised = !!style && Object.keys(style).length > 0;
        const open = settingsFor === ref.name;
        return (
          <div key={ref.id}>
          <label
            title={ref.description ?? undefined}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '5px 12px',
              fontSize: 12,
              color: MC.textSecondary,
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={on}
              onChange={() => toggle(ref, on)}
            />
            <span
              aria-hidden
              style={{
                width: 10,
                height: 10,
                borderRadius: 2,
                flexShrink: 0,
                background: legend.length > 1 && !style?.colour
                  ? `linear-gradient(135deg, ${legend[0].color} 50%, ${legend[1].color} 50%)`
                  : colour,
              }}
            />
            <span style={{ flex: 1, minWidth: 0 }}>{ref.title}</span>
            <span style={{ fontSize: 9, color: MC.textMuted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              {ref.format === 'mvt' ? (ref.geometry_type ?? 'vector') : 'raster'}
            </span>
            <button
              type="button"
              aria-label={`Style ${ref.title}`}
              aria-expanded={open}
              onClick={(e) => { e.preventDefault(); setSettingsFor(open ? null : ref.name); }}
              style={{ fontSize: 10, color: MC.textMuted, background: 'none', border: 'none', cursor: 'pointer', padding: '0 2px' }}
            >
              {customised ? 'Style *' : 'Style'}
            </button>
          </label>
          {open && (
            <>
              <StyleControls
                attributes={ref.attributes}
                hasHeatmap={!!ref.density_tile_url}
                defaultWeight={ref.default_weight ?? null}
                style={style}
                colour={colour}
                onChange={(next) => changeStyle(ref, next)}
                onReset={() => resetStyle(ref)}
              />
              <div style={{ padding: '0 12px 8px 34px', display: 'grid', gap: 6 }}>
                {ref.source && <SourceInfo source={ref.source} />}
                <button
                  type="button"
                  onClick={() => (linked.has(ref.name) ? removeFromProject(ref) : addToProject(ref))}
                  style={{ ...ROW, background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline', padding: 0 }}
                >
                  {linked.has(ref.name) ? 'Remove from this project' : 'Add to this project'}
                </button>
              </div>
            </>
          )}
          </div>
        );
      })}
      </div>
      ))}
    </div>
  );
}

const SECTION_LABEL = {
  padding: '4px 10px 6px',
  fontSize: 9,
  fontWeight: 700,
  letterSpacing: '0.1em',
  textTransform: 'uppercase',
  color: MC.sectionLabel,
} as const;

const COMMERCIAL_LABEL: Record<ReferenceLayerSource['commercial'], string> = {
  yes: 'Commercial use allowed',
  no: 'Non-commercial use only',
  unclear: 'Commercial use not confirmed',
};

/** Publisher, licence and what it allows, from the catalog. */
function SourceInfo({ source }: { source: ReferenceLayerSource }) {
  const terms = source.license.terms_url;
  return (
    <div style={{ fontSize: 10, color: MC.textMuted, lineHeight: 1.4 }}>
      <div>
        Source:{' '}
        {source.url ? (
          <a href={source.url} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>{source.publisher}</a>
        ) : source.publisher}
        {source.version ? `, ${source.version}` : ''}
      </div>
      <div>
        Licence:{' '}
        {terms ? (
          <a href={terms} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>
            {source.license.spdx ?? 'terms'}
          </a>
        ) : (source.license.spdx ?? 'see source')}
        {' · '}
        <span style={{ color: source.commercial === 'no' ? '#b91c1c' : undefined }}>
          {COMMERCIAL_LABEL[source.commercial]}
        </span>
      </div>
      {source.access === 'restricted' && <div>Access is restricted: request the data from the publisher.</div>}
    </div>
  );
}

const ROW = { display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: MC.textSecondary } as const;

/** Colour, opacity and, for layers with heatmap tiles, boxes or heatmap with radius and weight. */
export function StyleControls({ attributes, hasHeatmap, defaultWeight = null, countLabel = 'Number of areas', style, colour, onChange, onReset }: {
  attributes: ReferenceLayerAttribute[];
  hasHeatmap: boolean;
  defaultWeight?: string | null;
  countLabel?: string;
  style: ReferenceLayerStyle | undefined;
  colour: string;
  onChange: (next: ReferenceLayerStyle) => void;
  onReset: () => void;
}) {
  const s = style ?? {};
  const heat = s.mode === 'heatmap';
  const weights = attributes.filter((a) => a.weight);
  return (
    <div style={{ padding: '2px 12px 8px 34px', display: 'grid', gap: 6 }}>
      <label style={ROW}>
        Colour
        <input type="color" value={colour} onChange={(e) => onChange({ ...s, colour: e.target.value })} />
      </label>
      <label style={ROW}>
        Opacity
        <input
          type="range" min={0.1} max={1} step={0.05}
          value={s.opacity ?? (heat ? 0.9 : 0.2)}
          onChange={(e) => onChange({ ...s, opacity: Number(e.target.value) })}
        />
      </label>
      {hasHeatmap && (
        <>
          <label style={ROW}>
            <input
              type="checkbox" checked={heat}
              onChange={(e) => onChange({ ...s, mode: e.target.checked ? 'heatmap' : 'boxes' })}
            />
            Show as heatmap
          </label>
          {heat && (
            <>
              <label style={ROW}>
                Radius
                <input
                  type="range" min={6} max={40} step={2} value={s.heatmap?.radius ?? 18}
                  onChange={(e) => onChange({ ...s, heatmap: { ...s.heatmap, radius: Number(e.target.value) } })}
                />
              </label>
              {weights.length > 0 && (
                <label style={ROW}>
                  Weight
                  <select
                    value={(s.heatmap?.weight === undefined ? defaultWeight : s.heatmap.weight) ?? ''}
                    onChange={(e) => onChange({ ...s, heatmap: { ...s.heatmap, weight: e.target.value || null } })}
                  >
                    <option value="">{countLabel}</option>
                    {weights.map((a) => <option key={a.name} value={a.name}>{a.label}{a.unit ? ` (${a.unit})` : ''}</option>)}
                  </select>
                </label>
              )}
            </>
          )}
        </>
      )}
      <button type="button" onClick={onReset} style={{ ...ROW, background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>
        Reset to default
      </button>
    </div>
  );
}
