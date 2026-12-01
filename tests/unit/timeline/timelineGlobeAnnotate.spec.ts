import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import {
  formatLatLngCN,
  formatLatLngDMS,
  parseFlexibleCoordinates,
} from '@/utils/mapCoordinates'
import TimelineGlobeAnnotatePane from '@/components/timeline/TimelineGlobeAnnotatePane.vue'
import { timelineWikiApi } from '@/api/timeline/wiki'

vi.mock('@/api/timeline/wiki', () => ({
  timelineWikiApi: {
    createEvent: vi.fn(),
    createPerson: vi.fn(),
    addPersonLocation: vi.fn(),
    createPlace: vi.fn(),
  },
}))

describe('mapCoordinates parser & formatter', () => {
  it('parses decimal lat/lng, reversed lng/lat, cardinal directions, and DMS coordinates', () => {
    expect(parseFlexibleCoordinates('34.6836, 112.4536')).toEqual({
      lat: 34.6836,
      lng: 112.4536,
      orderNote: undefined,
    })

    expect(parseFlexibleCoordinates('112.4536, 34.6836')).toEqual({
      lat: 34.6836,
      lng: 112.4536,
      orderNote: '已自动识别为 经度, 纬度',
    })

    expect(parseFlexibleCoordinates('108.954E, 34.265N')).toEqual({
      lat: 34.265,
      lng: 108.954,
      orderNote: '已按经度在前、纬度在后识别',
    })

    const dms = parseFlexibleCoordinates(`34°41'01"N 112°27'13"E`)
    expect(dms).not.toBeNull()
    expect(dms!.lat).toBeCloseTo(34.683611, 4)
    expect(dms!.lng).toBeCloseTo(112.453611, 4)

    const cn = parseFlexibleCoordinates('北纬34度15分54秒, 东经108度57分14秒')
    expect(cn).not.toBeNull()
    expect(cn!.lat).toBeCloseTo(34.265, 3)
    expect(cn!.lng).toBeCloseTo(108.953889, 3)

    expect(parseFlexibleCoordinates('洛阳市')).toBeNull()
    expect(parseFlexibleCoordinates('195, 240')).toBeNull()
  })

  it('formats Chinese and DMS coordinate readouts cleanly', () => {
    expect(formatLatLngCN(34.6836, 112.4536, 4)).toBe('北纬 34.6836° · 东经 112.4536°')
    expect(formatLatLngCN(-23.55, -46.63, 2)).toBe('南纬 23.55° · 西经 46.63°')
    expect(formatLatLngDMS(34.683611, 112.453611)).toBe('34°41′01″N, 112°27′13″E')
  })
})

describe('TimelineGlobeAnnotatePane three-mode time/place annotation', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  function mountPane() {
    return mount(TimelineGlobeAnnotatePane, {
      props: {
        coordinate: { lat: 34.6836, lng: 112.4536 },
        defaultYear: -632,
        isAuthenticated: true,
        personOptions: [
          {
            id: 'person-chonger',
            user_id: 'u1',
            name: '晋文公重耳',
            bio: '',
            tags: [],
            is_public: true,
            created_at: '',
            updated_at: '',
          },
        ],
        reverseInfo: {
          latitude: 34.6836,
          longitude: 112.4536,
          modern_name: '洛阳市',
          admin_path: '中国 · 河南省 · 洛阳市',
          display_name: '洛阳市',
          nearest_place: {
            id: 'place-luoyi',
            canonical_name: '洛邑',
            modern_name: '洛阳市',
            modern_admin_path: '河南省 · 洛阳市',
            distance_km: 0.4,
          },
        },
        reverseLoading: false,
      },
    })
  }

  it('submits a dated historical event annotation at the confirmed globe coordinates', async () => {
    vi.mocked(timelineWikiApi.createEvent).mockResolvedValueOnce({
      id: 'ev-1',
      user_id: 'u1',
      title: '践土之盟',
      description: '晋文公会盟诸侯',
      content: '晋文公会盟诸侯',
      event_date: '-0632-05-01T00:00:00Z',
      location: '洛阳市',
      latitude: 34.6836,
      longitude: 112.4536,
      source: '《左传》',
      category: 'diplomacy',
      tags: [],
      is_public: true,
      created_at: '',
      updated_at: '',
    })

    const wrapper = mountPane()
    await wrapper.get('[data-testid="annotate-event-title"]').setValue('践土之盟')
    await wrapper.get('.tl-sources-editor input[type="text"]').setValue('《春秋左氏传·僖公二十八年》')

    await wrapper.find('form').trigger('submit.prevent')
    await flushPromises()

    expect(timelineWikiApi.createEvent).toHaveBeenCalledTimes(1)
    expect(timelineWikiApi.createEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        title: '践土之盟',
        latitude: 34.6836,
        longitude: 112.4536,
        location: '洛阳市',
      }),
    )
    expect(wrapper.emitted('created-event')).toBeTruthy()
  })

  it('submits a person trajectory node annotation and emits person overlay info', async () => {
    vi.mocked(timelineWikiApi.addPersonLocation).mockResolvedValueOnce({
      id: 'loc-1',
      person_id: 'person-chonger',
      date: '-0632-01-01T00:00:00Z',
      place_name: '洛邑（今洛阳市）',
      latitude: 34.6836,
      longitude: 112.4536,
      source: '《史记》',
      note: '朝觐周襄王',
      created_at: '',
      updated_at: '',
    })

    const wrapper = mountPane()
    await wrapper.get('[data-testid="annotate-tab-trajectory"]').trigger('click')
    await wrapper.get('[data-testid="annotate-traj-place"]').setValue('洛邑（今洛阳市）')
    await wrapper.get('.tl-sources-editor input[type="text"]').setValue('《史记·晋世家》')

    await wrapper.find('form').trigger('submit.prevent')
    await flushPromises()

    expect(timelineWikiApi.addPersonLocation).toHaveBeenCalledWith(
      'person-chonger',
      expect.objectContaining({
        place_name: '洛邑（今洛阳市）',
        latitude: 34.6836,
        longitude: 112.4536,
      }),
    )
    expect(wrapper.emitted('created-trajectory')?.[0]?.[0]).toEqual(
      expect.objectContaining({
        personId: 'person-chonger',
        year: -632,
      }),
    )
  })

  it('submits ancient/modern place coordinates', async () => {
    vi.mocked(timelineWikiApi.createPlace).mockResolvedValueOnce({
      id: 'pl-new',
      canonical_name: '王城',
      modern_name: '洛阳市西工区',
      latitude: 34.6836,
      longitude: 112.4536,
      place_type: 'capital',
      protection_level: 'open',
      created_at: '',
      updated_at: '',
    })

    const wrapper = mountPane()
    await wrapper.get('[data-testid="annotate-tab-place"]').trigger('click')
    await wrapper.get('[data-testid="annotate-place-ancient"]').setValue('王城')
    await wrapper.get('[data-testid="annotate-place-modern"]').setValue('洛阳市西工区')
    await wrapper.get('.tl-sources-editor input[type="text"]').setValue('《中国历史地图集》')

    await wrapper.find('form').trigger('submit.prevent')
    await flushPromises()

    expect(timelineWikiApi.createPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        canonical_name: '王城',
        modern_name: '洛阳市西工区',
        latitude: 34.6836,
        longitude: 112.4536,
      }),
    )
    expect(wrapper.emitted('created-place')).toBeTruthy()
  })

  it('builds map tile URLs from useApiUrl instead of hardcoded relative /api/v1 paths', async () => {
    const fs = await import('node:fs')
    const path = await import('node:path')
    const source = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/timeline/TimelineMapCanvas.vue'),
      'utf8',
    )
    expect(source).toContain("import { useApiUrl } from '@/composables/useApiUrl'")
    expect(source).toContain('${apiBase}/timeline/tiles/satellite/{z}/{x}/{y}.jpg')
    expect(source).not.toContain("'/api/v1/timeline/tiles/")
  })
})
