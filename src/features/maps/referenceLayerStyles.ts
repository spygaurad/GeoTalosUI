/**
 * Map styles of the public reference layers. The defaults come from the API
 * (`ReferenceLayer.style`, set in the backend's catalog_seed.yaml), so a new
 * layer needs no change here.
 */
import type { ReferenceLayerDefaultStyle, ReferenceLayerFilter } from '@/lib/api/reference-layers';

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

/** Drawn for features a filter leaves out (VectorGrid has no "skip this feature"). */
export const HIDDEN: VectorStyle = { weight: 0, color: 'transparent', opacity: 0, fill: false, fillOpacity: 0, radius: 0 };

/** Does a feature pass the project's filter? Every listed attribute must match. */
export function passesFilter(filter: ReferenceLayerFilter, p?: Record<string, unknown>): boolean {
  return Object.entries(filter).every(([attr, rule]) => {
    const value = p?.[attr];
    if (Array.isArray(rule)) return rule.some((v) => String(v) === String(value ?? ''));
    const n = Number(value);
    if (value === undefined || value === null || Number.isNaN(n)) return false;
    return (rule.min === undefined || n >= rule.min) && (rule.max === undefined || n <= rule.max);
  });
}

/** Style (or style function) for Leaflet.VectorGrid's vectorTileLayerStyles. */
export function referenceLayerStyle(
  defaults: ReferenceLayerDefaultStyle | null | undefined,
  override?: StyleOverride,
  filter?: ReferenceLayerFilter | null,
): VectorStyle | ((p?: Record<string, unknown>) => VectorStyle) {
  const style = unfilteredStyle(defaults, override);
  if (!filter || !Object.keys(filter).length) return style;
  return (p) => (passesFilter(filter, p) ? (typeof style === 'function' ? style(p) : style) : HIDDEN);
}

function unfilteredStyle(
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
      const hit = ruleHits(rule, rule.pattern, p);
      if (hit) style = { colour: rule.colour ?? style.colour, weight: rule.weight ?? style.weight };
    }
    return draw(style.colour, style.weight);
  };
}

type StyleRule = NonNullable<ReferenceLayerDefaultStyle['rules']>[number];

/** Does a colour rule apply to this feature? `pattern` is the compiled `not_match`. */
export function ruleHits(rule: StyleRule, pattern: RegExp | null, p?: Record<string, unknown>): boolean {
  const value = p?.[rule.field];
  return pattern ? !pattern.test(String(value ?? '')) : value === rule.equals;
}
