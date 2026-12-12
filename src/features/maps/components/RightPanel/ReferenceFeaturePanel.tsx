'use client';

import { useMapLayersStore } from '@/stores/mapLayersStore';
import type { SelectedFeature } from '@/features/maps/types';
import { MC } from '../../mapColors';
import { MetaRow, SectionHeader } from './LayerStylePanel';

function prettyValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(4)));
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}

/**
 * Read-only attributes of one feature of a reference layer. Values come straight from the
 * vector tile, so only the attributes the layer carries are shown; there is nothing to edit,
 * verify or delete (the data is global).
 */
export function ReferenceFeaturePanel({ feature }: { feature: SelectedFeature }) {
  const layer = useMapLayersStore((s) => (feature.layerId ? s.layers[feature.layerId] : undefined));
  const meta = layer?.reference;

  // Declared fields first, in the order the tileset lists them; then anything else the tile has.
  const declared = meta ? Object.keys(meta.fields) : [];
  const extra = Object.keys(feature.properties).filter((k) => !k.startsWith('_') && !declared.includes(k));
  const rows = [...declared, ...extra]
    .filter((k) => k in feature.properties)
    .map((k) => [k, feature.properties[k]] as const);

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 14 }}>
      {meta && (
        <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: MC.sectionLabel, marginBottom: 8 }}>
          {meta.title}
        </div>
      )}
      <SectionHeader label={`Attributes (${rows.length})`} />
      {rows.length === 0 ? (
        <div style={{ fontSize: 11, color: MC.textMuted }}>This feature has no attributes.</div>
      ) : (
        rows.map(([key, value]) => <MetaRow key={key} label={key} value={prettyValue(value)} />)
      )}
      {meta?.license && (
        <div style={{ fontSize: 10, color: MC.textMuted, marginTop: 12 }}>Licence: {meta.license}</div>
      )}
    </div>
  );
}
