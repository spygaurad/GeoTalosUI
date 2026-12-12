import { apiClient, API_BASE } from './client';
import { EP } from './endpoints';

/** One tileset inside a vector layer's tiles, with its attribute fields {name: type}. */
export interface ReferenceVectorLayer {
  id: string;
  fields?: Record<string, string>;
}

/** Global, read-only layer from the public catalog (same for every organization). */
export interface ReferenceLayer {
  id: string;
  name: string;
  title: string;
  description: string | null;
  /** HTML credit line from the tileset metadata (licence requirement). */
  attribution: string | null;
  license: string | null;
  source_url: string | null;
  /** pmtiles (file in object storage) or postgis (live from the database) */
  kind: 'pmtiles' | 'postgis';
  /** mvt for vector tiles; png/jpeg/webp/avif for raster */
  format: string;
  geometry_type: 'Point' | 'LineString' | 'Polygon' | 'Mixed' | null;
  minzoom: number;
  maxzoom: number;
  bounds: [number, number, number, number] | null;
  /** Layer ids inside the vector tiles and their attribute fields. Null for raster. */
  vector_layers: ReferenceVectorLayer[] | null;
  /** API-relative path with literal {z}/{x}/{y} placeholders. */
  tile_url: string;
  geometry: 'polygon' | 'line' | 'point' | null;
  /** What the tiles carry. A `weight` attribute can drive a heatmap. */
  attributes: ReferenceLayerAttribute[];
  /** Heatmap weight until the user picks one (null: count the features). */
  default_weight?: string | null;
  /** Features per heatmap cluster drawn at full strength when counting. Null: the default. */
  count_max?: number | null;
  /** Default map style. A user's override wins over it. */
  style?: ReferenceLayerDefaultStyle | null;
  /** One point per polygon, for the heatmap. Null when the layer has none (yet). */
  density_tile_url: string | null;
  /** Where the data came from and what its licence allows. */
  source?: ReferenceLayerSource | null;
}

export interface ReferenceLayerSource {
  key: string;
  publisher: string;
  url: string | null;
  /** restricted: needs an agreement or account; the catalog only links to it. */
  access: 'download' | 'api' | 'portal' | 'restricted';
  version: string | null;
  license: { attribution: string; terms_url?: string | null; spdx?: string | null };
  /** May a commercial service redistribute it. */
  commercial: 'yes' | 'no' | 'unclear';
}

/** Keep features whose attribute is one of the values, or within {min, max}. Applied in the browser. */
export type ReferenceLayerFilter = Record<string, (string | number)[] | { min?: number; max?: number }>;

/** A project's use of a public layer: its own style override and filter. */
export interface ProjectReferenceLayer {
  project_id: string;
  reference_layer_id: string;
  name: string;
  style_override: ReferenceLayerStyle;
  filter: ReferenceLayerFilter | null;
  added_at: string;
  updated_at: string;
}

export interface ReferenceLayerDefaultStyle {
  colour: string;
  weight: number;
  /** Line opacity. */
  opacity?: number;
  fill?: boolean;
  fill_opacity?: number;
  /** Point radius. */
  radius?: number;
  /** Legend name of `colour`, for layers with colour rules. */
  label?: string;
  /** Applied to features whose `field` equals a value, or does not match a pattern. */
  rules?: {
    field: string;
    equals?: string | number;
    not_match?: string;
    colour?: string;
    weight?: number;
    label?: string;
  }[];
}

export interface ReferenceLayerAttribute {
  name: string;
  label: string;
  kind?: 'text' | 'category' | 'number' | 'date';
  unit?: string | null;
  weight?: boolean;
  /** Weight drawn at full strength in the heatmap (log scale). Null: the default. */
  max?: number | null;
}

/** A user's overrides for one layer. Fields left out use the default look. */
export interface ReferenceLayerStyle {
  colour?: string;
  opacity?: number;
  mode?: 'boxes' | 'heatmap';
  heatmap?: { radius?: number; weight?: string | null };
}

/** A registry row as platform admins see it, including hidden, failed and heatmap rows. */
export interface ReferenceLayerAdmin {
  id: string;
  name: string;
  title: string;
  description: string | null;
  attribution: string | null;
  kind: 'pmtiles' | 'postgis';
  status: 'uploading' | 'ready' | 'failed';
  is_active: boolean;
  error: string | null;
  descriptor: Record<string, unknown>;
  default_style: Record<string, unknown>;
  source_id: string | null;
  density_of: string | null;
}

export interface ReferenceSourceRecord extends ReferenceLayerSource {
  id: string;
  fetched: string | null;
  note: string | null;
}

export interface CatalogSeedReport {
  sources: string[];
  layers: string[];
  missing_files: string[];
}

export interface ReferenceUploadStart {
  layer_id: string;
  upload_id: string;
  part_size: number;
  total_parts: number;
}

export type ReferenceLayerAdminUpdate = Partial<{
  title: string;
  description: string | null;
  is_active: boolean;
  descriptor: Record<string, unknown>;
  default_style: Record<string, unknown>;
  source_key: string | null;
}>;

const absoluteTileUrl = (path: string) => `${API_BASE.replace(/\/api\/v1\/?$/, '')}${path}`;

export const referenceLayersApi = {
  list: () => apiClient.get(EP.referenceLayers.list).json<{ items: ReferenceLayer[] }>(),

  /** The public layers this project uses, with the project's style override and filter. */
  projectLinks: (projectId: string) =>
    apiClient.get(EP.referenceLayers.projectLinks(projectId)).json<ProjectReferenceLayer[]>(),
  /** Add the layer to the project, or replace its style override (`{}`: the default look). */
  setProjectStyle: (projectId: string, name: string, style: ReferenceLayerStyle) =>
    apiClient
      .put(EP.referenceLayers.projectLink(projectId, name), { json: { style_override: style } })
      .json<ProjectReferenceLayer>(),
  removeFromProject: (projectId: string, name: string) =>
    apiClient.delete(EP.referenceLayers.projectLink(projectId, name)),

  sources: () => apiClient.get(EP.referenceLayers.sources).json<ReferenceSourceRecord[]>(),

  // Platform admins only (403 for everyone else).
  adminList: () => apiClient.get(EP.referenceLayers.admin).json<ReferenceLayerAdmin[]>(),
  adminUpdate: (name: string, body: ReferenceLayerAdminUpdate) =>
    apiClient.patch(EP.referenceLayers.adminLayer(name), { json: body }).json<ReferenceLayerAdmin>(),
  adminUpdateSource: (key: string, body: Partial<Omit<ReferenceSourceRecord, 'id' | 'key'>>) =>
    apiClient.patch(EP.referenceLayers.adminSource(key), { json: body }).json<ReferenceSourceRecord>(),
  adminSeed: () => apiClient.post(EP.referenceLayers.adminSeed).json<CatalogSeedReport>(),

  /**
   * Upload a .pmtiles file as a new public layer: start a multipart upload, send each part
   * through the API (the browser never talks to object storage), then publish. The layer
   * stays invisible until the file is validated; a bad file is rejected and the upload
   * aborted. `onProgress` gets the fraction sent (0..1).
   */
  adminUpload: async (
    file: File,
    fields: { name: string; title: string; description?: string },
    onProgress?: (fraction: number) => void,
  ): Promise<ReferenceLayerAdmin> => {
    const start = await apiClient
      .post(EP.referenceLayers.uploads, { json: { ...fields, filename: file.name, file_size: file.size } })
      .json<ReferenceUploadStart>();
    try {
      for (let n = 1; n <= start.total_parts; n++) {
        const part = file.slice((n - 1) * start.part_size, n * start.part_size);
        await apiClient.put(EP.referenceLayers.uploadPart(start.layer_id, n), {
          body: part,
          headers: { 'Content-Type': 'application/octet-stream' },
          timeout: false,
        });
        onProgress?.(n / start.total_parts);
      }
      // Complete validates the whole file, which can take a while for a large one.
      return await apiClient
        .post(EP.referenceLayers.uploadComplete(start.layer_id), { timeout: false })
        .json<ReferenceLayerAdmin>();
    } catch (err) {
      await apiClient.delete(EP.referenceLayers.upload(start.layer_id)).catch(() => {});
      throw err;
    }
  },

  /** Absolute tile URL template for Leaflet. tile_url already starts with /api/v1. */
  tileUrlTemplate: (layer: ReferenceLayer) => absoluteTileUrl(layer.tile_url),
  densityTileUrlTemplate: (layer: ReferenceLayer) =>
    layer.density_tile_url ? absoluteTileUrl(layer.density_tile_url) : null,
};
