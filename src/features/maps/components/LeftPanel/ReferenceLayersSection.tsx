'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type L from 'leaflet';
import { qk } from '@/lib/query-keys';
import {
  referenceLayersApi,
  type ReferenceLayer,
  type ReferenceLayerAttribute,
  type ReferenceLayerFilter,
  type ReferenceLayerSource,
  type ReferenceLayerStyle,
} from '@/lib/api/reference-layers';
import { getMapManager } from '../../MapManager';
import { MC } from '../../mapColors';
import { referenceLayerColour, referenceLayerLegend } from '../../referenceLayerStyles';
import { useIsCompact } from '@/hooks/use-mobile';

/**
 * Global, read-only reference layers from the public catalog (shared by every
 * organization). Toggling adds or removes a VectorGrid directly on the map;
 * the credit line goes to Leaflet's attribution control.
 * Styles and filters are the project's (project_layers): a change saves to the
 * project and adds the layer to it; the catalog's default style is the fallback.
 * Layers are tracked outside the component so a panel remount (e.g. crossing
 * the compact breakpoint) keeps them; leaving the editor destroys the map and
 * the layers with it, and isOn() then reads false.
 * ponytail: on/off state is per session, not saved with the map. Persist it in
 * map_layers if users need reference layers restored on reload.
 */
const layersByName = new Map<string, L.Layer>();

export function isReferenceLayerOn(name: string): boolean {
  const layer = layersByName.get(name);
  const map = getMapManager().getMap();
  return !!(layer && map?.hasLayer(layer));
}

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
  const queryClient = useQueryClient();
  const linked = new Set((links ?? []).map((l) => l.name));
  const styles: Record<string, ReferenceLayerStyle> = Object.fromEntries(
    (links ?? []).map((l) => [l.name, l.style_override]),
  );
  const filters: Record<string, ReferenceLayerFilter | null> = Object.fromEntries(
    (links ?? []).map((l) => [l.name, l.filter]),
  );
  const [settingsFor, setSettingsFor] = useState<string | null>(null);
  const saveTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const isCompact = useIsCompact();
  // Re-render after a toggle or map zoom; the map itself holds the truth.
  const [toggleVersion, setToggleVersion] = useState(0);
  const [, setZoomTick] = useState(0);

  useEffect(() => {
    const map = getMapManager().getMap();
    if (!map) return;
    const onZoomEnd = () => setZoomTick((t) => t + 1);
    map.on('zoomend', onZoomEnd);
    return () => {
      map.off('zoomend', onZoomEnd);
    };
  }, [toggleVersion, data]);

  /** Build the Leaflet layer for a reference layer in the user's style: boxes or heatmap. */
  const makeLayer = (ref: ReferenceLayer, style: ReferenceLayerStyle | undefined) => {
    const base = {
      layerName: ref.name,
      attribution: ref.attribution,
      minZoom: ref.minzoom,
      maxNativeZoom: ref.maxzoom,
    };
    const density = referenceLayersApi.densityTileUrlTemplate(ref);
    if (style?.mode === 'heatmap' && density) {
      // undefined: the user never picked, so use the layer's default; null: count features.
      const weight = style.heatmap?.weight === undefined ? ref.default_weight : style.heatmap.weight;
      return getMapManager().createReferenceHeatmap({
        ...base,
        // The point tiles start at zoom 0, so the heatmap shows zoomed out even where the
        // boxes start later.
        minZoom: 0,
        layerName: `${ref.name}_density`,
        tileUrl: density,
        colour: referenceLayerColour(ref.style, style),
        opacity: style.opacity ?? 0.9,
        radius: style.heatmap?.radius ?? 18,
        weighted: !!weight,
        weightRef: ref.attributes.find((a) => a.name === weight)?.max ?? undefined,
        countRef: ref.count_max ?? undefined,
        // Only the colour carries over: the opacity slider in heatmap mode is the heatmap's.
        boxes: {
          tileUrl: referenceLayersApi.tileUrlTemplate(ref),
          layerName: ref.name,
          defaults: ref.style,
          style: { colour: style.colour },
          filter: filters[ref.name],
        },
      });
    }
    return getMapManager().createReferenceLayer({
      ...base,
      tileUrl: referenceLayersApi.tileUrlTemplate(ref),
      defaults: ref.style,
      style,
      filter: filters[ref.name],
    });
  };

  /** Swap a visible layer for one in the new style, keeping its place on the map. */
  const redraw = (ref: ReferenceLayer, style: ReferenceLayerStyle | undefined) => {
    const map = getMapManager().getMap();
    const existing = layersByName.get(ref.name);
    if (!map || !existing || !map.hasLayer(existing)) return;
    existing.remove();
    const layer = makeLayer(ref, style);
    if (!layer) return;
    layer.addTo(map);
    layersByName.set(ref.name, layer);
    setToggleVersion((v) => v + 1);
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

  const toggle = (ref: ReferenceLayer) => {
    const map = getMapManager().getMap();
    if (!map) return;
    const existing = layersByName.get(ref.name);
    layersByName.delete(ref.name);
    if (existing && map.hasLayer(existing)) {
      existing.remove();
      setToggleVersion((v) => v + 1);
      return;
    }
    const layer = makeLayer(ref, styles[ref.name]);
    if (!layer) return;
    layer.addTo(map);
    layersByName.set(ref.name, layer);
    setToggleVersion((v) => v + 1);
  };

  if (!data?.items.length) return null;

  const mapZoom = getMapManager().getMap()?.getZoom();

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
        const on = isReferenceLayerOn(ref.name);
        const style = styles[ref.name];
        const heatmapOn = style?.mode === 'heatmap' && !!ref.density_tile_url;
        const belowMinZoom = on && !heatmapOn && mapZoom !== undefined && mapZoom < ref.minzoom;
        const colour = referenceLayerColour(ref.style, style);
        const legend = referenceLayerLegend(ref.style);
        const customised = !!style && Object.keys(style).length > 0;
        const open = settingsFor === ref.name;
        return (
          <div key={ref.name}>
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
              onChange={() => toggle(ref)}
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
            <span style={{ flex: 1, minWidth: 0 }}>
              {ref.title}
              {belowMinZoom && (
                <span style={{ marginLeft: 6, fontSize: 10, color: MC.textMuted, whiteSpace: 'nowrap' }}>
                  zoom in to see
                </span>
              )}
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
