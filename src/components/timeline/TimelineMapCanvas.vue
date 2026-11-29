<template>
  <div
    ref="rootEl"
    class="tl-map-canvas-shell"
    data-testid="timeline-map-canvas"
    :data-projection="effectiveProjection"
    :data-interaction="interactionMode"
  >
    <div ref="containerEl" class="tl-map-canvas__viewport" />

    <div v-if="fallbackBanner" class="tl-map-canvas__banner" role="status">
      <span>{{ fallbackBanner }}</span>
      <button
        v-if="canRestoreGlobe"
        type="button"
        class="tl-map-canvas__banner-btn"
        @click="restoreGlobe"
      >
        返回三维地球
      </button>
    </div>

    <div v-if="mobileEditBlocked" class="tl-map-canvas__banner tl-map-canvas__banner--warn" role="alert">
      请使用桌面端大屏修订疆域边界
    </div>

    <!-- Non-WebGL / SSR-safe accessible fallback -->
    <div v-if="noWebGL" class="tl-map-canvas__fallback">
      <div class="tl-map-canvas__fallback-head">
        <span>当前环境未启用三维图形加速，已切换为简明地理索引视图</span>
        <span>投影：{{ effectiveProjection === 'globe' ? '三维地球' : '平面地图' }}</span>
      </div>
      <div class="tl-map-canvas__fallback-grid">
        <div v-if="territories.length" class="tl-map-canvas__fallback-col">
          <div class="tl-map-canvas__fallback-title">疆域版图（{{ territories.length }}）</div>
          <button
            v-for="feat in territories.slice(0, 12)"
            :key="feat.id"
            type="button"
            class="tl-map-canvas__fallback-item"
            @click="emit('select-territory', feat)"
          >
            <span class="tl-map-canvas__swatch" :style="{ background: feat.color_hex }" />
            <span>{{ feat.name }}</span>
          </button>
        </div>
        <div v-if="events.length" class="tl-map-canvas__fallback-col">
          <div class="tl-map-canvas__fallback-title">定位事件（{{ events.length }}）</div>
          <button
            v-for="ev in events.slice(0, 12)"
            :key="ev.id"
            type="button"
            class="tl-map-canvas__fallback-item"
            @click="emit('select-event', ev)"
          >
            <span>{{ ev.title }}</span>
          </button>
        </div>
        <div v-if="places.length" class="tl-map-canvas__fallback-col">
          <div class="tl-map-canvas__fallback-title">古今地名（{{ places.length }}）</div>
          <button
            v-for="pl in places.slice(0, 12)"
            :key="pl.id"
            type="button"
            class="tl-map-canvas__fallback-item"
            @click="emit('select-place', pl)"
          >
            <span>{{ formatPlaceLabel(pl) }}</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Map as MapLibreMap, StyleSpecification } from 'maplibre-gl'
import type {
  TimelineEvent,
  TimelineMapGeoFeature,
  TimelineMapPlaceItem,
  TimelineMapTrajectoryOverlay,
} from '@/types/timeline'
import { resolveCategoryMeta } from '@/utils/historicalDate'

export type MapProjectionMode = 'mercator' | 'globe'
export type PlaceLabelMode = 'ancient' | 'dual' | 'modern'
export type MapInteractionMode = 'browse' | 'pick-point' | 'draw-region' | 'edit-boundary'

const props = withDefaults(
  defineProps<{
    projectionMode?: MapProjectionMode
    placeLabelMode?: PlaceLabelMode
    interactionMode?: MapInteractionMode
    showRelief?: boolean
    showTerritories?: boolean
    showWaterways?: boolean
    showPlaces?: boolean
    showEvents?: boolean
    showHeatmap?: boolean
    territories?: TimelineMapGeoFeature[]
    waterways?: TimelineMapGeoFeature[]
    places?: TimelineMapPlaceItem[]
    events?: TimelineEvent[]
    trajectories?: TimelineMapTrajectoryOverlay[]
    heatmapPoints?: Array<{ latitude: number; longitude: number; weight: number }>
    selectedEventId?: string | null
    selectedTerritoryId?: string | null
    editingFeature?: TimelineMapGeoFeature | null
    beforeGeoJson?: string
    afterGeoJson?: string
    pickedCoordinate?: { lat: number; lng: number } | null
    center?: [number, number]
    zoom?: number
  }>(),
  {
    projectionMode: 'mercator',
    placeLabelMode: 'dual',
    interactionMode: 'browse',
    showRelief: false,
    showTerritories: true,
    showWaterways: true,
    showPlaces: true,
    showEvents: true,
    showHeatmap: false,
    territories: () => [],
    waterways: () => [],
    places: () => [],
    events: () => [],
    trajectories: () => [],
    heatmapPoints: () => [],
    selectedEventId: null,
    selectedTerritoryId: null,
    editingFeature: null,
    beforeGeoJson: '',
    afterGeoJson: '',
    pickedCoordinate: null,
    center: () => [113.2, 34.8],
    zoom: 5.1,
  },
)

const emit = defineEmits<{
  'update:projectionMode': [mode: MapProjectionMode]
  'map-click': [coord: { lat: number; lng: number }]
  'pick-coordinate': [coord: { lat: number; lng: number }]
  'select-territory': [feature: TimelineMapGeoFeature]
  'select-event': [event: TimelineEvent]
  'select-place': [place: TimelineMapPlaceItem]
  'region-drawn': [geojson: string]
  'boundary-changed': [geojson: string]
  'auto-fallback-planar': [reason: string]
}>()

const rootEl = ref<HTMLElement | null>(null)
const containerEl = ref<HTMLElement | null>(null)
const noWebGL = ref(false)
const mapReady = ref(false)
const effectiveProjection = ref<MapProjectionMode>(props.projectionMode)
const fallbackBanner = ref('')
const canRestoreGlobe = ref(false)
const mobileEditBlocked = ref(false)

let mapInstance: MapLibreMap | null = null
let terraDrawInstance: {
  start: () => void
  stop: () => void
  clear: () => void
  setMode: (mode: string) => void
  addFeatures: (features: any[]) => unknown
  getSnapshot: () => any[]
  on: (event: string, cb: (...args: any[]) => void) => void
} | null = null

const eventById = computed(() => new Map(props.events.map((e) => [e.id, e] as const)))
const territoryById = computed(() => new Map(props.territories.map((t) => [t.id, t] as const)))
const placeById = computed(() => new Map(props.places.map((p) => [p.id, p] as const)))

function formatPlaceLabel(place: TimelineMapPlaceItem): string {
  const ancient = place.active_name || place.canonical_name
  if (props.placeLabelMode === 'ancient') return ancient
  if (props.placeLabelMode === 'modern') return place.modern_name || ancient
  if (place.modern_name && place.modern_name !== ancient) {
    return `${ancient}（今${place.modern_name}）`
  }
  return ancient
}

function detectWebGL(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    return Boolean(gl)
  } catch {
    return false
  }
}

function buildBaseStyle(): StyleSpecification {
  return {
    version: 8,
    projection: { type: effectiveProjection.value },
    sources: {
      relief: {
        type: 'raster',
        tiles: ['/api/v1/timeline/tiles/relief/{z}/{x}/{y}'],
        tileSize: 256,
        maxzoom: 12,
      },
      territories: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      waterways: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      places: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      events: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      trajectories: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      heatmap: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      diffBefore: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      diffAfter: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      picker: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    },
    layers: [
      {
        id: 'paper-bg',
        type: 'background',
        paint: { 'background-color': '#f5f1e6' },
      },
      {
        id: 'relief-raster',
        type: 'raster',
        source: 'relief',
        layout: { visibility: props.showRelief ? 'visible' : 'none' },
        paint: { 'raster-opacity': 0.55 },
      },
      {
        id: 'territories-fill',
        type: 'fill',
        source: 'territories',
        paint: {
          'fill-color': ['coalesce', ['get', 'color'], '#7a3e65'],
          'fill-opacity': ['case', ['boolean', ['get', 'selected'], false], 0.42, 0.24],
        },
      },
      {
        id: 'territories-outline',
        type: 'line',
        source: 'territories',
        paint: {
          'line-color': ['coalesce', ['get', 'color'], '#7a3e65'],
          'line-width': ['case', ['boolean', ['get', 'selected'], false], 2.5, 1.3],
          'line-dasharray': [3, 2],
        },
      },
      {
        id: 'waterways-line',
        type: 'line',
        source: 'waterways',
        paint: {
          'line-color': '#497a96',
          'line-width': 2,
          'line-opacity': 0.78,
        },
      },
      {
        id: 'heatmap-layer',
        type: 'heatmap',
        source: 'heatmap',
        layout: { visibility: props.showHeatmap ? 'visible' : 'none' },
        paint: {
          'heatmap-weight': ['coalesce', ['get', 'weight'], 1],
          'heatmap-intensity': 1.2,
          'heatmap-radius': 28,
          'heatmap-opacity': 0.72,
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0,
            'rgba(180,132,42,0)',
            0.35,
            'rgba(180,132,42,0.45)',
            0.7,
            'rgba(166,68,56,0.75)',
            1,
            'rgba(122,28,28,0.9)',
          ],
        },
      },
      {
        id: 'trajectories-line',
        type: 'line',
        source: 'trajectories',
        filter: ['==', '$type', 'LineString'],
        paint: {
          'line-color': ['coalesce', ['get', 'color'], '#7a3e65'],
          'line-width': 2.4,
          'line-opacity': 0.88,
        },
      },
      {
        id: 'trajectories-stops',
        type: 'circle',
        source: 'trajectories',
        filter: ['==', '$type', 'Point'],
        paint: {
          'circle-radius': 5,
          'circle-color': ['coalesce', ['get', 'color'], '#7a3e65'],
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#ffffff',
        },
      },
      {
        id: 'places-dot',
        type: 'circle',
        source: 'places',
        paint: {
          'circle-radius': ['case', ['==', ['get', 'place_type'], 'capital'], 5, 3.5],
          'circle-color': '#1f2937',
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#f5f1e6',
        },
      },
      {
        id: 'events-dot',
        type: 'circle',
        source: 'events',
        paint: {
          'circle-radius': ['case', ['boolean', ['get', 'selected'], false], 8, 6],
          'circle-color': ['coalesce', ['get', 'color'], '#a64438'],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
        },
      },
      {
        id: 'diff-before-line',
        type: 'line',
        source: 'diffBefore',
        paint: {
          'line-color': '#dc2626',
          'line-width': 2.5,
          'line-dasharray': [4, 3],
        },
      },
      {
        id: 'diff-after-line',
        type: 'line',
        source: 'diffAfter',
        paint: {
          'line-color': '#16a34a',
          'line-width': 2.5,
        },
      },
      {
        id: 'picker-dot',
        type: 'circle',
        source: 'picker',
        paint: {
          'circle-radius': 7,
          'circle-color': '#2563eb',
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
        },
      },
    ],
  }
}

function setGeoJSONSource(id: string, data: Record<string, unknown>) {
  if (!mapInstance || !mapReady.value) return
  const src = mapInstance.getSource(id) as { setData?: (d: unknown) => void } | undefined
  if (src && typeof src.setData === 'function') {
    src.setData(data)
  }
}

function syncSources() {
  if (!mapInstance || !mapReady.value) return

  const setVis = (layerId: string, visible: boolean) => {
    if (mapInstance?.getLayer(layerId)) {
      mapInstance.setLayoutProperty(layerId, 'visibility', visible ? 'visible' : 'none')
    }
  }
  setVis('relief-raster', props.showRelief)
  setVis('territories-fill', props.showTerritories)
  setVis('territories-outline', props.showTerritories)
  setVis('waterways-line', props.showWaterways)
  setVis('places-dot', props.showPlaces)
  setVis('events-dot', props.showEvents)
  setVis('heatmap-layer', props.showHeatmap)

  setGeoJSONSource('territories', {
    type: 'FeatureCollection',
    features: props.territories
      .filter((t) => t.geometry && typeof t.geometry === 'object')
      .map((t) => ({
        type: 'Feature',
        id: t.id,
        properties: {
          id: t.id,
          name: t.name,
          color: t.color_hex || '#7a3e65',
          selected: t.id === props.selectedTerritoryId,
        },
        geometry: t.geometry,
      })),
  })

  setGeoJSONSource('waterways', {
    type: 'FeatureCollection',
    features: props.waterways
      .filter((w) => w.geometry && typeof w.geometry === 'object')
      .map((w) => ({
        type: 'Feature',
        properties: { id: w.id, name: w.name },
        geometry: w.geometry,
      })),
  })

  setGeoJSONSource('places', {
    type: 'FeatureCollection',
    features: props.places.map((p) => ({
      type: 'Feature',
      properties: {
        id: p.id,
        label: formatPlaceLabel(p),
        place_type: p.place_type,
      },
      geometry: { type: 'Point', coordinates: [p.longitude, p.latitude] },
    })),
  })

  setGeoJSONSource('events', {
    type: 'FeatureCollection',
    features: props.events
      .filter((e) => typeof e.latitude === 'number' && typeof e.longitude === 'number')
      .map((e) => ({
        type: 'Feature',
        properties: {
          id: e.id,
          title: e.title,
          color: resolveCategoryMeta(e.category).color,
          selected: e.id === props.selectedEventId,
        },
        geometry: { type: 'Point', coordinates: [e.longitude!, e.latitude!] },
      })),
  })

  const trajFeatures: Array<Record<string, unknown>> = []
  for (const traj of props.trajectories) {
    const validStops = traj.stops.filter((s) => Number.isFinite(s.latitude) && Number.isFinite(s.longitude))
    if (validStops.length >= 2) {
      trajFeatures.push({
        type: 'Feature',
        properties: { color: traj.color_hex, name: traj.name },
        geometry: {
          type: 'LineString',
          coordinates: validStops.map((s) => [s.longitude, s.latitude]),
        },
      })
    }
    for (const s of validStops) {
      trajFeatures.push({
        type: 'Feature',
        properties: { color: traj.color_hex, label: `${traj.name} · ${s.place_name}` },
        geometry: { type: 'Point', coordinates: [s.longitude, s.latitude] },
      })
    }
  }
  setGeoJSONSource('trajectories', { type: 'FeatureCollection', features: trajFeatures })

  setGeoJSONSource('heatmap', {
    type: 'FeatureCollection',
    features: props.heatmapPoints.map((pt) => ({
      type: 'Feature',
      properties: { weight: pt.weight },
      geometry: { type: 'Point', coordinates: [pt.longitude, pt.latitude] },
    })),
  })

  const parseGeoFeature = (raw?: string) => {
    if (!raw?.trim()) return []
    try {
      const parsed = JSON.parse(raw)
      if (parsed.type === 'FeatureCollection') return parsed.features || []
      if (parsed.type === 'Feature') return [parsed]
      return [{ type: 'Feature', properties: {}, geometry: parsed }]
    } catch {
      return []
    }
  }
  setGeoJSONSource('diffBefore', { type: 'FeatureCollection', features: parseGeoFeature(props.beforeGeoJson) })
  setGeoJSONSource('diffAfter', { type: 'FeatureCollection', features: parseGeoFeature(props.afterGeoJson) })

  setGeoJSONSource('picker', {
    type: 'FeatureCollection',
    features: props.pickedCoordinate
      ? [
          {
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'Point',
              coordinates: [props.pickedCoordinate.lng, props.pickedCoordinate.lat],
            },
          },
        ]
      : [],
  })
}

function stopDrawing() {
  if (terraDrawInstance) {
    try {
      terraDrawInstance.clear()
      terraDrawInstance.stop()
    } catch {
      // ignore cleanup errors
    }
    terraDrawInstance = null
  }
}

async function syncInteractionMode() {
  mobileEditBlocked.value = false
  stopDrawing()

  if (props.interactionMode === 'browse' || props.interactionMode === 'pick-point') {
    if (canRestoreGlobe.value) {
      fallbackBanner.value = '边界编辑已结束，可一键返回三维地球视图'
    } else {
      fallbackBanner.value = ''
    }
    return
  }

  if (props.interactionMode === 'edit-boundary' && typeof window !== 'undefined' && window.innerWidth < 768) {
    mobileEditBlocked.value = true
    return
  }

  if (effectiveProjection.value === 'globe') {
    effectiveProjection.value = 'mercator'
    canRestoreGlobe.value = true
    fallbackBanner.value = '已切换至平面地图以便精确编辑边界'
    emit('update:projectionMode', 'mercator')
    emit('auto-fallback-planar', '已切换至平面地图以便精确编辑边界')
    if (mapInstance && mapReady.value) {
      mapInstance.setProjection({ type: 'mercator' })
    }
  }

  if (!mapInstance || !mapReady.value) return
  try {
    const [{ TerraDraw, TerraDrawPolygonMode, TerraDrawRectangleMode, TerraDrawSelectMode }, { TerraDrawMapLibreGLAdapter }] =
      await Promise.all([import('terra-draw'), import('terra-draw-maplibre-gl-adapter')])

    const adapter = new TerraDrawMapLibreGLAdapter({ map: mapInstance })
    const draw = new TerraDraw({
      adapter,
      modes: [
        new TerraDrawPolygonMode(),
        new TerraDrawRectangleMode(),
        new TerraDrawSelectMode({
          flags: {
            polygon: {
              feature: {
                draggable: true,
                coordinates: { midpoints: true, draggable: true, deletable: true },
              },
            },
          },
        }),
      ],
    })
    draw.start()
    terraDrawInstance = draw as typeof terraDrawInstance

    if (props.interactionMode === 'draw-region') {
      draw.setMode('polygon')
      draw.on('finish', () => {
        const snap = draw.getSnapshot()
        const poly = snap.find((f) => f.geometry?.type === 'Polygon')
        if (poly) emit('region-drawn', JSON.stringify(poly.geometry))
      })
    } else if (props.interactionMode === 'edit-boundary') {
      draw.setMode('select')
      if (props.editingFeature?.geometry && props.editingFeature.geometry.type === 'Polygon') {
        draw.addFeatures([
          {
            type: 'Feature',
            geometry: props.editingFeature.geometry as any,
            properties: { mode: 'polygon' },
          },
        ])
      }
      draw.on('change', () => {
        const snap = draw.getSnapshot()
        const poly = snap.find((f) => f.geometry?.type === 'Polygon')
        if (poly) emit('boundary-changed', JSON.stringify(poly.geometry))
      })
    }
  } catch {
    // Non-fatal in limited graphics environments
  }
}

function restoreGlobe() {
  effectiveProjection.value = 'globe'
  canRestoreGlobe.value = false
  fallbackBanner.value = ''
  emit('update:projectionMode', 'globe')
  if (mapInstance && mapReady.value) {
    mapInstance.setProjection({ type: 'globe' })
  }
}

watch(
  () => props.projectionMode,
  (mode) => {
    effectiveProjection.value = mode
    if (mode === 'globe') {
      canRestoreGlobe.value = false
      fallbackBanner.value = ''
    }
    if (mapInstance && mapReady.value) {
      mapInstance.setProjection({ type: mode })
    }
  },
)

watch(
  () => [
    props.showRelief,
    props.showTerritories,
    props.showWaterways,
    props.showPlaces,
    props.showEvents,
    props.showHeatmap,
    props.territories,
    props.waterways,
    props.places,
    props.events,
    props.trajectories,
    props.heatmapPoints,
    props.selectedEventId,
    props.selectedTerritoryId,
    props.beforeGeoJson,
    props.afterGeoJson,
    props.pickedCoordinate,
    props.placeLabelMode,
  ],
  () => syncSources(),
  { deep: true },
)

watch(
  () => [props.interactionMode, props.editingFeature?.id],
  () => void syncInteractionMode(),
)

onMounted(async () => {
  if (!detectWebGL() || !containerEl.value) {
    noWebGL.value = true
    return
  }
  try {
    const [maplibre, workerMod] = await Promise.all([
      import('maplibre-gl'),
      import('maplibre-gl/dist/maplibre-gl-worker.mjs?url'),
      import('maplibre-gl/dist/maplibre-gl.css'),
    ])
    if (workerMod?.default && typeof maplibre.setWorkerUrl === 'function') {
      maplibre.setWorkerUrl(workerMod.default)
    }
    const map = new maplibre.Map({
      container: containerEl.value,
      style: buildBaseStyle(),
      center: props.center,
      zoom: props.zoom,
      attributionControl: false,
    })
    map.addControl(new maplibre.NavigationControl({ showCompass: true }), 'top-right')
    mapInstance = map

    map.on('load', () => {
      mapReady.value = true
      syncSources()
      void syncInteractionMode()
    })

    map.on('click', (e) => {
      if (props.interactionMode === 'pick-point') {
        emit('pick-coordinate', {
          lat: Number(e.lngLat.lat.toFixed(5)),
          lng: Number(e.lngLat.lng.toFixed(5)),
        })
        return
      }
      if (props.interactionMode !== 'browse') return

      const evHits = map.queryRenderedFeatures(e.point, { layers: ['events-dot'] })
      if (evHits.length) {
        const id = String(evHits[0].properties?.id || '')
        const matched = eventById.value.get(id)
        if (matched) {
          emit('select-event', matched)
          return
        }
      }

      const placeHits = map.queryRenderedFeatures(e.point, { layers: ['places-dot'] })
      if (placeHits.length) {
        const id = String(placeHits[0].properties?.id || '')
        const matched = placeById.value.get(id)
        if (matched) {
          emit('select-place', matched)
          return
        }
      }

      const terrHits = map.queryRenderedFeatures(e.point, { layers: ['territories-fill'] })
      if (terrHits.length) {
        const id = String(terrHits[0].properties?.id || '')
        const matched = territoryById.value.get(id)
        if (matched) {
          emit('select-territory', matched)
          return
        }
      }

      emit('map-click', {
        lat: Number(e.lngLat.lat.toFixed(5)),
        lng: Number(e.lngLat.lng.toFixed(5)),
      })
    })
  } catch {
    noWebGL.value = true
  }
})

onBeforeUnmount(() => {
  stopDrawing()
  if (mapInstance) {
    mapInstance.remove()
    mapInstance = null
  }
})
</script>

<style scoped>
.tl-map-canvas-shell {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 24rem;
  background: #f5f1e6;
  overflow: hidden;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
}

.tl-map-canvas__viewport {
  width: 100%;
  height: 100%;
}

.tl-map-canvas__banner {
  position: absolute;
  top: 0.75rem;
  left: 50%;
  transform: translateX(-50%);
  z-index: 6;
  display: inline-flex;
  align-items: center;
  gap: 0.65rem;
  padding: 0.45rem 0.85rem;
  background: #ffffff;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  color: var(--a-color-fg);
  font-size: 0.78rem;
  font-weight: 500;
}

.tl-map-canvas__banner--warn {
  border-color: var(--a-color-danger);
  color: var(--a-color-danger);
}

.tl-map-canvas__banner-btn {
  border: 1px solid var(--a-color-fg);
  border-radius: var(--a-radius-control);
  background: var(--a-color-fg);
  color: var(--a-color-bg);
  padding: 0.2rem 0.55rem;
  font-size: 0.74rem;
  cursor: pointer;
}

.tl-map-canvas__fallback {
  position: absolute;
  inset: 0;
  padding: 1rem;
  overflow-y: auto;
  background: #f5f1e6;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.tl-map-canvas__fallback-head {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
  flex-wrap: wrap;
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--a-color-muted);
  border-bottom: 1px solid var(--a-color-border-soft);
  padding-bottom: 0.5rem;
}

.tl-map-canvas__fallback-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
  gap: 0.75rem;
}

.tl-map-canvas__fallback-col {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.tl-map-canvas__fallback-title {
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--a-color-fg);
}

.tl-map-canvas__fallback-item {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.4rem 0.6rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: #ffffff;
  color: var(--a-color-fg);
  font-size: 0.78rem;
  text-align: left;
  cursor: pointer;
}

.tl-map-canvas__fallback-item:hover {
  border-color: var(--a-color-fg);
}

.tl-map-canvas__swatch {
  width: 0.6rem;
  height: 0.6rem;
  border-radius: 2px;
  flex-shrink: 0;
}
</style>
