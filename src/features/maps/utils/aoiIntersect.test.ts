import { describe, expect, it } from 'vitest';

import type { Dataset } from '@/types/api';
import { findIntersectingDatasets } from './aoiIntersect';

const dataset = (id: string, geometry: unknown) => ({ id, geometry }) as unknown as Dataset;

const square = (w: number, s: number, e: number, n: number) => ({
  type: 'Polygon',
  coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]],
});

describe('findIntersectingDatasets', () => {
  const aoi: [number, number, number, number] = [10, 10, 20, 20];

  it('keeps datasets whose extent overlaps the AOI', () => {
    const result = findIntersectingDatasets(aoi, [
      dataset('inside', square(12, 12, 14, 14)),
      dataset('overlapping', square(18, 18, 30, 30)),
      dataset('outside', square(30, 30, 40, 40)),
    ]);
    expect(result.map((d) => d.id)).toEqual(['inside', 'overlapping']);
  });

  it('counts a shared edge as overlap', () => {
    expect(findIntersectingDatasets(aoi, [dataset('edge', square(20, 10, 25, 20))])).toHaveLength(1);
  });

  it('handles points and multipolygons', () => {
    const result = findIntersectingDatasets(aoi, [
      dataset('point', { type: 'Point', coordinates: [15, 15] }),
      dataset('multi', {
        type: 'MultiPolygon',
        coordinates: [square(0, 0, 1, 1).coordinates, square(19, 19, 21, 21).coordinates],
      }),
    ]);
    expect(result.map((d) => d.id)).toEqual(['point', 'multi']);
  });

  it('skips datasets without a usable geometry', () => {
    expect(
      findIntersectingDatasets(aoi, [
        dataset('none', null),
        dataset('collection', { type: 'GeometryCollection', geometries: [] }),
      ]),
    ).toEqual([]);
  });
});
