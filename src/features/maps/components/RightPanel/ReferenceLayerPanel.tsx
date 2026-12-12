'use client';

import { ExternalLink } from 'lucide-react';
import { useMapLayersStore } from '@/stores/mapLayersStore';
import { MC } from '../../mapColors';
import { MetaRow, SectionHeader, StyleRow } from './LayerStylePanel';

const GEOMETRY_LABEL: Record<string, string> = {
  Point: 'Points',
  LineString: 'Lines',
  Polygon: 'Polygons',
  Mixed: 'Mixed geometry',
};

/**
 * Right panel for a public reference layer: what it is (source, licence, attribution),
 * its attribute fields, and the style controls. The layer is read-only: its data is the
 * same for every organization and is changed by platform admins, not on the map.
 */
export function ReferenceLayerPanel({ layerId }: { layerId: string }) {
  const layer = useMapLayersStore((s) => s.layers[layerId]);
  const setLayerStyle = useMapLayersStore((s) => s.setLayerStyle);
  const setLayerOpacity = useMapLayersStore((s) => s.setLayerOpacity);

  const meta = layer?.reference;
  if (!layer || !meta) return null;
  const style = layer.style;
  const isVector = meta.format === 'mvt';
  const fields = Object.entries(meta.fields);
  const showFill = meta.geometryType !== 'LineString';
  const showRadius = meta.geometryType === 'Point' || meta.geometryType === 'Mixed';

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 14 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: MC.text, marginBottom: 4 }}>{meta.title}</div>
      {meta.description && (
        <div style={{ fontSize: 11, color: MC.textMuted, lineHeight: 1.5, marginBottom: 12 }}>{meta.description}</div>
      )}

      <div style={{ marginBottom: 16 }}>
        <SectionHeader label="About" />
        <MetaRow label="Type" value={isVector ? (meta.geometryType ? GEOMETRY_LABEL[meta.geometryType] ?? meta.geometryType : 'Vector') : `Raster (${meta.format})`} />
        {layer.tileMinZoom !== undefined && layer.tileMaxZoom !== undefined && (
          <MetaRow label="Zoom range" value={`${layer.tileMinZoom} – ${layer.tileMaxZoom}`} />
        )}
        {meta.license && <MetaRow label="Licence" value={meta.license} />}
        {meta.sourceUrl && (
          <MetaRow
            label="Source"
            value={
              <a href={meta.sourceUrl} target="_blank" rel="noopener noreferrer"
                style={{ color: MC.accent, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                Open <ExternalLink size={10} />
              </a>
            }
          />
        )}
        {meta.attribution && (
          <div
            style={{ fontSize: 10, color: MC.textMuted, marginTop: 6, lineHeight: 1.4 }}
            // The credit line is HTML from the tileset metadata (links to the publisher).
            dangerouslySetInnerHTML={{ __html: meta.attribution }}
          />
        )}
      </div>

      {isVector && (
        <div style={{ marginBottom: 16 }}>
          <SectionHeader label={`Attributes (${fields.length})`} />
          {fields.length === 0 ? (
            <div style={{ fontSize: 10, color: MC.textMuted }}>This layer has no attributes.</div>
          ) : (
            fields.map(([name, type]) => <MetaRow key={name} label={name} value={type} />)
          )}
          <div style={{ fontSize: 10, color: MC.textMuted, marginTop: 6 }}>Click a feature on the map to see its values.</div>
        </div>
      )}

      <SectionHeader label="Style" />
      {isVector && (
        <>
          <div style={{ marginBottom: 14 }}>
            <div
              style={{
                height: 28, borderRadius: 4,
                background: showFill ? style.fillColor : 'transparent',
                opacity: showFill ? Math.max(style.fillOpacity, 0.15) : 1,
                border: `${style.weight}px solid ${style.color}`,
              }}
            />
          </div>

          <StyleRow label={showFill ? 'Stroke Color' : 'Line Color'}>
            <ColorInput value={style.color} label="Stroke color" onChange={(color) => setLayerStyle(layerId, { color })} />
          </StyleRow>

          {showFill && (
            <>
              <StyleRow label="Fill Color">
                <ColorInput value={style.fillColor} label="Fill color" onChange={(fillColor) => setLayerStyle(layerId, { fillColor })} />
              </StyleRow>
              <StyleRow label={`Fill Opacity: ${Math.round(style.fillOpacity * 100)}%`}>
                <input type="range" min={0} max={100} value={Math.round(style.fillOpacity * 100)} aria-label="Fill opacity"
                  onChange={(e) => setLayerStyle(layerId, { fillOpacity: Number(e.target.value) / 100 })}
                  style={{ width: '100%', accentColor: MC.accent, cursor: 'pointer' }} />
              </StyleRow>
            </>
          )}

          <StyleRow label={`${showFill ? 'Stroke' : 'Line'} Weight: ${style.weight}px`}>
            <input type="range" min={0.5} max={5} step={0.5} value={style.weight} aria-label="Stroke weight"
              onChange={(e) => setLayerStyle(layerId, { weight: Number(e.target.value) })}
              style={{ width: '100%', accentColor: MC.accent, cursor: 'pointer' }} />
          </StyleRow>

          {showRadius && (
            <StyleRow label={`Point Radius: ${style.radius}px`}>
              <input type="range" min={2} max={14} step={1} value={style.radius} aria-label="Point radius"
                onChange={(e) => setLayerStyle(layerId, { radius: Number(e.target.value) })}
                style={{ width: '100%', accentColor: MC.accent, cursor: 'pointer' }} />
            </StyleRow>
          )}
        </>
      )}

      <StyleRow label={`Layer Opacity: ${Math.round(layer.opacity * 100)}%`}>
        <input type="range" min={0} max={100} value={Math.round(layer.opacity * 100)} aria-label="Layer opacity"
          onChange={(e) => setLayerOpacity(layerId, Number(e.target.value) / 100)}
          style={{ width: '100%', accentColor: MC.accent, cursor: 'pointer' }} />
      </StyleRow>
    </div>
  );
}

function ColorInput({ value, label, onChange }: { value: string; label: string; onChange: (v: string) => void }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <input type="color" value={value} aria-label={label} onChange={(e) => onChange(e.target.value)}
        style={{ width: 32, height: 24, borderRadius: 3, border: `1px solid ${MC.border}`, background: 'transparent', cursor: 'pointer', padding: 0 }} />
      <span style={{ fontSize: 11, color: MC.textMuted, fontFamily: 'monospace' }}>{value}</span>
    </div>
  );
}
