'use client';

import { useState } from 'react';
import { HTTPError } from 'ky';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  referenceLayersApi,
  type CatalogSeedReport,
  type ReferenceLayerAdmin,
  type ReferenceSourceRecord,
} from '@/lib/api/reference-layers';
import { qk } from '@/lib/query-keys';

/**
 * Platform admin area for the public reference catalog: uploading .pmtiles files,
 * every layer's labels,
 * descriptor, default style, source and visibility, every source's licence and
 * commercial-use verdict, and the manifest seed. The API refuses all of it (403)
 * for anyone but admins of the platform organization, so this page asks the
 * API rather than guessing who may see it.
 */

const C = {
  bg: '#f5ede0',
  card: '#fff',
  border: 'rgba(140,109,44,0.15)',
  accent: '#8c6d2c',
  text: '#1a1208',
  muted: '#7a6040',
  danger: '#b91c1c',
  success: '#15803d',
  inputBg: '#faf8f4',
} as const;

const card = { background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, padding: 16 } as const;
const input = {
  width: '100%', padding: '6px 8px', fontSize: 12, borderRadius: 6,
  border: `1px solid ${C.border}`, background: C.inputBg, color: C.text,
} as const;
const button = {
  padding: '6px 12px', fontSize: 12, borderRadius: 6, border: `1px solid ${C.accent}`,
  background: C.accent, color: '#fff', cursor: 'pointer',
} as const;
const ghost = { ...button, background: 'transparent', color: C.accent } as const;

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

async function apiDetail(err: unknown): Promise<string> {
  if (err instanceof HTTPError) {
    try {
      const body = await err.response.json<{ detail?: unknown }>();
      return typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
    } catch {
      return `${err.response.status} ${err.response.statusText}`;
    }
  }
  return errorText(err);
}

export function CatalogAdmin() {
  const queryClient = useQueryClient();
  const layers = useQuery({ queryKey: qk.referenceLayers.admin(), queryFn: referenceLayersApi.adminList, retry: false });
  const sources = useQuery({ queryKey: qk.referenceLayers.sources(), queryFn: referenceLayersApi.sources });
  const [selected, setSelected] = useState<string | null>(null);
  const [report, setReport] = useState<CatalogSeedReport | null>(null);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: qk.referenceLayers.admin() });
    void queryClient.invalidateQueries({ queryKey: qk.referenceLayers.sources() });
    void queryClient.invalidateQueries({ queryKey: qk.referenceLayers.list() });
  };

  const seed = useMutation({
    mutationFn: referenceLayersApi.adminSeed,
    onSuccess: (r) => { setReport(r); refresh(); toast.success(`Seeded ${r.layers.length} layers`); },
    onError: async (err) => toast.error(`Seed failed: ${await apiDetail(err)}`),
  });

  if (layers.error instanceof HTTPError && layers.error.response.status === 403) {
    return (
      <main style={{ padding: 32, background: C.bg, minHeight: '100vh', color: C.text }}>
        <h1 style={{ fontSize: 20, fontWeight: 700 }}>Public catalog</h1>
        <p style={{ marginTop: 8, color: C.muted }}>
          Only admins of the platform organization manage the public catalog.
        </p>
      </main>
    );
  }

  const rows = layers.data ?? [];
  const byId = new Map(rows.map((l) => [l.id, l]));
  const sourceById = new Map((sources.data ?? []).map((s) => [s.id, s]));
  const current = rows.find((l) => l.name === selected) ?? null;

  return (
    <main style={{ padding: 32, background: C.bg, minHeight: '100vh', color: C.text }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, flex: 1 }}>Public catalog</h1>
        <button type="button" style={button} disabled={seed.isPending} onClick={() => seed.mutate()}>
          {seed.isPending ? 'Seeding…' : 'Seed from manifest'}
        </button>
      </div>

      <UploadCard
        onUploaded={async (seedAfter) => {
          if (seedAfter) {
            try {
              setReport(await referenceLayersApi.adminSeed());
            } catch (err) {
              toast.error(`Uploaded, but the seed failed: ${await apiDetail(err)}`);
            }
          }
          refresh();
        }}
      />

      {report && (
        <div style={{ ...card, marginBottom: 16, fontSize: 12 }}>
          <div>Layers: {report.layers.join(', ') || 'none'}</div>
          {report.missing_files.length > 0 && (
            <div style={{ color: C.danger, marginTop: 4 }}>Not found: {report.missing_files.join(', ')}</div>
          )}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(280px, 1fr) 2fr', gap: 16, alignItems: 'start' }}>
        <div style={card}>
          <div style={{ fontSize: 11, fontWeight: 700, color: C.muted, marginBottom: 8 }}>LAYERS</div>
          {layers.isLoading && <div style={{ fontSize: 12 }}>Loading…</div>}
          {rows.map((l) => {
            const parent = l.density_of ? byId.get(l.density_of) : null;
            const source = l.source_id ? sourceById.get(l.source_id) : null;
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => setSelected(l.name)}
                style={{
                  display: 'block', width: '100%', textAlign: 'left', padding: '6px 8px', borderRadius: 6,
                  border: 'none', cursor: 'pointer', fontSize: 12, color: C.text,
                  background: l.name === selected ? 'rgba(140,109,44,0.12)' : 'transparent',
                }}
              >
                <div style={{ fontWeight: 600 }}>
                  {l.title} {!l.is_active && <span style={{ color: C.muted, fontWeight: 400 }}>(hidden)</span>}
                </div>
                <div style={{ color: C.muted, fontSize: 11 }}>
                  {l.name} · {l.kind} · {l.status}
                  {parent ? ` · heatmap of ${parent.name}` : ''}
                  {source ? ` · ${source.commercial === 'yes' ? 'commercial ok' : source.commercial === 'no' ? 'non-commercial' : 'commercial unclear'}` : ' · no source'}
                </div>
              </button>
            );
          })}
        </div>

        {current ? (
          <LayerEditor
            key={current.id}
            layer={current}
            sources={sources.data ?? []}
            onSaved={refresh}
          />
        ) : (
          <div style={{ ...card, fontSize: 12, color: C.muted }}>Pick a layer to edit it.</div>
        )}
      </div>
    </main>
  );
}

function LayerEditor({ layer, sources, onSaved }: {
  layer: ReferenceLayerAdmin;
  sources: ReferenceSourceRecord[];
  onSaved: () => void;
}) {
  const source = sources.find((s) => s.id === layer.source_id) ?? null;
  const [title, setTitle] = useState(layer.title);
  const [description, setDescription] = useState(layer.description ?? '');
  const [descriptor, setDescriptor] = useState(JSON.stringify(layer.descriptor ?? {}, null, 2));
  const [style, setStyle] = useState(JSON.stringify(layer.default_style ?? {}, null, 2));
  const [sourceKey, setSourceKey] = useState(source?.key ?? '');

  const save = useMutation({
    mutationFn: async () => {
      let parsedDescriptor: Record<string, unknown>;
      let parsedStyle: Record<string, unknown> | undefined;
      try {
        parsedDescriptor = JSON.parse(descriptor);
        parsedStyle = style.trim() && style.trim() !== '{}' ? JSON.parse(style) : undefined;
      } catch (err) {
        throw new Error(`Not valid JSON: ${errorText(err)}`);
      }
      return referenceLayersApi.adminUpdate(layer.name, {
        title,
        description: description || null,
        descriptor: parsedDescriptor,
        ...(parsedStyle ? { default_style: parsedStyle } : {}),
        source_key: sourceKey || null,
      });
    },
    onSuccess: () => { toast.success('Saved'); onSaved(); },
    onError: async (err) => toast.error(await apiDetail(err)),
  });

  const visibility = useMutation({
    mutationFn: () => referenceLayersApi.adminUpdate(layer.name, { is_active: !layer.is_active }),
    onSuccess: onSaved,
    onError: async (err) => toast.error(await apiDetail(err)),
  });

  const label = (text: string) => (
    <div style={{ fontSize: 11, fontWeight: 600, color: C.muted, margin: '10px 0 4px' }}>{text}</div>
  );

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={card}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ fontSize: 14, fontWeight: 700, flex: 1 }}>{layer.name}</div>
          <button type="button" style={ghost} onClick={() => visibility.mutate()} disabled={visibility.isPending}>
            {layer.is_active ? 'Hide from everyone' : 'Publish'}
          </button>
        </div>
        {layer.error && <div style={{ color: C.danger, fontSize: 12, marginTop: 4 }}>{layer.error}</div>}
        {label('Title')}
        <input style={input} value={title} onChange={(e) => setTitle(e.target.value)} />
        {label('Description')}
        <input style={input} value={description} onChange={(e) => setDescription(e.target.value)} />
        {label('Source')}
        <select style={input} value={sourceKey} onChange={(e) => setSourceKey(e.target.value)}>
          <option value="">No source</option>
          {sources.map((s) => <option key={s.id} value={s.key}>{s.key}: {s.publisher}</option>)}
        </select>
        {label('Descriptor (geometry, attributes, default_weight, count_max)')}
        <textarea style={{ ...input, fontFamily: 'monospace', minHeight: 180 }} value={descriptor} onChange={(e) => setDescriptor(e.target.value)} />
        {label('Default style (colour, weight, opacity, fill, fill_opacity, radius, label, rules)')}
        <textarea style={{ ...input, fontFamily: 'monospace', minHeight: 140 }} value={style} onChange={(e) => setStyle(e.target.value)} />
        <div style={{ marginTop: 12 }}>
          <button type="button" style={button} onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save layer'}
          </button>
        </div>
      </div>
      {source && <SourceEditor key={source.id} source={source} onSaved={onSaved} />}
    </div>
  );
}

function SourceEditor({ source, onSaved }: { source: ReferenceSourceRecord; onSaved: () => void }) {
  const [publisher, setPublisher] = useState(source.publisher);
  const [url, setUrl] = useState(source.url ?? '');
  const [version, setVersion] = useState(source.version ?? '');
  const [access, setAccess] = useState(source.access);
  const [commercial, setCommercial] = useState(source.commercial);
  const [license, setLicense] = useState(JSON.stringify(source.license, null, 2));
  const [note, setNote] = useState(source.note ?? '');

  const save = useMutation({
    mutationFn: async () => {
      let parsed: ReferenceSourceRecord['license'];
      try {
        parsed = JSON.parse(license);
      } catch (err) {
        throw new Error(`Licence is not valid JSON: ${errorText(err)}`);
      }
      return referenceLayersApi.adminUpdateSource(source.key, {
        publisher, url: url || null, version: version || null, access, commercial, license: parsed, note: note || null,
      });
    },
    onSuccess: () => { toast.success('Source saved'); onSaved(); },
    onError: async (err) => toast.error(await apiDetail(err)),
  });

  const label = (text: string) => (
    <div style={{ fontSize: 11, fontWeight: 600, color: C.muted, margin: '10px 0 4px' }}>{text}</div>
  );

  return (
    <div style={card}>
      <div style={{ fontSize: 14, fontWeight: 700 }}>Source: {source.key}</div>
      {label('Publisher')}
      <input style={input} value={publisher} onChange={(e) => setPublisher(e.target.value)} />
      {label('URL')}
      <input style={input} value={url} onChange={(e) => setUrl(e.target.value)} />
      {label('Version')}
      <input style={input} value={version} onChange={(e) => setVersion(e.target.value)} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div>
          {label('Access')}
          <select style={input} value={access} onChange={(e) => setAccess(e.target.value as typeof access)}>
            <option value="download">Download</option>
            <option value="api">API</option>
            <option value="portal">Portal (manual download)</option>
            <option value="restricted">Restricted (link only)</option>
          </select>
        </div>
        <div>
          {label('Commercial use')}
          <select style={input} value={commercial} onChange={(e) => setCommercial(e.target.value as typeof commercial)}>
            <option value="yes">Allowed</option>
            <option value="no">Not allowed</option>
            <option value="unclear">Unclear</option>
          </select>
        </div>
      </div>
      {label('Licence (attribution, terms_url, spdx)')}
      <textarea style={{ ...input, fontFamily: 'monospace', minHeight: 90 }} value={license} onChange={(e) => setLicense(e.target.value)} />
      {label('Note')}
      <input style={input} value={note} onChange={(e) => setNote(e.target.value)} />
      <div style={{ marginTop: 12 }}>
        <button type="button" style={button} onClick={() => save.mutate()} disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save source'}
        </button>
      </div>
    </div>
  );
}

/** Layer name from a file name: "RAISG Mining.pmtiles" -> "raisg_mining". */
function nameFromFile(filename: string): string {
  return filename
    .replace(/\.pmtiles$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 63);
}

function UploadCard({ onUploaded }: { onUploaded: (seedAfter: boolean) => Promise<void> }) {
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [seedAfter, setSeedAfter] = useState(true);
  const [progress, setProgress] = useState<number | null>(null);

  const pick = (f: File | null) => {
    setFile(f);
    if (!f) return;
    const n = nameFromFile(f.name);
    setName(n);
    setTitle(n.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()));
  };

  const upload = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Pick a .pmtiles file');
      setProgress(0);
      return referenceLayersApi.adminUpload(file, { name, title }, setProgress);
    },
    onSuccess: async (layer) => {
      toast.success(`Published ${layer.name}`);
      setFile(null);
      setProgress(null);
      await onUploaded(seedAfter);
    },
    onError: async (err) => {
      setProgress(null);
      toast.error(`Upload failed: ${await apiDetail(err)}`);
    },
  });

  const mib = file ? (file.size / 1024 ** 2).toFixed(0) : null;
  return (
    <div style={{ ...card, marginBottom: 16 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: C.muted, marginBottom: 8 }}>UPLOAD A TILESET</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(200px, 2fr) 1fr 1fr auto', gap: 8, alignItems: 'center' }}>
        <input
          type="file"
          accept=".pmtiles"
          disabled={upload.isPending}
          onChange={(e) => pick(e.target.files?.[0] ?? null)}
          style={{ fontSize: 12 }}
        />
        <input style={input} placeholder="name (a-z, 0-9, _)" value={name} onChange={(e) => setName(e.target.value)} disabled={upload.isPending} />
        <input style={input} placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} disabled={upload.isPending} />
        <button type="button" style={button} disabled={!file || !name || !title || upload.isPending} onClick={() => upload.mutate()}>
          {upload.isPending ? `Uploading ${Math.round((progress ?? 0) * 100)}%` : 'Upload'}
        </button>
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: C.muted, marginTop: 8 }}>
        <input type="checkbox" checked={seedAfter} onChange={(e) => setSeedAfter(e.target.checked)} />
        Then load its source, descriptor and style from the manifest (catalog_seed.yaml). This also
        puts the manifest values back on every other layer.
      </label>
      <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>
        {mib ? `${file?.name}, ${mib} MiB. ` : ''}
        Use the manifest name (e.g. raisg_mining, or raisg_mining_density for its heatmap) so the
        seed recognises it. The file is checked before the layer is published.
      </div>
      {progress !== null && (
        <div style={{ height: 4, background: C.border, borderRadius: 2, marginTop: 8 }}>
          <div style={{ width: `${Math.round(progress * 100)}%`, height: '100%', background: C.accent, borderRadius: 2 }} />
        </div>
      )}
    </div>
  );
}
