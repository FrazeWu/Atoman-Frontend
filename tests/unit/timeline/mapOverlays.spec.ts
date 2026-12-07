import { describe, expect, it } from 'vitest'
import {
  buildGraticuleGeoJSON,
  buildHistoricalRoutesGeoJSON,
  buildVectorLabelExpression,
  parseCustomGeoOverlay,
} from '@/utils/mapOverlays'

describe('mapOverlays utilities', () => {
  it('builds OpenFreeMap vector label expressions for zh, en, and local modes', () => {
    const zh = buildVectorLabelExpression('zh')
    const en = buildVectorLabelExpression('en')
    const local = buildVectorLabelExpression('local')

    expect(zh[0]).toBe('coalesce')
    expect(JSON.stringify(zh)).toContain('name:zh-Hans')
    expect(JSON.stringify(zh)).toContain('name:zh')

    expect(en[0]).toBe('coalesce')
    expect(JSON.stringify(en)).toContain('name:en')
    expect(JSON.stringify(en)).not.toContain('name:zh')

    expect(local[0]).toBe('coalesce')
    expect(local[1]).toEqual(['get', 'name'])
  })

  it('generates graticule lines with equator and degree label anchors', () => {
    const fc = buildGraticuleGeoJSON(15)
    expect(fc.type).toBe('FeatureCollection')
    const meridians = fc.features.filter((f) => f.properties.kind === 'meridian')
    const parallels = fc.features.filter((f) => f.properties.kind === 'parallel')
    const labels = fc.features.filter((f) => f.properties.kind === 'label')

    expect(meridians.length).toBe(24)
    expect(parallels.length).toBe(11)
    expect(labels.length).toBeGreaterThan(20)
    expect(parallels.some((f) => f.properties.major === true && f.properties.label === '赤道 0°')).toBe(true)
  })

  it('provides curated historical routes including Silk Roads and Grand Canal', () => {
    const fc = buildHistoricalRoutesGeoJSON()
    expect(fc.features.length).toBeGreaterThanOrEqual(5)
    expect(fc.features.some((f) => String(f.properties.name).includes('陆上丝绸之路'))).toBe(true)
    expect(fc.features.some((f) => String(f.properties.name).includes('海上丝绸之路'))).toBe(true)
    expect(fc.features.some((f) => String(f.properties.name).includes('大运河'))).toBe(true)
  })

  it('parses GeoJSON FeatureCollection and computes bounds/center', () => {
    const raw = JSON.stringify({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { name: '长安—洛阳驿道' },
          geometry: {
            type: 'LineString',
            coordinates: [
              [108.94, 34.27],
              [112.45, 34.62],
            ],
          },
        },
      ],
    })
    const overlay = parseCustomGeoOverlay(raw, { filename: 'tang-road.geojson' })
    expect(overlay.name).toBe('tang-road')
    expect(overlay.featureCount).toBe(1)
    expect(overlay.bounds).toEqual([108.94, 34.27, 112.45, 34.62])
    expect(overlay.center).toEqual({ lat: 34.445, lng: 110.695 })
  })

  it('parses KML Placemarks into a normalized GeoJSON overlay', () => {
    const kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>汉代西域考察点</name>
    <Placemark>
      <name>敦煌玉门关</name>
      <Point><coordinates>93.863,40.353,0</coordinates></Point>
    </Placemark>
    <Placemark>
      <name>河西段路线</name>
      <LineString><coordinates>103.83,36.06,0 100.45,38.93,0 94.66,40.14,0</coordinates></LineString>
    </Placemark>
  </Document>
</kml>`
    const overlay = parseCustomGeoOverlay(kml, { filename: 'xiyu.kml' })
    expect(overlay.name).toBe('xiyu')
    expect(overlay.featureCount).toBe(2)
    expect(overlay.geojson.features[0].geometry.type).toBe('Point')
    expect(overlay.geojson.features[1].geometry.type).toBe('LineString')
    expect(overlay.bounds).toEqual([93.863, 36.06, 103.83, 40.353])
  })

  it('throws clear Chinese errors on malformed input', () => {
    expect(() => parseCustomGeoOverlay('')).toThrow('请先选择文件或粘贴')
    expect(() => parseCustomGeoOverlay('{not-json}')).toThrow('JSON 格式解析失败')
    expect(() => parseCustomGeoOverlay('{"type":"FeatureCollection","features":[]}')).toThrow('未包含有效的地理要素')
  })
})
