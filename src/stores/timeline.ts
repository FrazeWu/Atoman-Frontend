import { reportError } from '@/utils/logger'
import { apiRequestResult } from '@/api/client'
import { onScopeDispose, ref } from 'vue'
import { defineStore, getActivePinia } from 'pinia'
import { registerSessionReset } from '@/stores/sessionReset'
import type { TimelineEvent, TimelinePerson, PersonLocation } from '@/types'
import { useAuthStore } from '@/stores/auth'
import { useApi } from '@/composables/useApi'

const api = useApi()

export const useTimelineStore = defineStore('timeline', () => {
  const events = ref<TimelineEvent[]>([])
  const eventsTotal = ref(0)
  const currentEvent = ref<TimelineEvent | null>(null)
  let eventsRequestSequence = 0

  const persons = ref<TimelinePerson[]>([])
  const personsTotal = ref(0)
  const currentPerson = ref<TimelinePerson | null>(null)
  const personsLoading = ref(false)
  const personsError = ref<string | null>(null)
  let personsRequestSequence = 0
  let personRequestSequence = 0

  const loading = ref(false)
  const error = ref<string | null>(null)

  const authHeaders = () => {
    const authStore = useAuthStore()
    return { Authorization: `Bearer ${authStore.token}` }
  }

  // ====== Events ======

  const fetchEvents = async (params: {
    category?: string
    yearStart?: number
    yearEnd?: number
    limit?: number
    includeRelations?: boolean
  } = {}) => {
    const requestSequence = ++eventsRequestSequence
    const pageSize = params.limit || 200
    events.value = []
    eventsTotal.value = 0
    loading.value = true
    error.value = null
    try {
      const collected: TimelineEvent[] = []
      const seenIDs = new Set<string>()
      let page = 1
      let total: number | null = null

      while (total === null || collected.length < total) {
        const query = new URLSearchParams({ page: String(page), limit: String(pageSize) })
        if (params.category) query.set('category', params.category)
        if (params.yearStart) query.set('year_start', String(params.yearStart))
        if (params.yearEnd) query.set('year_end', String(params.yearEnd))
        if (params.includeRelations) query.set('include_relations', '1')

        const res = await apiRequestResult(`${api.url}/timeline/events?${query}`)
        if (requestSequence !== eventsRequestSequence) return
        if (!res.ok) throw new Error('Failed to fetch events')

        const data: unknown = res.data
        if (requestSequence !== eventsRequestSequence) return
        if (
          typeof data !== 'object' || data === null
          || !Array.isArray((data as { data?: unknown }).data)
          || !Number.isInteger((data as { total?: unknown }).total)
          || (data as { total: number }).total < 0
          || (data as { page?: unknown }).page !== page
          || (data as { limit?: unknown }).limit !== pageSize
        ) {
          throw new Error('Invalid timeline events response')
        }

        const response = data as { data: TimelineEvent[]; total: number; page: number; limit: number }
        if (total !== null && response.total !== total) throw new Error('Timeline events changed while loading')
        total = response.total
        for (const event of response.data) {
          if (!seenIDs.has(event.id)) {
            seenIDs.add(event.id)
            collected.push(event)
          }
        }
        if (collected.length > total) throw new Error('Timeline events exceed reported total')
        if (
          collected.length < total
          && (response.data.length < response.limit || page >= Math.ceil(total / response.limit))
        ) {
          throw new Error('Incomplete timeline events response')
        }
        page++
      }

      events.value = collected
      eventsTotal.value = total
    } catch (e) {
      if (requestSequence !== eventsRequestSequence) return
      error.value = 'Failed to fetch events'
      reportError(e)
    } finally {
      if (requestSequence === eventsRequestSequence) {
        loading.value = false
      }
    }
  }

  const cancelEventRequests = () => {
    eventsRequestSequence++
    loading.value = false
  }

  const fetchEvent = async (id: string) => {
    loading.value = true
    error.value = null
    try {
      const res = await apiRequestResult(`${api.url}/timeline/events/${id}`)
      if (res.ok) {
        const data = res.data
        currentEvent.value = data.data
      }
    } catch (e) {
      error.value = 'Failed to fetch event'
      reportError(e)
    } finally {
      loading.value = false
    }
  }

  const createEvent = async (input: {
    title: string
    description?: string
    content?: string
    event_date: string
    end_date?: string
    location: string
    latitude?: number | null
    longitude?: number | null
    source: string
    category?: string
    tags?: string[]
    is_public?: boolean
  }) => {
    try {
      const res = await apiRequestResult(`${api.url}/timeline/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(input),
      })
      if (res.ok) {
        const data = res.data
        events.value.unshift(data.data)
        return data.data as TimelineEvent
      }
      const err = res.data
      throw new Error(err.error || 'Failed to create event')
    } catch (e) {
      throw e
    }
  }

  const updateEvent = async (id: string, input: Partial<{
    title: string
    description: string
    content: string
    event_date: string
    end_date: string
    location: string
    latitude: number | null
    longitude: number | null
    source: string
    category: string
    tags: string[]
    is_public: boolean
  }>) => {
    try {
      const res = await apiRequestResult(`${api.url}/timeline/events/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(input),
      })
      if (res.ok) {
        const data = res.data
        const idx = events.value.findIndex((e) => e.id === id)
        if (idx !== -1) events.value[idx] = data.data
        if (currentEvent.value?.id === id) currentEvent.value = data.data
        return data.data as TimelineEvent
      }
      const err = res.data
      throw new Error(err.error || 'Failed to update event')
    } catch (e) {
      throw e
    }
  }

  const deleteEvent = async (id: string) => {
    try {
      const res = await apiRequestResult(`${api.url}/timeline/events/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      })
      if (res.ok) {
        events.value = events.value.filter((e) => e.id !== id)
      } else {
        const err = res.data
        throw new Error(err.error || 'Failed to delete event')
      }
    } catch (e) {
      throw e
    }
  }

  // ====== Persons ======

  const fetchPersons = async (params: {
    search?: string
    page?: number
    limit?: number
  } = {}) => {
    const requestSequence = ++personsRequestSequence
    const page = params.page || 1
    personsLoading.value = true
    personsError.value = null
    try {
      const query = new URLSearchParams()
      if (params.search) query.set('search', params.search)
      if (params.page) query.set('page', String(params.page))
      if (params.limit) query.set('limit', String(params.limit))

      const res = await apiRequestResult(`${api.url}/timeline/persons?${query}`)
      if (requestSequence !== personsRequestSequence) return
      if (!res.ok) throw new Error('Failed to fetch persons')

      const data = res.data
      if (requestSequence !== personsRequestSequence) return
      if (!Array.isArray(data?.data) || typeof data.total !== 'number' || typeof data.page !== 'number' || typeof data.limit !== 'number') {
        throw new Error('Invalid persons response')
      }
      if (page === 1) {
        persons.value = data.data
      } else {
        const existingIds = new Set(persons.value.map(person => person.id))
        persons.value = [...persons.value, ...data.data.filter((person: TimelinePerson) => !existingIds.has(person.id))]
      }
      personsTotal.value = data.total
      return true
    } catch (e) {
      if (requestSequence !== personsRequestSequence) return false
      personsError.value = 'Failed to fetch persons'
      reportError(e)
      return false
    } finally {
      if (requestSequence === personsRequestSequence) {
        personsLoading.value = false
      }
    }
  }

  const fetchPerson = async (id: string) => {
    const requestSequence = ++personRequestSequence
    loading.value = true
    error.value = null
    try {
      const res = await apiRequestResult(`${api.url}/timeline/persons/${id}`)
      if (res.ok) {
        const data = res.data
        if (requestSequence === personRequestSequence) currentPerson.value = data.data
      }
    } catch (e) {
      if (requestSequence === personRequestSequence) error.value = 'Failed to fetch person'
      reportError(e)
    } finally {
      if (requestSequence === personRequestSequence) loading.value = false
    }
  }

  const createPerson = async (input: {
    name: string
    bio?: string
    birth_date?: string
    death_date?: string
    tags?: string[]
    is_public?: boolean
  }) => {
    try {
      const res = await apiRequestResult(`${api.url}/timeline/persons`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(input),
      })
      if (res.ok) {
        const data = res.data
        persons.value.unshift(data.data)
        return data.data as TimelinePerson
      }
      const err = res.data
      throw new Error(err.error || 'Failed to create person')
    } catch (e) {
      throw e
    }
  }

  const updatePerson = async (id: string, input: Partial<{
    name: string
    bio: string
    birth_date: string
    death_date: string
    tags: string[]
    is_public: boolean
  }>) => {
    try {
      const res = await apiRequestResult(`${api.url}/timeline/persons/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(input),
      })
      if (res.ok) {
        const data = res.data
        const idx = persons.value.findIndex((p) => p.id === id)
        if (idx !== -1) persons.value[idx] = data.data
        if (currentPerson.value?.id === id) currentPerson.value = data.data
        return data.data as TimelinePerson
      }
      const err = res.data
      throw new Error(err.error || 'Failed to update person')
    } catch (e) {
      throw e
    }
  }

  const deletePerson = async (id: string) => {
    try {
      const res = await apiRequestResult(`${api.url}/timeline/persons/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      })
      if (res.ok) {
        const wasListed = persons.value.some((person) => person.id === id)
        persons.value = persons.value.filter((p) => p.id !== id)
        if (wasListed) personsTotal.value = Math.max(0, personsTotal.value - 1)
      } else {
        const err = res.data
        throw new Error(err.error || 'Failed to delete person')
      }
    } catch (e) {
      throw e
    }
  }

  // ====== Locations ======

  const fetchPersonLocations = async (personId: string) => {
    try {
      const res = await apiRequestResult(`${api.url}/timeline/persons/${personId}/locations`)
      if (res.ok) {
        const data = res.data
        return data.data as PersonLocation[]
      }
      return []
    } catch (e) {
      reportError(e)
      return []
    }
  }

  const addLocation = async (personId: string, input: {
    date: string
    end_date?: string
    place_name: string
    latitude: number
    longitude: number
    note?: string
  }) => {
    try {
      const res = await apiRequestResult(`${api.url}/timeline/persons/${personId}/locations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(input),
      })
      if (res.ok) {
        const data = res.data
        if (currentPerson.value?.id === personId) {
          if (!currentPerson.value.locations) currentPerson.value.locations = []
          currentPerson.value.locations.push(data.data)
          currentPerson.value.locations.sort(
            (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
          )
        }
        return data.data as PersonLocation
      }
      const err = res.data
      throw new Error(err.error || 'Failed to add location')
    } catch (e) {
      throw e
    }
  }

  const updateLocation = async (locationId: string, input: {
    date: string
    end_date?: string
    place_name: string
    latitude: number
    longitude: number
    note?: string
  }) => {
    try {
      const res = await apiRequestResult(`${api.url}/timeline/locations/${locationId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(input),
      })
      if (res.ok) {
        const data = res.data
        if (currentPerson.value?.locations) {
          const idx = currentPerson.value.locations.findIndex((l) => l.id === locationId)
          if (idx !== -1) {
            currentPerson.value.locations[idx] = data.data
            currentPerson.value.locations.sort(
              (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
            )
          }
        }
        return data.data as PersonLocation
      }
      const err = res.data
      throw new Error(err.error || 'Failed to update location')
    } catch (e) {
      throw e
    }
  }

  const deleteLocation = async (locationId: string) => {
    try {
      const res = await apiRequestResult(`${api.url}/timeline/locations/${locationId}`, {
        method: 'DELETE',
        headers: authHeaders(),
      })
      if (res.ok) {
        if (currentPerson.value?.locations) {
          currentPerson.value.locations = currentPerson.value.locations.filter(
            (l) => l.id !== locationId
          )
        }
      } else {
        const err = res.data
        throw new Error(err.error || 'Failed to delete location')
      }
    } catch (e) {
      throw e
    }
  }

  const resetStore = () => {
    eventsRequestSequence += 1
    personsRequestSequence += 1
    personRequestSequence += 1
    events.value = []
    eventsTotal.value = 0
    currentEvent.value = null
    persons.value = []
    personsTotal.value = 0
    currentPerson.value = null
    personsLoading.value = false
    personsError.value = null
    loading.value = false
    error.value = null
  }

  const pinia = getActivePinia()
  if (pinia) onScopeDispose(registerSessionReset(pinia, resetStore))

  return {
    events,
    eventsTotal,
    currentEvent,
    persons,
    personsTotal,
    currentPerson,
    personsLoading,
    personsError,
    loading,
    error,
    fetchEvents,
    cancelEventRequests,
    fetchEvent,
    createEvent,
    updateEvent,
    deleteEvent,
    fetchPersons,
    fetchPerson,
    createPerson,
    updatePerson,
    deletePerson,
    fetchPersonLocations,
    addLocation,
    updateLocation,
    deleteLocation,
  }
})
