'use client';

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { referenceLayersApi } from '@/lib/api/reference-layers';
import { useMapLayersStore } from '@/stores/mapLayersStore';
import { projectHeatmap, referenceLayerKey } from '../utils/referenceLayer';

/**
 * The project's settings for public layers (project_layers): its style override and filter
 * for each. Keeps the reference layers on the map in step with them, so a filter or heatmap
 * set for the project shows on every map of the project, also after a reload. Colours are
 * not pushed: a map keeps its own saved style once the layer is on it.
 */
export function useProjectReferenceLayers(projectId: string) {
  const { data: catalog } = useQuery({
    queryKey: qk.referenceLayers.list(),
    queryFn: referenceLayersApi.list,
    staleTime: Infinity,
  });
  const links = useQuery({
    queryKey: qk.referenceLayers.projectLinks(projectId),
    queryFn: () => referenceLayersApi.projectLinks(projectId),
    staleTime: Infinity,
    enabled: !!projectId,
  });
  const layers = useMapLayersStore((s) => s.layers);
  const setReferenceMeta = useMapLayersStore((s) => s.setReferenceMeta);

  useEffect(() => {
    if (!catalog || !links.data) return;
    const byName = new Map(links.data.map((l) => [l.name, l]));
    for (const ref of catalog.items) {
      const id = referenceLayerKey(ref.id);
      const layer = layers[id];
      if (!layer?.reference) continue;
      const link = byName.get(ref.name);
      const filter = link?.filter ?? null;
      const heatmap = projectHeatmap(ref, link?.style_override);
      const current = layer.reference;
      if (
        JSON.stringify(current.filter ?? null) !== JSON.stringify(filter)
        || JSON.stringify(current.heatmap ?? null) !== JSON.stringify(heatmap)
      ) {
        setReferenceMeta(id, { filter, heatmap });
      }
    }
  }, [catalog, links.data, layers, setReferenceMeta]);

  return links;
}
