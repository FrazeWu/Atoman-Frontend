export type MapLanguageMode = 'zh' | 'en' | 'local'

export interface MapLayerOpacities {
  referenceLabels: number
  territories: number
  waterways: number
  historicalRoutes: number
  graticule: number
}

export const DEFAULT_MAP_LAYER_OPACITIES: MapLayerOpacities = {
  referenceLabels: 0.92,
  territories: 0.24,
  waterways: 0.85,
  historicalRoutes: 0.9,
  graticule: 0.35,
}

export interface GeoJSONFeatureCollection {
  type: 'FeatureCollection'
  features: Array<{
    type: 'Feature'
    id?: string | number
    properties: Record<string, unknown>
    geometry: {
      type: string
      coordinates?: unknown
      geometries?: unknown[]
    }
  }>
}

export interface CustomOverlayLayer {
  id: string
  name: string
  color: string
  visible: boolean
  opacity: number
  featureCount: number
  geojson: GeoJSONFeatureCollection
  bounds: [number, number, number, number] | null
  center: { lat: number; lng: number } | null
}

export const CUSTOM_OVERLAY_COLORS = [
  '#f59e0b',
  '#38bdf8',
  '#10b981',
  '#f43f5e',
  '#a855f7',
  '#fb923c',
] as const

/**
 * Build a MapLibre text-field expression for OpenFreeMap / OpenMapTiles vector layers.
 */
export function buildVectorLabelExpression(lang: MapLanguageMode): unknown[] {
  if (lang === 'en') {
    return ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']]
  }
  if (lang === 'local') {
    return ['coalesce', ['get', 'name'], ['get', 'name:latin'], ['get', 'name:en']]
  }
  return [
    'coalesce',
    ['get', 'name:zh-Hans'],
    ['get', 'name:zh'],
    ['get', 'name:zh-Hant'],
    ['get', 'name'],
    ['get', 'name:en'],
  ]
}

/**
 * Generate a spherical graticule GeoJSON FeatureCollection with meridian & parallel lines
 * plus readable degree labels at major intersections.
 */
export function buildGraticuleGeoJSON(stepDeg = 15): GeoJSONFeatureCollection {
  const step = Math.max(5, Math.min(45, Math.round(stepDeg)))
  const features: GeoJSONFeatureCollection['features'] = []

  // Meridians (longitude lines)
  for (let lng = -180; lng < 180; lng += step) {
    const coords: Array<[number, number]> = []
    for (let lat = -80; lat <= 80; lat += 4) {
      coords.push([lng, lat])
    }
    const label = lng === 0 ? '0°' : lng > 0 ? `${lng}°E` : `${Math.abs(lng)}°W`
    features.push({
      type: 'Feature',
      properties: {
        kind: 'meridian',
        major: lng === 0 || lng === 180 || lng === -180,
        label,
      },
      geometry: { type: 'LineString', coordinates: coords },
    })
  }

  // Parallels (latitude lines)
  for (let lat = -75; lat <= 75; lat += step) {
    const coords: Array<[number, number]> = []
    for (let lng = -180; lng <= 180; lng += 5) {
      coords.push([lng, lat])
    }
    const label = lat === 0 ? '赤道 0°' : lat > 0 ? `${lat}°N` : `${Math.abs(lat)}°S`
    features.push({
      type: 'Feature',
      properties: {
        kind: 'parallel',
        major: lat === 0,
        label,
      },
      geometry: { type: 'LineString', coordinates: coords },
    })
  }

  // Degree anchor labels every 30° longitude along major parallels
  for (let lat = -60; lat <= 60; lat += 30) {
    for (let lng = -150; lng <= 180; lng += 30) {
      const latTxt = lat === 0 ? '0°' : lat > 0 ? `${lat}°N` : `${Math.abs(lat)}°S`
      const lngTxt = lng === 0 ? '0°' : lng > 0 ? `${lng}°E` : `${Math.abs(lng)}°W`
      features.push({
        type: 'Feature',
        properties: {
          kind: 'label',
          label: `${latTxt} ${lngTxt}`,
        },
        geometry: { type: 'Point', coordinates: [lng, lat] },
      })
    }
  }

  return { type: 'FeatureCollection', features }
}

/**
 * Curated classical Eurasian & Chinese historical corridors (Silk Roads, Grand Canal, Ancient Shu/Tea-Horse roads).
 */
export function buildHistoricalRoutesGeoJSON(): GeoJSONFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {
          id: 'route-silk-land-north',
          name: '陆上丝绸之路（长安—西域—地中海）',
          era: '汉—唐宋',
          route_type: 'land',
          color: '#f59e0b',
          sub: '长安 → 河西走廊 → 敦煌 → 吐鲁番 → 撒马尔罕 → 巴格达 → 君士坦丁堡',
        },
        geometry: {
          type: 'LineString',
          coordinates: [
            [108.94, 34.27],
            [103.83, 36.06],
            [100.45, 38.93],
            [94.66, 40.14],
            [89.19, 42.95],
            [75.99, 39.47],
            [66.96, 39.65],
            [59.6, 36.3],
            [44.37, 33.31],
            [36.16, 36.2],
            [28.98, 41.01],
          ],
        },
      },
      {
        type: 'Feature',
        properties: {
          id: 'route-silk-land-south',
          name: '丝绸之路南道（敦煌—于阗—喀什）',
          era: '汉—唐',
          route_type: 'land',
          color: '#fbbf24',
          sub: '敦煌 → 阳关 → 若羌 → 于阗（和田） → 喀什',
        },
        geometry: {
          type: 'LineString',
          coordinates: [
            [94.66, 40.14],
            [94.07, 39.92],
            [88.17, 39.02],
            [79.92, 37.11],
            [75.99, 39.47],
          ],
        },
      },
      {
        type: 'Feature',
        properties: {
          id: 'route-silk-maritime',
          name: '海上丝绸之路（泉州/广州—印度洋—红海）',
          era: '唐宋—明',
          route_type: 'maritime',
          color: '#38bdf8',
          sub: '泉州 → 广州 → 占城 → 马六甲 → 锡兰 → 霍尔木兹 / 红海',
        },
        geometry: {
          type: 'LineString',
          coordinates: [
            [118.68, 24.87],
            [113.26, 23.13],
            [109.2, 13.78],
            [103.82, 1.35],
            [100.3, 5.42],
            [79.86, 6.93],
            [72.88, 19.08],
            [56.45, 26.58],
            [45.04, 12.78],
            [32.55, 29.97],
          ],
        },
      },
      {
        type: 'Feature',
        properties: {
          id: 'route-grand-canal',
          name: '中国大运河古道（洛阳/北京—扬州—杭州）',
          era: '春秋邗沟—隋唐—元明清',
          route_type: 'canal',
          color: '#10b981',
          sub: '杭州 → 苏州 → 扬州（邗沟） → 淮安 → 商丘 → 洛阳 / 聊城 → 天津 → 北京',
        },
        geometry: {
          type: 'LineString',
          coordinates: [
            [120.16, 30.27],
            [120.58, 31.3],
            [119.41, 32.39],
            [119.02, 33.61],
            [116.59, 35.41],
            [115.98, 36.46],
            [117.2, 39.08],
            [116.41, 39.9],
          ],
        },
      },
      {
        type: 'Feature',
        properties: {
          id: 'route-grand-canal-tongji',
          name: '隋唐通济渠支线（洛阳—开封—淮安）',
          era: '隋唐',
          route_type: 'canal',
          color: '#34d399',
          sub: '洛阳 → 郑州 → 开封 → 商丘 → 宿州 → 淮安',
        },
        geometry: {
          type: 'LineString',
          coordinates: [
            [112.45, 34.62],
            [114.31, 34.8],
            [115.65, 34.41],
            [116.96, 33.64],
            [119.02, 33.61],
          ],
        },
      },
      {
        type: 'Feature',
        properties: {
          id: 'route-shu-tea-horse',
          name: '蜀道与茶马古道（长安—成都—拉萨）',
          era: '先秦—唐宋',
          route_type: 'land',
          color: '#a855f7',
          sub: '长安 → 汉中 → 剑阁 → 成都 → 雅安 → 康定 → 昌都 → 拉萨',
        },
        geometry: {
          type: 'LineString',
          coordinates: [
            [108.94, 34.27],
            [107.02, 33.07],
            [105.53, 32.03],
            [104.07, 30.67],
            [103.0, 29.98],
            [101.96, 30.05],
            [97.17, 31.14],
            [91.11, 29.65],
          ],
        },
      },
    ],
  }
}

function collectCoords(node: unknown, out: Array<[number, number]>) {
  if (!Array.isArray(node)) return
  if (node.length >= 2 && typeof node[0] === 'number' && typeof node[1] === 'number') {
    const lng = node[0]
    const lat = node[1]
    if (Number.isFinite(lng) && Number.isFinite(lat) && Math.abs(lng) <= 180 && Math.abs(lat) <= 90) {
      out.push([lng, lat])
    }
    return
  }
  for (const item of node) {
    collectCoords(item, out)
  }
}

function collectGeometryCoords(geometry: { type: string; coordinates?: unknown; geometries?: unknown[] }, out: Array<[number, number]>) {
  if (!geometry || typeof geometry !== 'object') return
  if (geometry.type === 'GeometryCollection' && Array.isArray(geometry.geometries)) {
    for (const g of geometry.geometries) {
      if (g && typeof g === 'object') {
        collectGeometryCoords(g as { type: string; coordinates?: unknown; geometries?: unknown[] }, out)
      }
    }
    return
  }
  collectCoords(geometry.coordinates, out)
}

export function computeFeatureCollectionBounds(
  fc: GeoJSONFeatureCollection,
): { bounds: [number, number, number, number] | null; center: { lat: number; lng: number } | null } {
  const pts: Array<[number, number]> = []
  for (const feat of fc.features) {
    collectGeometryCoords(feat.geometry, pts)
  }
  if (!pts.length) return { bounds: null, center: null }
  let minLng = Infinity
  let minLat = Infinity
  let maxLng = -Infinity
  let maxLat = -Infinity
  for (const [lng, lat] of pts) {
    if (lng < minLng) minLng = lng
    if (lng > maxLng) maxLng = lng
    if (lat < minLat) minLat = lat
    if (lat > maxLat) maxLat = lat
  }
  return {
    bounds: [minLng, minLat, maxLng, maxLat],
    center: {
      lat: Number(((minLat + maxLat) / 2).toFixed(5)),
      lng: Number(((minLng + maxLng) / 2).toFixed(5)),
    },
  }
}

function parseKmlCoordinatesText(raw: string): Array<[number, number]> {
  const tokens = raw.trim().split(/\s+/).filter(Boolean)
  const coords: Array<[number, number]> = []
  for (const tok of tokens) {
    const parts = tok.split(',')
    if (parts.length < 2) continue
    const lng = Number(parts[0])
    const lat = Number(parts[1])
    if (Number.isFinite(lng) && Number.isFinite(lat) && Math.abs(lng) <= 180 && Math.abs(lat) <= 90) {
      coords.push([lng, lat])
    }
  }
  return coords
}

function parseKmlToFeatureCollection(rawXml: string): { fc: GeoJSONFeatureCollection; docName: string } {
  if (typeof DOMParser === 'undefined') {
    throw new Error('当前环境不支持解析 KML 文件')
  }
  const parser = new DOMParser()
  const doc = parser.parseFromString(rawXml, 'application/xml')
  if (doc.querySelector('parsererror')) {
    throw new Error('KML 文件格式无效，请检查 XML 语法')
  }

  const docName = doc.querySelector('Document > name, Folder > name')?.textContent?.trim() || ''
  const placemarks = Array.from(doc.getElementsByTagName('Placemark'))
  const features: GeoJSONFeatureCollection['features'] = []

  const extractGeometriesFromNode = (node: Element): Array<{ type: string; coordinates: unknown }> => {
    const geoms: Array<{ type: string; coordinates: unknown }> = []
    for (const pt of Array.from(node.getElementsByTagName('Point'))) {
      const coordText = pt.getElementsByTagName('coordinates')[0]?.textContent || ''
      const pts = parseKmlCoordinatesText(coordText)
      if (pts.length) {
        geoms.push({ type: 'Point', coordinates: pts[0] })
      }
    }
    for (const line of Array.from(node.getElementsByTagName('LineString'))) {
      const coordText = line.getElementsByTagName('coordinates')[0]?.textContent || ''
      const pts = parseKmlCoordinatesText(coordText)
      if (pts.length >= 2) {
        geoms.push({ type: 'LineString', coordinates: pts })
      }
    }
    for (const poly of Array.from(node.getElementsByTagName('Polygon'))) {
      const rings: Array<Array<[number, number]>> = []
      const outer = poly.getElementsByTagName('outerBoundaryIs')[0]
      if (outer) {
        const coordText = outer.getElementsByTagName('coordinates')[0]?.textContent || ''
        const pts = parseKmlCoordinatesText(coordText)
        if (pts.length >= 3) rings.push(pts)
      }
      for (const inner of Array.from(poly.getElementsByTagName('innerBoundaryIs'))) {
        const coordText = inner.getElementsByTagName('coordinates')[0]?.textContent || ''
        const pts = parseKmlCoordinatesText(coordText)
        if (pts.length >= 3) rings.push(pts)
      }
      if (rings.length) {
        geoms.push({ type: 'Polygon', coordinates: rings })
      }
    }
    return geoms
  }

  for (const pm of placemarks) {
    const name = pm.getElementsByTagName('name')[0]?.textContent?.trim() || ''
    const description = pm.getElementsByTagName('description')[0]?.textContent?.trim() || ''
    const geoms = extractGeometriesFromNode(pm)
    for (const geometry of geoms) {
      features.push({
        type: 'Feature',
        properties: { name, description },
        geometry,
      })
    }
  }

  if (!features.length) {
    throw new Error('KML 文件中未找到有效的坐标点、折线或多边形要素')
  }
  return { fc: { type: 'FeatureCollection', features }, docName }
}

const SUPPORTED_GEOM_TYPES = new Set([
  'Point',
  'MultiPoint',
  'LineString',
  'MultiLineString',
  'Polygon',
  'MultiPolygon',
  'GeometryCollection',
])

function normalizeGeoJSON(parsed: unknown): GeoJSONFeatureCollection {
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('GeoJSON 内容必须为有效的 JSON 对象')
  }
  const obj = parsed as Record<string, unknown>
  if (obj.type === 'FeatureCollection' && Array.isArray(obj.features)) {
    const features = obj.features
      .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'))
      .filter((f) => {
        const geom = f.geometry as Record<string, unknown> | undefined
        return Boolean(geom && typeof geom === 'object' && SUPPORTED_GEOM_TYPES.has(String(geom.type)))
      })
      .map((f) => ({
        type: 'Feature' as const,
        properties: (f.properties && typeof f.properties === 'object'
          ? { ...(f.properties as Record<string, unknown>) }
          : {}) as Record<string, unknown>,
        geometry: f.geometry as { type: string; coordinates?: unknown; geometries?: unknown[] },
      }))
    if (!features.length) {
      throw new Error('GeoJSON FeatureCollection 中未包含有效的地理要素')
    }
    return { type: 'FeatureCollection', features }
  }
  if (obj.type === 'Feature' && obj.geometry && typeof obj.geometry === 'object') {
    const geom = obj.geometry as Record<string, unknown>
    if (!SUPPORTED_GEOM_TYPES.has(String(geom.type))) {
      throw new Error(`不支持的 GeoJSON 几何类型：${String(geom.type)}`)
    }
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: (obj.properties && typeof obj.properties === 'object'
            ? { ...(obj.properties as Record<string, unknown>) }
            : {}) as Record<string, unknown>,
          geometry: obj.geometry as { type: string; coordinates?: unknown; geometries?: unknown[] },
        },
      ],
    }
  }
  if (typeof obj.type === 'string' && SUPPORTED_GEOM_TYPES.has(obj.type)) {
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: obj as { type: string; coordinates?: unknown; geometries?: unknown[] },
        },
      ],
    }
  }
  throw new Error('无法识别的 GeoJSON 结构，请提供 FeatureCollection、Feature 或 Geometry')
}

export function parseCustomGeoOverlay(
  rawText: string,
  options?: { filename?: string; name?: string; color?: string; id?: string },
): CustomOverlayLayer {
  const trimmed = rawText.trim()
  if (!trimmed) {
    throw new Error('请先选择文件或粘贴 GeoJSON / KML 内容')
  }

  let fc: GeoJSONFeatureCollection
  let inferredName = ''
  const isKml =
    options?.filename?.toLowerCase().endsWith('.kml') ||
    (trimmed.startsWith('<') && trimmed.toLowerCase().includes('<kml'))

  if (isKml) {
    const res = parseKmlToFeatureCollection(trimmed)
    fc = res.fc
    inferredName = res.docName
  } else {
    let parsed: unknown
    try {
      parsed = JSON.parse(trimmed)
    } catch {
      throw new Error('JSON 格式解析失败，请确认文件为标准 GeoJSON 或 KML')
    }
    fc = normalizeGeoJSON(parsed)
    const firstFeatName = fc.features[0]?.properties?.name || fc.features[0]?.properties?.title
    if (typeof firstFeatName === 'string' && firstFeatName.trim()) {
      inferredName = firstFeatName.trim()
    }
  }

  const baseFileName = options?.filename
    ? options.filename.replace(/\.(geo)?json$|\.kml$/i, '').trim()
    : ''
  const name = options?.name?.trim() || baseFileName || inferredName || '自定义叠加层'
  const { bounds, center } = computeFeatureCollectionBounds(fc)
  const id =
    options?.id || `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`

  return {
    id,
    name,
    color: options?.color || CUSTOM_OVERLAY_COLORS[0],
    visible: true,
    opacity: 0.85,
    featureCount: fc.features.length,
    geojson: fc,
    bounds,
    center,
  }
}
