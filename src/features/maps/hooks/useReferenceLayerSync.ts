'use client';

import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { datasetsApi } from '@/lib/api/datasets';
import { referenceLayersApi } from '@/lib/api/reference-layers';
import { useMapLayersStore, wasLayerLocallyRemoved } from '@/stores/mapLayersStore';
import type { MapApiLayer } from '@/types/api';
import type { LayerStyle } from '../types';
import { referenceLayerKey, isVectorReference } from '../utils/referenceLayer';

const STYLE_SAVE_DELAY = 800;

/**
 * Keeps reference layers on a map in step with the backend, the way annotation sets are:
 * restores the saved ones when the map loads, saves a layer when it is added to the map,
 * deletes its row when it is removed, and saves style edits (debounced). Visibility and
 * opacity are saved by the editor's generic layer sync.
 */
export function useReferenceLayerSync(mapId: string, savedLayers: MapApiLayer[] | undefined) {
  const { data: catalog } = useQuery({
    queryKey: qk.referenceLayers.list(),
    queryFn: referenceLayersApi.list,
    staleTime: Infinity,
  });

  // ── Restore ────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!catalog || !savedLayers?.length) return;
    const { addReferenceLayer, setBackendLayerId } = useMapLayersStore.getState();
    const saved = savedLayers
      .filter((bl) => bl.source_type === 'reference_layer' && bl.reference_layer_id)
      .sort((a, b) => a.z_index - b.z_index);
    for (const bl of saved) {
      const key = referenceLayerKey(bl.reference_layer_id as string);
      // Always record the row id, even if the layer is already local, so a reload does not
      // save the same layer a second time.
      setBackendLayerId(key, bl.id);
      if (useMapLayersStore.getState().layers[key] || wasLayerLocallyRemoved(key)) continue;
      // A layer that was hidden or unpublished since the map was saved is simply not restored.
      const ref = catalog.items.find((i) => i.id === bl.reference_layer_id);
      if (!ref) continue;
      addReferenceLayer(ref, {
        name: bl.name,
        visible: bl.visible,
        opacity: bl.opacity,
        zIndex: bl.z_index,
        style: (bl.style_override ?? undefined) as Partial<LayerStyle> | undefined,
      });
    }
  }, [catalog, savedLayers]);

  // ── Save / delete / style ──────────────────────────────────────────────────
  const savingRef = useRef<Set<string>>(new Set());
  const styleTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    if (!mapId) return;
    const timers = styleTimers.current;
    // removeLayer drops a layer and its backend id in one update, so by the time the layers
    // listener below sees the removal the id is gone from the store. Remember every id seen.
    const knownBackendIds = new Map<string, string>();
    const unsubIds = useMapLayersStore.subscribe(
      (s) => s.backendLayerIds,
      (ids) => {
        for (const [key, value] of Object.entries(ids)) knownBackendIds.set(key, value);
      },
      { fireImmediately: true },
    );
    const unsub = useMapLayersStore.subscribe(
      (s) => s.layers,
      (current, prev) => {
        for (const [id, layer] of Object.entries(current)) {
          if (layer.sourceType !== 'reference_layer' || !layer.reference) continue;
          const ref = layer.reference;
          const old = prev[id];

          if (!old) {
            if (savingRef.current.has(id)) continue;
            if (useMapLayersStore.getState().backendLayerIds[id]) continue;
            savingRef.current.add(id);
            datasetsApi
              .addMapLayer(mapId, {
                name: layer.name ?? ref.title,
                layer_type: isVectorReference({ format: ref.format }) ? 'vector' : 'raster',
                source_type: 'reference_layer',
                reference_layer_id: ref.referenceLayerId,
                opacity: layer.opacity,
                visible: layer.visible,
                z_index: layer.zIndex,
                style_override: { ...layer.style },
              })
              .then((row) => useMapLayersStore.getState().setBackendLayerId(id, row.id))
              .catch(() => savingRef.current.delete(id));
          } else if (layer.style !== old.style) {
            const backendId = useMapLayersStore.getState().backendLayerIds[id];
            if (!backendId) continue;
            clearTimeout(timers.get(id));
            timers.set(
              id,
              setTimeout(() => {
                datasetsApi.updateMapLayer(mapId, backendId, { style_override: { ...layer.style } }).catch(() => {});
              }, STYLE_SAVE_DELAY),
            );
          }
        }

        for (const [id, layer] of Object.entries(prev)) {
          if (current[id] || layer.sourceType !== 'reference_layer') continue;
          savingRef.current.delete(id);
          clearTimeout(timers.get(id));
          const backendId = knownBackendIds.get(id) ?? useMapLayersStore.getState().backendLayerIds[id];
          knownBackendIds.delete(id);
          if (backendId) datasetsApi.deleteMapLayer(mapId, backendId).catch(() => {});
        }
      },
    );
    return () => {
      unsubIds();
      unsub();
      timers.forEach(clearTimeout);
      timers.clear();
    };
  }, [mapId]);
}
