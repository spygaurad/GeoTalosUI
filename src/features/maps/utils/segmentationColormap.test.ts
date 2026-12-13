import { describe, expect, it, vi } from 'vitest';

import type { AnnotationClass, DatasetClassMap } from '@/types/api';

// The module also exports a fetching helper; keep the API client out of these tests.
vi.mock('@/lib/api/annotation-schemas', () => ({ annotationSchemasApi: {} }));

const { applyColormapToTileUrl, buildSegmentationColormap } = await import('./segmentationColormap');

const cls = (id: string, fillColor?: string) =>
  ({ id, style: fillColor ? { definition: { fillColor } } : undefined }) as unknown as AnnotationClass;

const classMap = (over: Partial<DatasetClassMap> = {}): DatasetClassMap => ({
  schema_id: 'schema',
  band_index: 1,
  nodata_value: null,
  value_class_map: { '1': 'water', '2': 'forest' },
  ...over,
});

describe('buildSegmentationColormap', () => {
  it('maps pixel values to their class fill colours', () => {
    const json = buildSegmentationColormap(classMap(), [cls('water', '#0000ff'), cls('forest', '#0f0')]);
    expect(JSON.parse(json!)).toEqual({ '1': [0, 0, 255, 255], '2': [0, 255, 0, 255] });
  });

  it('keeps an alpha channel and falls back to white for missing or bad colours', () => {
    const json = buildSegmentationColormap(
      classMap({ value_class_map: { '1': 'water', '2': 'forest', '3': 'gone' } }),
      [cls('water', '#0000ff80'), cls('forest', 'not-a-colour')],
    );
    expect(JSON.parse(json!)).toEqual({
      '1': [0, 0, 255, 128],
      '2': [255, 255, 255, 255],
      '3': [255, 255, 255, 255],
    });
  });

  it('leaves out hidden values and makes nodata transparent', () => {
    const json = buildSegmentationColormap(
      classMap({ hidden_values: ['2'], nodata_value: 0 }),
      [cls('water', '#0000ff'), cls('forest', '#00ff00')],
    );
    expect(JSON.parse(json!)).toEqual({ '0': [0, 0, 0, 0], '1': [0, 0, 255, 255] });
  });

  it('returns null when nothing maps', () => {
    expect(buildSegmentationColormap(classMap({ value_class_map: {} }), [])).toBeNull();
  });
});

describe('applyColormapToTileUrl', () => {
  it('replaces value-changing params with the discrete colormap', () => {
    const url = applyColormapToTileUrl(
      'http://api/tiles/1/2/3.png?assets=data&rescale=0,255&colormap_name=viridis&expression=b1',
      '{"1":[0,0,255,255]}',
    );
    const [base, qs] = url.split('?');
    const params = new URLSearchParams(qs);
    expect(base).toBe('http://api/tiles/1/2/3.png');
    expect(params.get('assets')).toBe('data');
    expect(params.get('colormap')).toBe('{"1":[0,0,255,255]}');
    for (const removed of ['rescale', 'colormap_name', 'expression']) expect(params.has(removed)).toBe(false);
  });

  it('works on a URL without a query string', () => {
    expect(applyColormapToTileUrl('http://api/t.png', '{}')).toBe('http://api/t.png?colormap=%7B%7D');
  });
});
