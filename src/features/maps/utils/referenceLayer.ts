import type { LayerStyle, ReferenceHeatmapConfig, ReferenceLayerMeta } from '../types';
import { DEFAULT_REFERENCE_STYLE } from '../types';
import {
  referenceLayersApi,
  type ReferenceLayer,
  type ReferenceLayerDefaultStyle,
  type ReferenceLayerStyle,
} from '@/lib/api/reference-layers';
import { referenceLayerColour } from '../referenceLayerStyles';

/** Store key of a reference layer on a map (mirrors `annset-{id}` for annotation sets). */
export const referenceLayerKey = (referenceLayerId: string) => `ref-${referenceLayerId}`;

export const isVectorReference = (ref: { format: string }) => ref.format === 'mvt';

/** Panel-facing description of a catalog entry, with attribute fields merged over its vector layers. */
export function toReferenceMeta(ref: ReferenceLayer): ReferenceLayerMeta {
  const fields: Record<string, string> = {};
  for (const vl of ref.vector_layers ?? []) Object.assign(fields, vl.fields ?? {});
  return {
    referenceLayerId: ref.id,
    name: ref.name,
    title: ref.title,
    description: ref.description,
    attribution: ref.attribution,
    license: ref.license,
    sourceUrl: ref.source_url,
    format: ref.format,
    geometryType: ref.geometry_type,
    vectorLayerIds: (ref.vector_layers ?? []).map((vl) => vl.id),
    fields,
    defaultStyle: ref.style ?? null,
    source: ref.source ?? null,
  };
}

/**
 * Starting style of a reference layer on a map: the catalog's default style when it has one,
 * else by geometry (lines heavier and unfilled, points with a visible radius).
 */
export function defaultReferenceStyle(
  geometryType: string | null,
  catalog?: ReferenceLayerDefaultStyle | null,
): LayerStyle {
  if (catalog) {
    return {
      color: catalog.colour,
      fillColor: catalog.colour,
      fillOpacity: catalog.fill ? (catalog.fill_opacity ?? 0.2) : 0,
      weight: catalog.weight,
      radius: catalog.radius ?? 3,
    };
  }
  const base = { ...DEFAULT_REFERENCE_STYLE };
  if (geometryType === 'LineString') return { ...base, weight: 1.5, fillOpacity: 0 };
  if (geometryType === 'Point') return { ...base, radius: 4, fillOpacity: 0.8, weight: 1 };
  return base;
}

/** A project's style override as a map layer style patch (colour and fill opacity). */
export function projectLayerStyle(ref: ReferenceLayer, override?: ReferenceLayerStyle | null): Partial<LayerStyle> {
  const patch: Partial<LayerStyle> = {};
  if (override?.colour) {
    patch.color = override.colour;
    patch.fillColor = override.colour;
  }
  if (override?.opacity !== undefined && ref.style?.fill !== false && override.mode !== 'heatmap') {
    patch.fillOpacity = override.opacity;
  }
  return patch;
}

/** Heatmap settings when the project shows the layer as a heatmap and it has point tiles. */
export function projectHeatmap(ref: ReferenceLayer, override?: ReferenceLayerStyle | null): ReferenceHeatmapConfig | null {
  const tileUrl = referenceLayersApi.densityTileUrlTemplate(ref);
  if (override?.mode !== 'heatmap' || !tileUrl) return null;
  // undefined: the user never picked, so use the layer's default; null: count features.
  const weight = override.heatmap?.weight === undefined ? ref.default_weight : override.heatmap.weight;
  return {
    tileUrl,
    layerName: `${ref.name}_density`,
    colour: referenceLayerColour(ref.style, override),
    opacity: override.opacity ?? 0.9,
    radius: override.heatmap?.radius ?? 18,
    weighted: !!weight,
    weightRef: ref.attributes.find((a) => a.name === weight)?.max ?? undefined,
    countRef: ref.count_max ?? undefined,
  };
}
