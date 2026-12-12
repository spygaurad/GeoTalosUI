'use client';

import { ArrowLeftRight } from 'lucide-react';
import { useMapLayersStore } from '@/stores/mapLayersStore';
import { useMapStore, type BasemapId } from '@/stores/mapStore';
import type { AoiCompareSideStatus } from '../../types';
import { MC } from '../../mapColors';

const BASEMAPS: { id: BasemapId; label: string }[] = [
  { id: 'satellite', label: 'Satellite basemap' },
  { id: 'osm', label: 'Street basemap' },
  { id: 'light', label: 'Light basemap' },
  { id: 'dark', label: 'Dark basemap' },
];

export interface CompareDataset {
  id: string;
  name: string;
}

interface Props {
  /** Datasets selected on the AOI — the choices for each side besides the basemaps. */
  datasets: CompareDataset[];
  /** 'nav' = dark timeline bar colours, 'panel' = right-panel colours. */
  tone?: 'panel' | 'nav';
}

const NONE = '';

/**
 * Left / right source pickers for the AOI compare slider. Each side is a basemap
 * or one of the AOI's datasets; compare is on once both sides are chosen. For
 * datasets, the item nearest to the playback date is shown — the status lines
 * say which item that is and how far it is from the date.
 */
export function AoiCompareControls({ datasets, tone = 'panel' }: Props) {
  const left = useMapLayersStore((s) => s.aoiCompareLeft);
  const right = useMapLayersStore((s) => s.aoiCompareRight);
  const status = useMapLayersStore((s) => s.aoiCompareStatus);
  const pins = useMapLayersStore((s) => s.aoiComparePins);
  const frames = useMapLayersStore((s) => s.aoiTimelineFrames);
  const enabled = useMapLayersStore((s) => s.aoiCompareEnabled);
  const activeBasemapId = useMapStore((s) => s.activeBasemapId);
  const setActiveBasemapId = useMapStore((s) => s.setActiveBasemapId);

  const text = tone === 'nav' ? MC.navText : MC.text;
  const muted = tone === 'nav' ? MC.navTextMuted : MC.textMuted;
  const border = tone === 'nav' ? MC.navBorder : MC.border;
  const bg = tone === 'nav' ? MC.navBg : MC.inputBg;

  const toValue = (src: string | null): string => {
    if (!src) return NONE;
    if (src === 'basemap') return `basemap:${activeBasemapId}`;
    return src;
  };

  const setSide = (side: 'left' | 'right', value: string) => {
    let src: string | null;
    if (value === NONE) {
      src = null;
    } else if (value.startsWith('basemap:')) {
      setActiveBasemapId(value.slice('basemap:'.length) as BasemapId);
      src = 'basemap';
    } else {
      src = value;
    }
    const st = useMapLayersStore.getState();
    useMapLayersStore.getState().setAoiCompareSides(
      side === 'left' ? src : st.aoiCompareLeft,
      side === 'right' ? src : st.aoiCompareRight,
    );
  };

  const swap = () => {
    const st = useMapLayersStore.getState();
    const { left: pl, right: pr } = st.aoiComparePins;
    st.setAoiCompareSides(right, left);
    st.setAoiComparePin('left', pr);
    st.setAoiComparePin('right', pl);
  };

  /** Items of a dataset that playback knows about (empty until playback starts). */
  const itemsFor = (datasetId: string) => {
    const out: { stacItemId: string; datetime: string }[] = [];
    for (const f of frames) {
      for (const it of f.items) {
        if (it.datasetId === datasetId) out.push({ stacItemId: it.stacItemId, datetime: f.datetime });
      }
    }
    return out;
  };

  const selectStyle: React.CSSProperties = {
    width: '100%', minWidth: 0, fontSize: 11, padding: '3px 4px', borderRadius: 4,
    background: bg, color: text, border: `1px solid ${border}`, cursor: 'pointer',
  };

  const renderPin = (side: 'left' | 'right', value: string | null) => {
    if (!value || value === 'basemap') return null;
    const items = itemsFor(value);
    if (items.length === 0) return null;
    return (
      <select
        aria-label={`${side === 'left' ? 'Left' : 'Right'} side date`}
        value={pins[side] ?? ''}
        onChange={(e) => useMapLayersStore.getState().setAoiComparePin(side, e.target.value || null)}
        style={{ ...selectStyle, marginTop: 4 }}
      >
        <option value="">Date: nearest to playback</option>
        {items.map((it) => (
          <option key={it.stacItemId} value={it.stacItemId}>{fmt(it.datetime)}</option>
        ))}
      </select>
    );
  };

  const renderSelect = (side: 'left' | 'right', value: string | null) => (
    <select
      aria-label={`${side === 'left' ? 'Left' : 'Right'} side of the compare slider`}
      value={toValue(value)}
      onChange={(e) => setSide(side, e.target.value)}
      style={selectStyle}
    >
      <option value={NONE}>— none —</option>
      <optgroup label="Basemap">
        {BASEMAPS.map((b) => (
          <option key={b.id} value={`basemap:${b.id}`}>{b.label}</option>
        ))}
      </optgroup>
      {datasets.length > 0 && (
        <optgroup label="AOI datasets">
          {datasets.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </optgroup>
      )}
    </select>
  );

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto minmax(0,1fr)', gap: 6, alignItems: 'end' }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 9, color: muted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          ◀ Left
          {renderSelect('left', left)}
          {renderPin('left', left)}
        </label>
        <button
          type="button"
          onClick={swap}
          disabled={!left && !right}
          title="Swap left and right"
          aria-label="Swap left and right"
          style={{
            height: 24, width: 26, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'transparent', color: text, border: `1px solid ${border}`, borderRadius: 4,
            cursor: !left && !right ? 'default' : 'pointer', opacity: !left && !right ? 0.4 : 1,
          }}
        >
          <ArrowLeftRight size={12} />
        </button>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 9, color: muted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Right ▶
          {renderSelect('right', right)}
          {renderPin('right', right)}
        </label>
      </div>

      {!enabled && (
        <p style={{ fontSize: 10, color: muted, margin: '6px 0 0' }}>
          Choose a source for both sides to show a draggable divider inside the AOI.
        </p>
      )}

      {enabled && (status.left || status.right) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 6 }}>
          <StatusLine side="Left" status={status.left} muted={muted} text={text} />
          <StatusLine side="Right" status={status.right} muted={muted} text={text} />
        </div>
      )}
    </div>
  );
}

function fmt(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function StatusLine({ side, status, muted, text }: {
  side: string;
  status: AoiCompareSideStatus | null;
  muted: string;
  text: string;
}) {
  if (!status) return null;
  let detail: string;
  let color = muted;
  switch (status.state) {
    case 'basemap':
      detail = 'basemap';
      break;
    case 'matched':
      detail = `${fmt(status.datetime)} · same date`;
      color = '#4caf50';
      break;
    case 'pinned':
      detail = `${fmt(status.datetime)} · pinned`;
      color = '#5c8ce0';
      break;
    case 'near':
    case 'far': {
      const d = status.deltaDays ?? 0;
      detail = `${fmt(status.datetime)} · ${d > 0 ? '+' : ''}${d} d from frame date`;
      color = status.state === 'far' ? '#e05c5c' : '#e6a23c';
      break;
    }
    default:
      detail = 'no items for this dataset in the AOI';
      color = '#e05c5c';
  }
  return (
    <div style={{ fontSize: 10, color: muted, display: 'flex', gap: 6, minWidth: 0 }}>
      <span style={{ flexShrink: 0 }}>{side}:</span>
      <span style={{ color: text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={status.label}>
        {status.label}
      </span>
      <span style={{ color, flexShrink: 0 }}>{detail}</span>
    </div>
  );
}
