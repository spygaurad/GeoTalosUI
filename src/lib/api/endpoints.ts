/**
 * Central registry of all backend API endpoint paths.
 *
 * Base URL is configured in src/lib/api/client.ts via NEXT_PUBLIC_API_URL.
 * These paths are relative to that base and map 1-to-1 with the backend routes
 * documented in docs/api-endpoints.md.
 *
 * Usage:
 *   import { EP } from '@/lib/api/endpoints';
 *   apiClient.get(EP.projects.list)
 *   apiClient.get(EP.projects.detail(id))
 */
export const EP = {
  health: 'health',

  auth: {
    sync: 'auth/sync',
  },

  organizations: {
    list: 'organizations',
    detail: (orgId: string) => `organizations/${orgId}`,
  },

  projects: {
    list: 'projects',
    create: 'projects',
    detail: (id: string) => `projects/${id}`,
    update: (id: string) => `projects/${id}`,
    delete: (id: string) => `projects/${id}`,
    members: (id: string) => `projects/${id}/members`,
    datasets: (id: string) => `projects/${id}/datasets`,
  },

  maps: {
    list: 'maps',
    create: 'maps',
    detail: (id: string) => `maps/${id}`,
    update: (id: string) => `maps/${id}`,
    delete: (id: string) => `maps/${id}`,
    layers: (mapId: string) => `maps/${mapId}/layers`,
    layerDetail: (mapId: string, layerId: string) => `maps/${mapId}/layers/${layerId}`,
    layersReorder: (mapId: string) => `maps/${mapId}/layers/reorder`,
    /** GET /maps/{map_id}/datasets — datasets attached to the map */
    datasets: (mapId: string) => `maps/${mapId}/datasets`,
    /** GET /maps/{map_id}/aoi/resources?bbox=… — datasets + items + vectors + raster masks in AOI bbox */
    aoiResources: (mapId: string) => `maps/${mapId}/aoi/resources`,
    /** GET /maps/{map_id}/datasets/{dataset_id}/items/in-aoi?bbox=… — dataset items intersecting AOI */
    datasetItemsInAoi: (mapId: string, datasetId: string) =>
      `maps/${mapId}/datasets/${datasetId}/items/in-aoi`,
    /** GET /maps/{map_id}/datasets/{dataset_id}/preview?bbox=… — TiTiler PNG/JPEG clipped to AOI */
    datasetPreview: (mapId: string, datasetId: string) =>
      `maps/${mapId}/datasets/${datasetId}/preview`,
    /** GET /maps/{map_id}/datasets/{dataset_id}/items/{item_id}/preview?bbox=… — single item preview */
    datasetItemPreview: (mapId: string, datasetId: string, itemId: string) =>
      `maps/${mapId}/datasets/${datasetId}/items/${itemId}/preview`,
  },

  mapAois: {
    list: (mapId: string) => `maps/${mapId}/aois`,
    detail: (mapId: string, aoiId: string) => `maps/${mapId}/aois/${aoiId}`,
    selection: (mapId: string, aoiId: string) => `maps/${mapId}/aois/${aoiId}/selection`,
    rendering: (mapId: string, aoiId: string) => `maps/${mapId}/aois/${aoiId}/rendering`,
    timeline: (mapId: string, aoiId: string) => `maps/${mapId}/aois/${aoiId}/timeline`,
    timelinePrepare: (mapId: string, aoiId: string) => `maps/${mapId}/aois/${aoiId}/timeline/prepare`,
    tileJson: (mapId: string, aoiId: string) => `maps/${mapId}/aois/${aoiId}/tilejson`,
    inference: (mapId: string, aoiId: string) => `maps/${mapId}/aois/${aoiId}/inference`,
  },

  jobs: {
    inference: 'jobs/inference',
    detail: (id: string) => `jobs/${id}`,
    retry: (id: string) => `jobs/${id}/retry`,
  },

  apiKeys: {
    list: 'api-keys',
    create: 'api-keys',
    delete: (id: string) => `api-keys/${id}`,
  },

  datasets: {
    list: 'datasets',
    create: 'datasets',
    detail: (id: string) => `datasets/${id}`,
    update: (id: string) => `datasets/${id}`,
    delete: (id: string) => `datasets/${id}`,
    purge: (id: string) => `datasets/${id}/purge`,
    items: (id: string) => `datasets/${id}/items`,
    itemTileConfig: (datasetId: string, itemId: string) =>
      `datasets/${datasetId}/items/${itemId}/tile-config`,
    itemTileConfigByStacId: (datasetId: string, stacItemId: string) =>
      `datasets/${datasetId}/items/by-stac-id/${stacItemId}/tile-config`,
    downloadUrl: (id: string) => `datasets/${id}/download-url`,
    tileJson: (id: string) => `datasets/${id}/tilejson`,
    /** GET /datasets/{id}/raster-values — unique pixel values of a segmentation mask (live read) */
    rasterValues: (id: string) => `datasets/${id}/raster-values`,
    /** PATCH /datasets/{id}/class-map — store value→class mapping for a segmentation mask */
    classMap: (id: string) => `datasets/${id}/class-map`,
    // Multipart upload flow — correct nested paths per API docs:
    //   Step 1: POST /datasets              → create metadata record → dataset_id
    //   Step 2: POST /datasets/{id}/uploads/initiate → start multipart upload
    //   Step 3: PUT <presigned_url>          → upload parts directly to MinIO
    //   Step 4: POST /datasets/{id}/uploads/{uid}/part-urls → more parts if needed
    //   Step 5: POST /datasets/{id}/uploads/{uid}/complete → finalize + enqueue ingestion
    //   Abort:  DELETE /datasets/{id}/uploads/{uid}
    uploadInitiate: (datasetId: string) =>
      `datasets/${datasetId}/uploads/initiate`,
    /** Fetch presigned S3 PUT URLs for parts beyond the initial batch. */
    uploadPartUrls: (datasetId: string, uploadId: string) =>
      `datasets/${datasetId}/uploads/${uploadId}/part-urls`,
    /** Proxy PUT — browser → API → MinIO (no presigned URL needed). */
    uploadPartProxy: (datasetId: string, uploadId: string, partNumber: number) =>
      `datasets/${datasetId}/uploads/${uploadId}/parts/${partNumber}`,
    uploadComplete: (datasetId: string, uploadId: string) =>
      `datasets/${datasetId}/uploads/${uploadId}/complete`,
    uploadAbort: (datasetId: string, uploadId: string) =>
      `datasets/${datasetId}/uploads/${uploadId}`,
  },

  stac: {
    search: 'stac/search',
    collections: 'stac/collections',
    collectionItems: (id: string) => `stac/collections/${id}/items`,
  },

  annotations: {
    list: 'annotations',
    create: 'annotations',
    detail: (id: string) => `annotations/${id}`,
    update: (id: string) => `annotations/${id}`,
    updateStatus: (id: string) => `annotations/${id}/status`,
    delete: (id: string) => `annotations/${id}`,
    versions: (id: string) => `annotations/${id}/versions`,
    bulkImport: 'annotations/bulk-import',
    bulkUpdate: 'annotations/bulk-update',
    bulkDelete: 'annotations/bulk-delete',
    bulkExport: 'annotations/bulk-export',
  },

  annotationSets: {
    listByProject: (projectId: string) => `projects/${projectId}/annotation-sets`,
    listByOrg: () => `annotation-sets`,
    bulkPurge: 'annotation-sets/bulk-purge',
    listByMap: (mapId: string) => `maps/${mapId}/annotation-sets`,
    /** Attach a set to a map (creates the mount so the layer persists). */
    mount: (mapId: string) => `maps/${mapId}/annotation-sets/mount`,
    /** Detach a set from a map (removes the mount; does NOT delete the set). */
    unmount: (mapId: string, setId: string) =>
      `maps/${mapId}/annotation-sets/${setId}/unmount`,
    detail: (id: string) => `annotation-sets/${id}`,
    /** Permanently delete a set and all its annotations (admin-only, irreversible). */
    purge: (id: string) => `annotation-sets/${id}/purge`,
    reviewStatus: (id: string) => `annotation-sets/${id}/review-status`,
    tiles: (id: string) => `annotation-sets/${id}/tiles/{z}/{x}/{y}.pbf`,
    bounds: (id: string) => `annotation-sets/${id}/bounds`,
    features: (id: string) => `annotation-sets/${id}/features`,
    import: (id: string) => `annotation-sets/${id}/import`,
    importCsv: (id: string) => `annotation-sets/${id}/import-csv`,
    export: (id: string) => `annotation-sets/${id}/export`,
    createStandalone: () => `annotation-sets`,
    addAnnotation: (id: string) => `annotation-sets/${id}/annotations`,
    annotationDetail: (setId: string, annId: string) =>
      `annotation-sets/${setId}/annotations/${annId}`,
    /** Promote a single annotation into the map's human-verified set. */
    verifyAnnotation: (setId: string, annId: string) =>
      `annotation-sets/${setId}/annotations/${annId}/verify`,
    /** Auto-resolves annotation set — creates one if needed. */
    addAnnotationOnMap: (mapId: string) => `maps/${mapId}/annotations`,
    /** Preview unique pixel values in a raster band for value→class mapping. */
    rasterValues: (setId: string) => `annotation-sets/${setId}/raster/values`,
    /** Save (or update) the raster class-value mapping config for a set. */
    rasterConfig: (setId: string) => `annotation-sets/${setId}/raster/config`,
  },

  annotationSetCollections: {
    list: 'annotation-set-collections',
    create: 'annotation-set-collections',
    detail: (id: string) => `annotation-set-collections/${id}`,
    update: (id: string) => `annotation-set-collections/${id}`,
    delete: (id: string) => `annotation-set-collections/${id}`,
    /** Sets belonging to a collection (paginated). */
    sets: (id: string) => `annotation-set-collections/${id}/annotation-sets`,
    /** Remove one set from the collection (does NOT delete the set). */
    removeSet: (id: string, setId: string) =>
      `annotation-set-collections/${id}/annotation-sets/${setId}`,
  },

  annotationSchemas: {
    list: 'annotation-schemas',
    create: 'annotation-schemas',
    detail: (id: string) => `annotation-schemas/${id}`,
    update: (id: string) => `annotation-schemas/${id}`,
    delete: (id: string) => `annotation-schemas/${id}`,
    classes: (schemaId: string) => `annotation-schemas/${schemaId}/classes`,
    classDetail: (schemaId: string, classId: string) =>
      `annotation-schemas/${schemaId}/classes/${classId}`,
    classStyle: (schemaId: string, classId: string) =>
      `annotation-schemas/${schemaId}/classes/${classId}/style`,
  },

  // Standalone annotation classes (for direct get/update/delete)
  annotationClasses: {
    detail: (classId: string) => `annotation-classes/${classId}`,
    update: (classId: string) => `annotation-classes/${classId}`,
    delete: (classId: string) => `annotation-classes/${classId}`,
  },

  styles: {
    list: 'styles',
    create: 'styles',
    detail: (styleId: string) => `styles/${styleId}`,
    update: (styleId: string) => `styles/${styleId}`,
    delete: (styleId: string) => `styles/${styleId}`,
  },

  labelSchemas: {
    list: 'label-schemas',
    create: 'label-schemas',
    detail: (id: string) => `label-schemas/${id}`,
    delete: (id: string) => `label-schemas/${id}`,
  },

  trackedObjects: {
    list: 'tracked-objects',
    create: 'tracked-objects',
    detail: (id: string) => `tracked-objects/${id}`,
    update: (id: string) => `tracked-objects/${id}`,
    delete: (id: string) => `tracked-objects/${id}`,
    merge: 'tracked-objects/merge',
    observations: (id: string) => `tracked-objects/${id}/observations`,
  },

  models: {
    list: 'models',
    create: 'models',
    detail: (id: string) => `models/${id}`,
    update: (id: string) => `models/${id}`,
    delete: (id: string) => `models/${id}`,
  },

  inference: {
    run: 'inference',
    adapters: 'inference/adapters',
    adapterSchema: (name: string) => `inference/adapters/${name}/schema`,
  },

  embeddings: {
    create: 'embeddings',
    detail: (id: string) => `embeddings/${id}`,
    search: 'embeddings/search',
    aoiScan: 'embeddings/aoi-scan',
    anomalyScan: 'embeddings/anomaly-scan',
    exemplarScan: 'embeddings/exemplar-scan',
    autoAnnotate: 'embeddings/auto-annotate',
  },

  sam3: {
    autoAnnotate: 'sam3/auto-annotate',
    pointMask: 'sam3/point-mask',
    segmentAll: 'sam3/segment-all',
    refineSet: 'sam3/refine-annotation-set',
    segmentAllMasks: (jobId: string) => `sam3/segment-all/${jobId}/masks`,
    segmentAllCancel: (jobId: string) => `sam3/segment-all/${jobId}/cancel`,
    interactiveCommit: 'sam3/interactive-commit',
    refineMasks: 'sam3/refine-masks',
    existingInAoi: (setId: string) => `sam3/annotation-sets/${setId}/in-aoi`,
    applyToSet: (setId: string) => `sam3/annotation-sets/${setId}/apply`,
    maskEmbeddings: 'sam3/mask-embeddings',
    maskClusters: (jobId: string) => `sam3/mask-embeddings/${jobId}/clusters`,
    maskSimilar: (jobId: string) => `sam3/mask-embeddings/${jobId}/similar`,
    maskCrops: 'sam3/mask-crops',
    maskThumbs: (jobId: string) => `sam3/mask-embeddings/${jobId}/thumbs`,
  },

  // DINOv2 tier: shared frozen backbone + one trained head per class.
  // finetune returns a Job (202) — poll via jobs.detail like embeddings.aoiScan.
  dino: {
    exportPreview: 'dino/export-preview',
    aoiAnnotationSets: 'dino/aoi-annotation-sets',
    yoloBases: 'dino/yolo-bases',
    runModel: (id: string) => `dino/runs/${id}/model`,
    runModelOnnx: (id: string) => `dino/runs/${id}/model/onnx`,
    runModelDownload: (id: string) => `dino/runs/${id}/model/download`,
    finetune: 'dino/finetune',
    runs: 'dino/runs',
    datasets: 'dino/datasets',
    dataset: (id: string) => `dino/datasets/${id}`,
    datasetRebuild: (id: string) => `dino/datasets/${id}/rebuild`,
    datasetItems: (id: string) => `dino/datasets/${id}/items`,
    datasetImage: (id: string) => `dino/datasets/${id}/image`,
    datasetDownload: (id: string) => `dino/datasets/${id}/download`,
    tunedConfigs: (id: string) => `dino/datasets/${id}/tuned-configs`,
    tunedConfig: (id: string) => `dino/datasets/${id}/tuned-config`,
    runReport: (id: string) => `dino/runs/${id}/report`,
  },

  analysis: {
    timeseries: 'analysis/timeseries',
    changeDetection: 'analysis/change-detection',
  },

  map: {
    /** Call once per session/project change — do not poll. Pass ?project_id= for project mosaic. */
    context: 'map/context',
  },

  alerts: {
    list: 'alerts',
    create: 'alerts',
    detail: (id: string) => `alerts/${id}`,
    updateStatus: (id: string) => `alerts/${id}/status`,
    delete: (id: string) => `alerts/${id}`,
  },

  alertSubscriptions: {
    list: 'alert-subscriptions',
    create: 'alert-subscriptions',
    detail: (id: string) => `alert-subscriptions/${id}`,
    update: (id: string) => `alert-subscriptions/${id}`,
    delete: (id: string) => `alert-subscriptions/${id}`,
  },

  tiles: {
    // Tier 1: Collection-level tiles (whole dataset)
    collectionTile: (collectionId: string, z: number, x: number, y: number, fmt: string) =>
      `tiles/collections/${collectionId}/${z}/${x}/${y}.${fmt}`,
    // Tier 2: Item-level tiles (single STAC item)
    itemTile: (collectionId: string, itemId: string, z: number, x: number, y: number, fmt: string) =>
      `tiles/collections/${collectionId}/items/${itemId}/${z}/${x}/${y}.${fmt}`,
    // Tier 3: Search-based mosaics (multi-collection / multi-item)
    mosaicTile: (searchId: string, z: number, x: number, y: number, fmt: string) =>
      `tiles/mosaic/${searchId}/${z}/${x}/${y}.${fmt}`,
    multiDatasetTileJson: 'tiles/mosaic/multi-dataset/tilejson',
    multiItemTileJson: 'tiles/mosaic/multi-item/tilejson',
    // Legacy
    stacTile: (z: number, x: number, y: number, fmt: string) =>
      `tiles/stac/${z}/${x}/${y}.${fmt}`,
  },

  basemaps: {
    list: 'basemaps',
    create: 'basemaps',
    detail: (id: string) => `basemaps/${id}`,
    update: (id: string) => `basemaps/${id}`,
    delete: (id: string) => `basemaps/${id}`,
  },

  featureLayers: {
    layers: 'feature-layers/layers',
    upload: 'feature-layers/upload',
    layer: (name: string) => `feature-layers/layers/${encodeURIComponent(name)}`,
    style: (name: string) => `feature-layers/layers/${encodeURIComponent(name)}/style`,
  },

  referenceLayers: {
    list: 'reference-layers',
    sources: 'reference-layers/sources',
    projectLinks: (projectId: string) => `projects/${projectId}/reference-layers`,
    projectLink: (projectId: string, name: string) => `projects/${projectId}/reference-layers/${name}`,
    admin: 'reference-layers/admin',
    adminLayer: (name: string) => `reference-layers/${name}`,
    adminSources: 'reference-layers/admin/sources',
    adminSource: (key: string) => `reference-layers/admin/sources/${key}`,
    adminSeed: 'reference-layers/admin/seed',
    uploads: 'reference-layers/uploads',
    uploadPart: (layerId: string, n: number) => `reference-layers/uploads/${layerId}/parts/${n}`,
    uploadComplete: (layerId: string) => `reference-layers/uploads/${layerId}/complete`,
    upload: (layerId: string) => `reference-layers/uploads/${layerId}`,
  },

  bookmarks: {
    list: 'bookmarks',
    create: 'bookmarks',
    detail: (id: string) => `bookmarks/${id}`,
    update: (id: string) => `bookmarks/${id}`,
    delete: (id: string) => `bookmarks/${id}`,
  },

  mapLayers: {
    list: (projectId: string) => `projects/${projectId}/map-layers`,
    create: (projectId: string) => `projects/${projectId}/map-layers`,
    detail: (refId: string) => `map-layers/${refId}`,
    updateStyle: (refId: string) => `map-layers/${refId}/style`,
    delete: (refId: string) => `map-layers/${refId}`,
  },
  automation: {
    nodeCatalog: 'automation/node-catalog',
    pipelines: 'automation/pipelines',
    pipelineDetail: (id: string) => `automation/pipelines/${id}`,
    pipelineValidate: (id: string) => `automation/pipelines/${id}/validate`,
    pipelineDuplicate: (id: string) => `automation/pipelines/${id}/duplicate`,
    pipelineRun: (id: string) => `automation/pipelines/${id}/run`,
    pipelineRuns: (id: string) => `automation/pipelines/${id}/runs`,
    runDetail: (runId: string) => `automation/runs/${runId}`,
    runSteps: (runId: string) => `automation/runs/${runId}/steps`,
    runStepDetail: (runId: string, stepId: string) =>
      `automation/runs/${runId}/steps/${stepId}`,
    runCancel: (runId: string) => `automation/runs/${runId}/cancel`,
    runRetry: (runId: string) => `automation/runs/${runId}/retry`,
    projectRuns: (projectId: string) => `projects/${projectId}/runs`,
    sseStream: 'events/stream',
  },
} as const;
