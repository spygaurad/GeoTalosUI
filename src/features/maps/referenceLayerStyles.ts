/**
 * Map styles of the public reference layers. The defaults come from the API
 * (`ReferenceLayer.style`, set in the backend's catalog_seed.yaml), so a new
 * layer needs no change here.
 */
import type { ReferenceLayerDefaultStyle } from '@/lib/api/reference-layers';

type VectorStyle = {
  weight: number;
  opacity?: number;
  color: string;
  fill?: boolean;
  fillColor?: string;
  fillOpacity?: number;
  radius?: number;
};

export const DEFAULT_REFERENCE_LAYER_COLOR = '#0e7490';

/** For layers the API sends no style for (uploaded layers). */
const FALLBACK: ReferenceLayerDefaultStyle = {
  colour: DEFAULT_REFERENCE_LAYER_COLOR,
  weight: 1,
  fill: true,
  fill_opacity: 0.2,
  radius: 4,
};

/** The user's overrides (from the API); anything left out keeps the default look. */
export type StyleOverride = { colour?: string; opacity?: number };

export function referenceLayerColour(
  defaults: ReferenceLayerDefaultStyle | null | undefined,
  override?: StyleOverride,
): string {
  return override?.colour ?? defaults?.colour ?? DEFAULT_REFERENCE_LAYER_COLOR;
}

/** Legend rows of a layer drawn in more than one colour; empty for the rest. */
export function referenceLayerLegend(
  defaults: ReferenceLayerDefaultStyle | null | undefined,
): { label: string; color: string }[] {
  if (!defaults?.label) return [];
  const extra = (defaults.rules ?? []).flatMap((r) =>
    r.label && r.colour ? [{ label: r.label, color: r.colour }] : [],
  );
  return [{ label: defaults.label, color: defaults.colour }, ...extra];
}

/** Style (or style function) for Leaflet.VectorGrid's vectorTileLayerStyles. */
export function referenceLayerStyle(
  defaults: ReferenceLayerDefaultStyle | null | undefined,
  override?: StyleOverride,
): VectorStyle | ((p?: Record<string, unknown>) => VectorStyle) {
  const base = defaults ?? FALLBACK;
  const draw = (colour: string, weight: number): VectorStyle => {
    if (base.fill) {
      return {
        weight,
        color: colour,
        fill: true,
        fillColor: colour,
        fillOpacity: override?.opacity ?? base.fill_opacity,
        radius: base.radius,
      };
    }
    // Lines: the opacity override applies only where the layer sets a line opacity.
    return base.opacity === undefined
      ? { weight, color: colour }
      : { weight, color: colour, opacity: override?.opacity ?? base.opacity };
  };
  const colour = referenceLayerColour(base, override);
  // A chosen colour replaces the colour rules.
  const rules = (base.rules ?? [])
    .filter((r) => r.weight !== undefined || !override?.colour)
    .map((r) => ({ ...r, pattern: r.not_match ? new RegExp(r.not_match, 'i') : null }));
  if (!rules.length) return draw(colour, base.weight);
  return (p) => {
    let style = { colour, weight: base.weight };
    for (const rule of rules) {
      const value = p?.[rule.field];
      const hit = rule.pattern ? !rule.pattern.test(String(value ?? '')) : value === rule.equals;
      if (hit) style = { colour: rule.colour ?? style.colour, weight: rule.weight ?? style.weight };
    }
    return draw(style.colour, style.weight);
  };
}
