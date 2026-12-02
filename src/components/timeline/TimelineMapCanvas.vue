<template>
  <div
    ref="rootEl"
    class="tl-map-canvas-shell"
    :class="{
      'is-space-globe': effectiveProjection === 'globe' && baseLayer === 'satellite',
      'is-pick-mode': interactionMode === 'pick-point',
    }"
    data-testid="timeline-map-canvas"
    :data-projection="effectiveProjection"
    :data-base-layer="baseLayer"
    :data-interaction="interactionMode"
  >
    <div ref="containerEl" class="tl-map-canvas__viewport" />

    <!-- Subtle loading status until map engine and first base tiles appear -->
    <div
      v-if="!noWebGL && loadingPhase !== 'ready'"
      class="tl-map-canvas__loading"
      data-testid="map-loading-overlay"
      role="status"
      aria-live="polite"
    >
      <span class="tl-map-canvas__loading-dot" />
      <span>{{ loadingPhase === 'engine' ? '正在初始化三维地球…' : '正在载入卫星底图…' }}</span>
    </div>

    <!-- Hover Tooltip for Event / Place / Trajectory Point -->
    <div
      v-if="hoverInfo"
      class="tl-map-canvas__tooltip"
      :style="{ left: `${hoverInfo.x}px`, top: `${hoverInfo.y}px` }"
    >
      <div class="tl-map-canvas__tooltip-title">{{ hoverInfo.title }}</div>
      <div v-if="hoverInfo.sub" class="tl-map-canvas__tooltip-sub">{{ hoverInfo.sub }}</div>
    </div>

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

    <div v-else-if="interactionMode === 'pick-point'" class="tl-map-canvas__banner" role="status">
      <span>球面落针模式：点击地球任意位置即可定标并添加时间标注</span>
    </div>

    <div v-if="mobileEditBlocked" class="tl-map-canvas__banner tl-map-canvas__banner--warn" role="alert">
      请使用桌面端大屏修订疆域边界
    </div>

    <!-- Bottom-left Live Coordinate & 3D View Quick Controls -->
    <div v-if="!noWebGL" class="tl-map-canvas__status-bar">
      <span class="tl-map-canvas__coords" data-testid="map-live-coords">
        {{ liveCoordinateLabel }}
      </span>
      <button
        type="button"
        class="tl-map-canvas__tilt-btn"
        data-testid="map-reset-globe"
        @click="resetGlobeOverview"
      >
        全球视野
      </button>
      <button
        type="button"
        class="tl-map-canvas__tilt-btn"
        :class="{ 'is-active': isTilted }"
        data-testid="map-tilt-toggle"
        @click="toggleCameraTilt"
      >
        {{ isTilted ? '俯视地表' : '三维地形视角' }}
      </button>
      <button
        v-if="pickedCoordinate"
        type="button"
        class="tl-map-canvas__tilt-btn"
        @click="flyToCoordinate(pickedCoordinate.lat, pickedCoordinate.lng, { zoom: 9.2, pitch: 48 })"
      >
        回到落针点
      </button>
    </div>

    <!-- Non-WebGL / SSR-safe accessible fallback -->
    <div v-if="noWebGL" class="tl-map-canvas__fallback">
      <div class="tl-map-canvas__fallback-head">
        <span>当前环境未启用三维图形加速，已切换为简明地理索引视图</span>
        <span>
          视图：{{ effectiveProjection === 'globe' ? '三维地球' : '平面地图' }} ·
          {{ baseLayerLabel }}
        </span>
      </div>
      <div v-if="pickedCoordinate" class="tl-map-canvas__fallback-picked">
        已选定坐标：{{ formatLatLngCN(pickedCoordinate.lat, pickedCoordinate.lng, 5) }}
      </div>
      <div class="tl-map-canvas__fallback-grid">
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
        <div v-if="territories.length && showTerritories" class="tl-map-canvas__fallback-col">
          <div class="tl-map-canvas__fallback-title">政权范围（{{ territories.length }}）</div>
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
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Map as MapLibreMap, Marker as MapLibreMarker, StyleSpecification } from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type {
  TimelineEvent,
  TimelineMapGeoFeature,
  TimelineMapPlaceItem,
  TimelineMapTrajectoryOverlay,
} from '@/types/timeline'
import { useApiUrl } from '@/composables/useApiUrl'
import { extractEventDisplayDate, resolveCategoryMeta } from '@/utils/historicalDate'
import { formatLatLngCN } from '@/utils/mapCoordinates'

export type MapProjectionMode = 'mercator' | 'globe'
export type MapBaseLayerMode = 'satellite' | 'relief' | 'modern'
export type PlaceLabelMode = 'ancient' | 'dual' | 'modern'
export type MapInteractionMode = 'browse' | 'pick-point' | 'draw-region' | 'edit-boundary'

export interface MapFocusTarget {
  lat: number
  lng: number
  zoom?: number
  pitch?: number
  offsetRight?: number
  seq?: number
}

const props = withDefaults(
  defineProps<{
    projectionMode?: MapProjectionMode
    baseLayer?: MapBaseLayerMode
    enableTerrain?: boolean
    showReferenceLabels?: boolean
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
    focusTarget?: MapFocusTarget | null
    center?: [number, number]
    zoom?: number
  }>(),
  {
    projectionMode: 'globe',
    baseLayer: 'satellite',
    enableTerrain: true,
    showReferenceLabels: true,
    placeLabelMode: 'dual',
    interactionMode: 'browse',
    showRelief: false,
    showTerritories: false,
    showWaterways: false,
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
    focusTarget: null,
    center: () => [109.5, 34.2],
    zoom: 2.75,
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
const loadingPhase = ref<'engine' | 'tiles' | 'ready'>('engine')
let loadingFallbackTimer: ReturnType<typeof setTimeout> | null = null
const effectiveProjection = ref<MapProjectionMode>(props.projectionMode)
const fallbackBanner = ref('')
const canRestoreGlobe = ref(false)
const mobileEditBlocked = ref(false)
const cursorCoord = ref<{ lat: number; lng: number }>({
  lat: props.center[1],
  lng: props.center[0],
})
const isTilted = ref(false)
const hoverInfo = ref<{ x: number; y: number; title: string; sub?: string } | null>(null)

let maplibreModule: typeof import('maplibre-gl') | null = null
let mapInstance: MapLibreMap | null = null
let pickedMarker: MapLibreMarker | null = null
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

const baseLayerLabel = computed(() => {
  switch (props.baseLayer) {
    case 'satellite':
      return '卫星遥感地球'
    case 'relief':
      return '自然山川地形'
    case 'modern':
      return '现代政区街道'
    default:
      return '卫星遥感地球'
  }
})

const liveCoordinateLabel = computed(() => {
  const target = props.pickedCoordinate || cursorCoord.value
  return formatLatLngCN(target.lat, target.lng, 4)
})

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

function resolveEffectiveBaseLayer(): MapBaseLayerMode {
  if (props.showRelief && props.baseLayer !== 'relief') {
    return 'relief'
  }
  return props.baseLayer
}

function buildBaseStyle(): StyleSpecification {
  const apiBase = useApiUrl()
  const activeBase = resolveEffectiveBaseLayer()
  const isSatellite = activeBase === 'satellite'
  return {
    version: 8,
    projection: { type: effectiveProjection.value },
    sky: {
      'sky-color': '#090f1d',
      'sky-horizon-blend': 0.35,
      'horizon-color': '#1e3a5f',
      'horizon-fog-blend': 0.45,
      'fog-color': '#090f1d',
      'fog-ground-blend': 0.12,
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.88, 5.5, 0.45, 9, 0],
    },
    sources: {
      satellite: {
        type: 'raster',
        tiles: [`${apiBase}/timeline/tiles/satellite/{z}/{x}/{y}.jpg`],
        tileSize: 256,
        maxzoom: 18,
      },
      satelliteLabels: {
        type: 'raster',
        tiles: [`${apiBase}/timeline/tiles/satellite-labels/{z}/{x}/{y}.png`],
        tileSize: 256,
        maxzoom: 18,
      },
      relief: {
        type: 'raster',
        tiles: [`${apiBase}/timeline/tiles/relief/{z}/{x}/{y}.jpg`],
        tileSize: 256,
        maxzoom: 16,
      },
      modern: {
        type: 'raster',
        tiles: [`${apiBase}/timeline/tiles/modern/{z}/{x}/{y}.png`],
        tileSize: 256,
        maxzoom: 18,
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
        id: 'globe-bg',
        type: 'background',
        paint: {
          'background-color':
            effectiveProjection.value === 'globe' && isSatellite ? '#070b14' : '#ebe6dc',
        },
      },
      {
        id: 'satellite-raster',
        type: 'raster',
        source: 'satellite',
        layout: { visibility: activeBase === 'satellite' ? 'visible' : 'none' },
        paint: { 'raster-opacity': 1, 'raster-fade-duration': 120 },
      },
      {
        id: 'relief-raster',
        type: 'raster',
        source: 'relief',
        layout: { visibility: activeBase === 'relief' ? 'visible' : 'none' },
        paint: { 'raster-opacity': 1, 'raster-fade-duration': 120 },
      },
      {
        id: 'modern-raster',
        type: 'raster',
        source: 'modern',
        layout: { visibility: activeBase === 'modern' ? 'visible' : 'none' },
        paint: { 'raster-opacity': 1, 'raster-fade-duration': 120 },
      },
      {
        id: 'satellite-labels-raster',
        type: 'raster',
        source: 'satelliteLabels',
        // Defer reference labels until first satellite frame lands so initial tile requests stay lean.
        layout: {
          visibility: 'none',
        },
        paint: { 'raster-opacity': 0.88 },
      },
      {
        id: 'territories-fill',
        type: 'fill',
        source: 'territories',
        paint: {
          'fill-color': ['coalesce', ['get', 'color'], '#7a3e65'],
          'fill-opacity': ['case', ['boolean', ['get', 'selected'], false], 0.34, 0.18],
        },
      },
      {
        id: 'territories-outline',
        type: 'line',
        source: 'territories',
        paint: {
          'line-color': ['coalesce', ['get', 'color'], '#f59e0b'],
          'line-width': ['case', ['boolean', ['get', 'selected'], false], 2.6, 1.5],
          'line-dasharray': [3, 2],
        },
      },
      {
        id: 'waterways-line',
        type: 'line',
        source: 'waterways',
        paint: {
          'line-color': '#38bdf8',
          'line-width': 2.2,
          'line-opacity': 0.85,
        },
      },
      {
        id: 'heatmap-layer',
        type: 'heatmap',
        source: 'heatmap',
        layout: { visibility: props.showHeatmap ? 'visible' : 'none' },
        paint: {
          'heatmap-weight': ['coalesce', ['get', 'weight'], 1],
          'heatmap-intensity': 1.25,
          'heatmap-radius': 30,
          'heatmap-opacity': 0.78,
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0,
            'rgba(251,191,36,0)',
            0.35,
            'rgba(251,191,36,0.55)',
            0.7,
            'rgba(239,68,68,0.8)',
            1,
            'rgba(185,28,28,0.95)',
          ],
        },
      },
      {
        id: 'trajectories-casing',
        type: 'line',
        source: 'trajectories',
        filter: ['==', '$type', 'LineString'],
        paint: {
          'line-color': '#ffffff',
          'line-width': 4.4,
          'line-opacity': 0.75,
        },
      },
      {
        id: 'trajectories-line',
        type: 'line',
        source: 'trajectories',
        filter: ['==', '$type', 'LineString'],
        paint: {
          'line-color': ['coalesce', ['get', 'color'], '#f59e0b'],
          'line-width': 2.6,
          'line-opacity': 0.96,
        },
      },
      {
        id: 'trajectories-stops',
        type: 'circle',
        source: 'trajectories',
        filter: ['==', '$type', 'Point'],
        paint: {
          'circle-radius': 5.5,
          'circle-color': ['coalesce', ['get', 'color'], '#f59e0b'],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
          'circle-pitch-alignment': 'viewport',
        },
      },
      {
        id: 'places-dot',
        type: 'circle',
        source: 'places',
        paint: {
          'circle-radius': ['case', ['==', ['get', 'place_type'], 'capital'], 6, 4.5],
          'circle-color': ['case', ['==', ['get', 'place_type'], 'capital'], '#f59e0b', '#38bdf8'],
          'circle-stroke-width': 1.8,
          'circle-stroke-color': '#ffffff',
          'circle-pitch-alignment': 'viewport',
        },
      },
      {
        id: 'events-halo',
        type: 'circle',
        source: 'events',
        paint: {
          'circle-radius': ['case', ['boolean', ['get', 'selected'], false], 15, 11],
          'circle-color': ['coalesce', ['get', 'color'], '#ef4444'],
          'circle-opacity': 0.34,
          'circle-pitch-alignment': 'viewport',
        },
      },
      {
        id: 'events-dot',
        type: 'circle',
        source: 'events',
        paint: {
          'circle-radius': ['case', ['boolean', ['get', 'selected'], false], 8.5, 6.5],
          'circle-color': ['coalesce', ['get', 'color'], '#ef4444'],
          'circle-stroke-width': 2.2,
          'circle-stroke-color': '#ffffff',
          'circle-pitch-alignment': 'viewport',
        },
      },
      {
        id: 'diff-before-line',
        type: 'line',
        source: 'diffBefore',
        paint: {
          'line-color': '#ef4444',
          'line-width': 2.5,
          'line-dasharray': [4, 3],
        },
      },
      {
        id: 'diff-after-line',
        type: 'line',
        source: 'diffAfter',
        paint: {
          'line-color': '#22c55e',
          'line-width': 2.5,
        },
      },
      {
        id: 'picker-halo',
        type: 'circle',
        source: 'picker',
        paint: {
          'circle-radius': 16,
          'circle-color': '#f59e0b',
          'circle-opacity': 0.28,
        },
      },
      {
        id: 'picker-dot',
        type: 'circle',
        source: 'picker',
        paint: {
          'circle-radius': 6.5,
          'circle-color': '#f59e0b',
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#ffffff',
        },
      },
    ],
  } as StyleSpecification
}

function setGeoJSONSource(id: string, data: Record<string, unknown>) {
  if (!mapInstance || !mapReady.value) return
  const src = mapInstance.getSource(id) as { setData?: (d: unknown) => void } | undefined
  if (src && typeof src.setData === 'function') {
    src.setData(data)
  }
}

function syncDraggablePin() {
  if (!mapInstance || !mapReady.value || !maplibreModule) return
  if (!props.pickedCoordinate) {
    if (pickedMarker) {
      pickedMarker.remove()
      pickedMarker = null
    }
    return
  }

  const { lat, lng } = props.pickedCoordinate
  if (!pickedMarker) {
    const el = document.createElement('div')
    el.className = 'tl-map-pin-marker'
    el.title = '拖动微调地球定标位置'
    el.innerHTML = `<span class="tl-map-pin-marker__head"></span><span class="tl-map-pin-marker__stem"></span>`
    pickedMarker = new maplibreModule.Marker({
      element: el,
      draggable: true,
      anchor: 'bottom',
    })
      .setLngLat([lng, lat])
      .addTo(mapInstance)

    pickedMarker.on('dragend', () => {
      if (!pickedMarker) return
      const pos = pickedMarker.getLngLat()
      emit('pick-coordinate', {
        lat: Number(pos.lat.toFixed(6)),
        lng: Number(pos.lng.toFixed(6)),
      })
    })
  } else {
    pickedMarker.setLngLat([lng, lat])
  }
}

function syncSources() {
  if (!mapInstance || !mapReady.value) return

  const activeBase = resolveEffectiveBaseLayer()
  const setVis = (layerId: string, visible: boolean) => {
    if (mapInstance?.getLayer(layerId)) {
      mapInstance.setLayoutProperty(layerId, 'visibility', visible ? 'visible' : 'none')
    }
  }

  if (mapInstance.getLayer('globe-bg')) {
    mapInstance.setPaintProperty(
      'globe-bg',
      'background-color',
      effectiveProjection.value === 'globe' && activeBase === 'satellite' ? '#070b14' : '#ebe6dc',
    )
  }

  setVis('satellite-raster', activeBase === 'satellite')
  setVis('relief-raster', activeBase === 'relief')
  setVis('modern-raster', activeBase === 'modern')
  setVis('satellite-labels-raster', activeBase === 'satellite' && props.showReferenceLabels)
  setVis('territories-fill', props.showTerritories)
  setVis('territories-outline', props.showTerritories)
  setVis('waterways-line', props.showWaterways)
  setVis('places-dot', props.showPlaces)
  setVis('events-halo', props.showEvents)
  setVis('events-dot', props.showEvents)
  setVis('heatmap-layer', props.showHeatmap)

  syncDynamicTerrain()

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
        admin: p.modern_admin_path || '',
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
          sub: `${extractEventDisplayDate(e)}${e.location ? ` · ${e.location}` : ''}`,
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
    validStops.forEach((s, idx) => {
      trajFeatures.push({
        type: 'Feature',
        properties: {
          color: traj.color_hex,
          label: `${traj.name} · 第${idx + 1}站：${s.place_name}`,
          sub: s.date_display || '',
        },
        geometry: { type: 'Point', coordinates: [s.longitude, s.latitude] },
      })
    })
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

  syncDraggablePin()
}

function syncDynamicTerrain() {
  if (!mapInstance || !mapReady.value || typeof mapInstance.setTerrain !== 'function') return
  try {
    const shouldEnableDem =
      props.enableTerrain && (mapInstance.getZoom() >= 6.0 || mapInstance.getPitch() > 15)
    const current = mapInstance.getTerrain?.()
    if (shouldEnableDem && !current) {
      if (!mapInstance.getSource('terrainDem')) {
        const apiBase = useApiUrl()
        mapInstance.addSource('terrainDem', {
          type: 'raster-dem',
          tiles: [`${apiBase}/timeline/tiles/terrain-dem/{z}/{x}/{y}.png`],
          tileSize: 256,
          maxzoom: 14,
          encoding: 'terrarium',
        })
      }
      mapInstance.setTerrain({ source: 'terrainDem', exaggeration: 1.45 })
    } else if (!shouldEnableDem && current) {
      mapInstance.setTerrain(null)
    }
  } catch {
    // ignore if DEM tiles still initializing
  }
}

function resetGlobeOverview() {
  if (!mapInstance || !mapReady.value) return
  if (typeof mapInstance.setTerrain === 'function') {
    try {
      mapInstance.setTerrain(null)
    } catch {
      // ignore
    }
  }
  mapInstance.flyTo({
    center: [109.5, 34.2],
    zoom: 2.75,
    pitch: 0,
    bearing: 0,
    duration: 1100,
    essential: true,
  })
  isTilted.value = false
}

function flyToCoordinate(
  lat: number,
  lng: number,
  opts?: { zoom?: number; pitch?: number; offsetRight?: number; duration?: number },
) {
  cursorCoord.value = { lat, lng }
  if (!mapInstance || !mapReady.value) return
  const targetZoom = opts?.zoom ?? Math.max(mapInstance.getZoom(), 8.8)
  const targetPitch = opts?.pitch ?? (props.enableTerrain ? 42 : 0)
  const padRight =
    opts?.offsetRight && typeof window !== 'undefined' && window.innerWidth >= 1024
      ? Math.min(opts.offsetRight, Math.floor((rootEl.value?.clientWidth || 960) * 0.48))
      : 0
  mapInstance.flyTo({
    center: [lng, lat],
    zoom: targetZoom,
    pitch: targetPitch,
    padding: { top: 0, bottom: 0, left: 0, right: padRight },
    duration: opts?.duration ?? 1250,
    essential: true,
  })
  isTilted.value = targetPitch > 12
}

function toggleCameraTilt() {
  if (!mapInstance || !mapReady.value) return
  const nextPitch = isTilted.value ? 0 : 48
  const nextZoom = !isTilted.value && mapInstance.getZoom() < 6.4 ? 6.8 : mapInstance.getZoom()
  mapInstance.easeTo({ pitch: nextPitch, zoom: nextZoom, duration: 650 })
  isTilted.value = nextPitch > 12
}

defineExpose({
  flyToCoordinate,
  resetGlobeOverview,
})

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
    syncSources()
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
      syncSources()
    }
  },
)

watch(
  () => props.focusTarget,
  (target) => {
    if (!target) return
    flyToCoordinate(target.lat, target.lng, {
      zoom: target.zoom,
      pitch: target.pitch,
      offsetRight: target.offsetRight,
    })
  },
  { deep: true },
)

watch(
  () => [
    props.baseLayer,
    props.enableTerrain,
    props.showReferenceLabels,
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
    const [maplibre] = await Promise.all([
      import('maplibre-gl'),
      import('maplibre-gl/dist/maplibre-gl.css'),
    ])
    maplibreModule = maplibre
    if (
      typeof maplibreWorkerUrl === 'string' &&
      maplibreWorkerUrl.length > 0 &&
      typeof maplibre.setWorkerUrl === 'function'
    ) {
      maplibre.setWorkerUrl(maplibreWorkerUrl)
    }
    if (typeof (maplibre as { setMaxParallelImageRequests?: (n: number) => void }).setMaxParallelImageRequests === 'function') {
      ;(maplibre as { setMaxParallelImageRequests?: (n: number) => void }).setMaxParallelImageRequests?.(16)
    }
    const map = new maplibre.Map({
      container: containerEl.value,
      style: buildBaseStyle(),
      center: props.center,
      zoom: props.zoom,
      maxPitch: 78,
      attributionControl: false,
    })
    map.addControl(new maplibre.NavigationControl({ showCompass: true, visualizePitch: true }), 'bottom-right')
    mapInstance = map

    const markTilesReady = () => {
      loadingPhase.value = 'ready'
      if (loadingFallbackTimer) {
        clearTimeout(loadingFallbackTimer)
        loadingFallbackTimer = null
      }
      if (
        mapInstance &&
        resolveEffectiveBaseLayer() === 'satellite' &&
        props.showReferenceLabels &&
        mapInstance.getLayer('satellite-labels-raster')
      ) {
        mapInstance.setLayoutProperty('satellite-labels-raster', 'visibility', 'visible')
      }
    }

    const onStyleReady = () => {
      if (mapReady.value) return
      mapReady.value = true
      if (loadingPhase.value === 'engine') {
        loadingPhase.value = 'tiles'
      }
      if (!loadingFallbackTimer) {
        loadingFallbackTimer = setTimeout(markTilesReady, 3000)
      }
      syncSources()
      void syncInteractionMode()
      if (props.focusTarget) {
        flyToCoordinate(props.focusTarget.lat, props.focusTarget.lng, {
          zoom: props.focusTarget.zoom,
          pitch: props.focusTarget.pitch,
          offsetRight: props.focusTarget.offsetRight,
        })
      }
    }
    map.on('style.load', onStyleReady)
    map.on('load', () => {
      onStyleReady()
      markTilesReady()
    })
    map.on('sourcedata', (ev) => {
      if (loadingPhase.value === 'ready') return
      const activeBase = resolveEffectiveBaseLayer()
      if (ev.sourceId === activeBase && ev.isSourceLoaded) {
        markTilesReady()
      }
    })
    map.once('idle', markTilesReady)

    map.on('pitch', () => {
      isTilted.value = map.getPitch() > 12
    })
    map.on('zoomend', () => syncDynamicTerrain())
    map.on('pitchend', () => syncDynamicTerrain())

    map.on('mousemove', (e) => {
      if (e.lngLat) {
        cursorCoord.value = {
          lat: Number(e.lngLat.lat.toFixed(5)),
          lng: Number(e.lngLat.lng.toFixed(5)),
        }
      }
      if (props.interactionMode !== 'browse') {
        hoverInfo.value = null
        return
      }
      const queryLayers = ['events-dot', 'places-dot', 'trajectories-stops'].filter((id) =>
        Boolean(map.getLayer(id)),
      )
      if (!queryLayers.length) return
      const hits = map.queryRenderedFeatures(e.point, { layers: queryLayers })
      if (hits.length) {
        map.getCanvas().style.cursor = 'pointer'
        const top = hits[0]
        const title = String(top.properties?.title || top.properties?.label || '')
        const sub = String(top.properties?.sub || top.properties?.admin || '')
        if (title) {
          hoverInfo.value = {
            x: Math.min(e.point.x + 14, (rootEl.value?.clientWidth || 600) - 220),
            y: Math.max(e.point.y - 12, 12),
            title,
            sub: sub || undefined,
          }
          return
        }
      } else {
        map.getCanvas().style.cursor = ''
      }
      hoverInfo.value = null
    })

    map.on('mouseout', () => {
      hoverInfo.value = null
    })

    map.on('click', (e) => {
      const clickedCoord = {
        lat: Number(e.lngLat.lat.toFixed(6)),
        lng: Number(e.lngLat.lng.toFixed(6)),
      }
      if (props.interactionMode === 'pick-point') {
        emit('pick-coordinate', clickedCoord)
        return
      }
      if (props.interactionMode !== 'browse') return

      if (map.getLayer('events-dot')) {
        const evHits = map.queryRenderedFeatures(e.point, { layers: ['events-dot'] })
        if (evHits.length) {
          const id = String(evHits[0].properties?.id || '')
          const matched = eventById.value.get(id)
          if (matched) {
            emit('select-event', matched)
            return
          }
        }
      }

      if (map.getLayer('places-dot')) {
        const placeHits = map.queryRenderedFeatures(e.point, { layers: ['places-dot'] })
        if (placeHits.length) {
          const id = String(placeHits[0].properties?.id || '')
          const matched = placeById.value.get(id)
          if (matched) {
            emit('select-place', matched)
            return
          }
        }
      }

      if (props.showTerritories && map.getLayer('territories-fill')) {
        const terrHits = map.queryRenderedFeatures(e.point, { layers: ['territories-fill'] })
        if (terrHits.length) {
          const id = String(terrHits[0].properties?.id || '')
          const matched = territoryById.value.get(id)
          if (matched) {
            emit('select-territory', matched)
            return
          }
        }
      }

      emit('map-click', clickedCoord)
    })
  } catch {
    noWebGL.value = true
  }
})

onBeforeUnmount(() => {
  stopDrawing()
  if (loadingFallbackTimer) {
    clearTimeout(loadingFallbackTimer)
    loadingFallbackTimer = null
  }
  if (pickedMarker) {
    pickedMarker.remove()
    pickedMarker = null
  }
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
  background: #ebe6dc;
  overflow: hidden;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
}

.tl-map-canvas-shell.is-space-globe {
  background: radial-gradient(circle at 50% 50%, #111c33 0%, #070b14 75%);
}

.tl-map-canvas-shell.is-pick-mode :deep(.maplibregl-canvas) {
  cursor: crosshair !important;
}

.tl-map-canvas__viewport {
  width: 100%;
  height: 100%;
}

.tl-map-canvas__loading {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 6;
  pointer-events: none;
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.45rem 0.9rem;
  background: rgba(9, 15, 29, 0.86);
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: var(--a-radius-control);
  color: #f8fafc;
  font-size: 0.8rem;
  font-weight: 500;
}

.tl-map-canvas__loading-dot {
  width: 0.45rem;
  height: 0.45rem;
  border-radius: 50%;
  background: #60a5fa;
  animation: tl-map-pulse 1.1s ease-in-out infinite;
}

@keyframes tl-map-pulse {
  0%, 100% { opacity: 0.35; }
  50% { opacity: 1; }
}

.tl-map-canvas__tooltip {
  position: absolute;
  z-index: 7;
  pointer-events: none;
  max-width: 16rem;
  padding: 0.4rem 0.65rem;
  background: #ffffff;
  border: 1px solid var(--a-color-fg);
  border-radius: var(--a-radius-control);
}

.tl-map-canvas__tooltip-title {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--a-color-fg);
}

.tl-map-canvas__tooltip-sub {
  margin-top: 0.15rem;
  font-size: 0.72rem;
  color: var(--a-color-muted);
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

.tl-map-canvas__status-bar {
  position: absolute;
  left: 0.75rem;
  bottom: 0.75rem;
  z-index: 5;
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  padding: 0.32rem 0.65rem;
  background: #ffffff;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  font-size: 0.74rem;
  color: var(--a-color-fg);
}

:deep(.maplibregl-ctrl-bottom-right) {
  bottom: 3.35rem;
  right: 0.5rem;
}

@media (max-width: 768px) {
  .tl-map-canvas__status-bar {
    left: 0.5rem;
    bottom: 0.5rem;
    padding: 0.24rem 0.45rem;
    gap: 0.3rem;
    max-width: calc(100% - 4.25rem);
  }

  .tl-map-canvas__coords {
    display: none;
  }

  :deep(.maplibregl-ctrl-bottom-right) {
    bottom: 0.5rem;
    right: 0.35rem;
  }
}

.tl-map-canvas__coords {
  font-variant-numeric: tabular-nums;
  color: var(--a-color-muted);
}

.tl-map-canvas__tilt-btn {
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: #ffffff;
  color: var(--a-color-fg);
  padding: 0.16rem 0.5rem;
  font-size: 0.72rem;
  cursor: pointer;
}

.tl-map-canvas__tilt-btn.is-active {
  background: var(--a-color-fg);
  color: var(--a-color-bg);
  border-color: var(--a-color-fg);
}

:deep(.tl-map-pin-marker) {
  display: flex;
  flex-direction: column;
  align-items: center;
  cursor: grab;
}

:deep(.tl-map-pin-marker:active) {
  cursor: grabbing;
}

:deep(.tl-map-pin-marker__head) {
  width: 1.15rem;
  height: 1.15rem;
  border-radius: 50%;
  background: #f59e0b;
  border: 2.5px solid #ffffff;
  box-sizing: border-box;
}

:deep(.tl-map-pin-marker__stem) {
  width: 2.5px;
  height: 0.75rem;
  background: #ffffff;
  margin-top: -1px;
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

.tl-map-canvas__fallback-picked {
  padding: 0.45rem 0.65rem;
  background: #ffffff;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  font-size: 0.78rem;
  font-weight: 500;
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

@media (max-width: 640px) {
  .tl-map-canvas-shell {
    min-height: 20rem;
  }

  .tl-map-canvas__status-bar {
    left: 0.5rem;
    bottom: 0.5rem;
    max-width: calc(100% - 1rem);
    padding: 0.24rem 0.45rem;
    gap: 0.35rem;
    font-size: 0.7rem;
  }
}
</style>
