import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useTimelineStore } from '@/stores/timeline'
import type { PersonLocation } from '@/types'

const makeLocation = (
  id: string,
  date: string,
  startYear: number,
  placeName: string,
): PersonLocation => ({
  id,
  person_id: 'person-1',
  date,
  start_year: startYear,
  place_name: placeName,
  latitude: 35.6,
  longitude: 111.3,
  source: '《左传》',
  note: '',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
})

describe('useTimelineStore location historical date sorting', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('sorts BCE and CE person locations chronologically on addLocation and updateLocation', async () => {
    const store = useTimelineStore()
    const locLate = makeLocation('loc-2', '-0636-01-01T00:00:00Z', -636, '秦国')
    const locEarly = makeLocation('loc-1', '-0655-01-01T00:00:00Z', -655, '蒲城')
    const locMiddle = makeLocation('loc-3', '-0644-01-01T00:00:00Z', -644, '齐国')
    const locMoved = makeLocation('loc-3', '0042-05-01T00:00:00Z', 42, '东汉洛阳')

    store.currentPerson = {
      id: 'person-1',
      user_id: 'user-1',
      name: '重耳',
      bio: '',
      tags: [],
      is_public: true,
      locations: [locLate, locEarly],
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    }

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: locMiddle }), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: locMoved }), { status: 200 }))

    await store.addLocation('person-1', {
      date: locMiddle.date,
      place_name: locMiddle.place_name,
      latitude: locMiddle.latitude,
      longitude: locMiddle.longitude,
    })

    expect(store.currentPerson.locations?.map((l) => l.id)).toEqual(['loc-1', 'loc-3', 'loc-2'])

    await store.updateLocation('loc-3', {
      date: locMoved.date,
      place_name: locMoved.place_name,
      latitude: locMoved.latitude,
      longitude: locMoved.longitude,
    })

    expect(store.currentPerson.locations?.map((l) => l.id)).toEqual(['loc-1', 'loc-2', 'loc-3'])
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
