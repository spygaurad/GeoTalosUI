import type {
  ReferenceLayerDefaultStyle,
  ReferenceLayerFilter,
  ReferenceLayerSource,
} from '@/lib/api/reference-layers';

export type LayerType = 'dataset' | 'annotation' | 'tracking' | 'alert' | 'aoi' | 'reference';

/** Source types matching the backend API (ui-leaflet-integration-guide §11) */
export type LayerSourceType = 'dataset' | 'stac_item' | 'tile_service' | 'annotation_set' | 'reference_layer';

export interface LayerStyle {
  color: string;
  fillColor: string;
  fillOpacity: number;
  weight: number;
  radius: number;
  dashArray?: string;
}

export const DEFAULT_ANNOTATION_STYLE: LayerStyle = {
  color: '#c4985c',
  fillColor: '#c4985c',
  fillOpacity: 0.3,
  weight: 2,
  radius: 6,
};

export const DEFAULT_TRACKING_STYLE: LayerStyle = {
  color: '#6bcc6b',
  fillColor: '#6bcc6b',
  fillOpacity: 0.7,
  weight: 2,
  radius: 8,
};

export const DEFAULT_ALERT_STYLE: LayerStyle = {
  color: '#e05c5c',
  fillColor: '#e05c5c',
  fillOpacity: 0.6,
  weight: 2,
  radius: 10,
};

export const DEFAULT_DATASET_STYLE: LayerStyle = {
  color: '#5c8ce0',
  fillColor: '#5c8ce0',
  // No interior fill by default — the boundary outline marks the dataset extent
  // while the real imagery colors inside stay true (no blue tint overlay).
  fillOpacity: 0,
  weight: 1.5,
  radius: 6,
};

export const DEFAULT_AOI_STYLE: LayerStyle = {
  color: '#e6a23c',
  fillColor: '#e6a23c',
  // No interior fill by default — only the dashed boundary is drawn so the
  // imagery/annotations inside the AOI keep their real colors.
  fillOpacity: 0,
  weight: 2,
  radius: 6,
  dashArray: '6 4',
};

export const DEFAULT_TILE_SERVICE_STYLE: LayerStyle = {
  color: '#8a7eb8',
  fillColor: '#8a7eb8',
  fillOpacity: 0.1,
  weight: 1,
  radius: 6,
};

/** Public reference layers: read-only, global. Drawn as thin outlines with a light fill. */
export const DEFAULT_REFERENCE_STYLE: LayerStyle = {
  color: '#0e7490',
  fillColor: '#22d3ee',
  fillOpacity: 0.25,
  weight: 1,
  radius: 3,
};

/** Heatmap of a reference layer, drawn from its point tileset (project style mode "heatmap"). */
export interface ReferenceHeatmapConfig {
  tileUrl: string;
  layerName: string;
  colour: string;
  opacity: number;
  radius: number;
  weighted: boolean;
  weightRef?: number;
  countRef?: number;
}

/** What the panels show about a reference layer (from GET /reference-layers). */
export interface ReferenceLayerMeta {
  referenceLayerId: string;
  /** Registry name, e.g. "mrds" */
  name: string;
  title: string;
  description: string | null;
  attribution: string | null;
  license: string | null;
  sourceUrl: string | null;
  /** mvt for vector tiles; png/jpeg/webp/avif for raster */
  format: string;
  geometryType: string | null;
  /** Layer ids inside the vector tiles — each needs a style entry to be drawn. */
  vectorLayerIds: string[];
  /** Attribute name -> type ("String" | "Number" | "Boolean"), merged over vector layers. */
  fields: Record<string, string>;
  /** The catalog's default style; its colour rules apply while the layer keeps that colour. */
  defaultStyle?: ReferenceLayerDefaultStyle | null;
  source?: ReferenceLayerSource | null;
  /** The project's attribute filter (project_layers): other features are not drawn. */
  filter?: ReferenceLayerFilter | null;
  /** Set when the project shows this layer as a heatmap. */
  heatmap?: ReferenceHeatmapConfig | null;
}

/** Band selection for RGB rendering — indices are 1-based band numbers */
export interface BandSelection {
  r: number;
  g: number;
  b: number;
}

/**
 * Visualization filter for annotation_set layers. Drives both the on-map
 * rendering (via MapManager.resolveAnnotationStyle) and the AOI visualization
 * panel UI. Features below the confidence/area thresholds are hidden on the
 * map; `colorMode` switches between per-class colors and a confidence heatmap.
 */
export interface AnnotationFilter {
  colorMode: 'class' | 'confidence';
  /** Hide features whose confidence is below this (0–1). 0 = show all. */
  minConfidence: number;
  /** Hide polygon features smaller than this area in m². 0 = show all. */
  minAreaM2: number;
}

export const DEFAULT_ANNOTATION_FILTER: AnnotationFilter = {
  colorMode: 'class',
  minConfidence: 0,
  minAreaM2: 0,
};

export interface LayerConfig {
  id: string;
  /** Human-readable name (used in tooltips, legend). Falls back to id if not set. */
  name?: string;
  type: LayerType;
  sourceType?: LayerSourceType;
  visible: boolean;
  opacity: number;
  style: LayerStyle;
  /** z_index for layer ordering (0 = bottom). Synced with backend. */
  zIndex: number;
  /** Populated after TileJSON fetch — enables COG tile rendering via L.tileLayer */
  tileUrl?: string;
  tileBounds?: [number, number, number, number]; // [west, south, east, north]
  tileMinZoom?: number;
  tileMaxZoom?: number;
  /** For tile_service layers — the raw URL template */
  tileServiceUrl?: string;
  /** For stac_item layers — which dataset this item belongs to */
  parentDatasetId?: string;
  /** For stac_item layers — the STAC item ID */
  stacItemId?: string;
  /** For annotation_set layers — the backend annotation set ID */
  annotationSetId?: string;
  /** For reference layers — registry id and what the panels show. */
  reference?: ReferenceLayerMeta;
  /** Per-class styles for annotation_set layers. Keyed by class_id. */
  classStyles?: Record<string, { fillColor: string; strokeColor: string; strokeWidth: number; fillOpacity: number }>;
  /** True when this annotation_set layer is a raster segmentation mask (TiTiler rendering). */
  isRasterMask?: boolean;
  /** Spatial bounds [west, south, east, north] — enables zoom-to-layer */
  bounds?: [number, number, number, number] | null;
  /** Scale-dependent visibility — layer hidden outside this zoom range */
  minZoom?: number;
  maxZoom?: number;
  /** MVT vector tile format — when set, MapManager uses VectorGrid.protobuf */
  tileFormat?: 'raster' | 'mvt';
  /** For MVT layers — the layer name inside the protobuf tiles */
  mvtLayerName?: string;
  /** Loading state — true while data is being fetched for this layer */
  loading?: boolean;
  /** Error state — true when the layer has encountered persistent errors */
  error?: boolean;
  /** Rendering config from titiler — band metadata, presets, etc. */
  renderingConfig?: import('@/types/api').RenderingConfig | null;
  /** Current band selection for RGB rendering (1-based indices) */
  bandSelection?: BandSelection | null;
  /** Current active rendering preset name */
  activePreset?: string | null;
  /** For annotation_set layers — confidence/area/color-mode visualization filter. */
  annotationFilter?: AnnotationFilter;
  /** For AOI layers — the GeoJSON geometry of the AOI */
  aoiGeometry?: import('@/types/geo').GeoJSONGeometry;
  /** For AOI layers — the bounding box [west, south, east, north] */
  aoiBbox?: [number, number, number, number];
  /** For AOI-bounded child layers — the parent AOI layer ID */
  parentAoiId?: string;
  /** For AOI-bounded child layers — clip bounds for tile requests [west, south, east, north] */
  clipBounds?: [number, number, number, number];
  /** For AOI-bounded dataset layers — the original dataset ID this is clipped from */
  sourceDatasetId?: string;
  /** For AOI-bounded dataset layers — the STAC collection ID for queries */
  stacCollectionId?: string;
}

export interface SelectedFeature {
  layerType: LayerType;
  /** Registry key — e.g. 'annotation-polygon', 'tracking', 'alert' */
  featureType: string;
  featureId: string;
  properties: Record<string, unknown>;
  latlng: [number, number];
  /** Reference to the actual Leaflet layer for live-style updates via registry applyUpdate */
  layerRef?: unknown;
  /** ID of the parent layer in mapLayersStore (for left panel selection) */
  layerId?: string;
}

// 'new-annotation' = user just drew a shape via Geoman, right panel shows attribute form
// 'measurement'    = measurement tool is active, right panel shows live segment data
// 'dataset'        = dataset layer row clicked, shows metadata + tile controls
// 'items'          = browsing individual STAC items within a dataset
export type RightPanelMode = 'none' | 'feature' | 'style' | 'new-annotation' | 'measurement' | 'dataset' | 'items' | 'annotation-set' | 'annotation-draw' | 'aoi';

/** A single frame in AOI temporal playback — may contain items from multiple datasets */
export interface AoiTimelineFrame {
  datetime: string;
  /** Raster items for this frame (tiles to render) */
  items: Array<{
    datasetId: string;
    itemId: string;       // STAC item ID (= stacItemId; kept for store compat)
    stacItemId: string;   // STAC identifier used for tile config lookups
  }>;
  /** Precomputed from items[] for fast annotation-set visibility lookup */
  stacItemIds: string[];
}

/** What one side of the AOI compare slider is showing for the current frame. */
export interface AoiCompareSideStatus {
  /** Display name of the source (dataset or basemap). */
  label: string;
  /** 'matched' = item within a day of the frame date; 'near' = within 45 days; 'far' = more than
   *  45 days away (still shown — the user chose it); 'pinned' = the user picked this exact item;
   *  'none' = the dataset has no item; 'basemap' = the basemap itself. */
  state: 'matched' | 'near' | 'far' | 'pinned' | 'none' | 'basemap';
  /** Datetime of the item being shown (null for basemap / none). */
  datetime: string | null;
  /** Signed days between the item and the frame date (null for basemap / none). */
  deltaDays: number | null;
}

export interface PendingAnnotation {
  label: string;
  description: string;
  style: LayerStyle;
  attributes: { key: string; value: string }[];
  /** If set, the annotation will be saved to this annotation set */
  annotationSetId?: string;
  /** The class within the annotation set's schema */
  classId?: string;
}
