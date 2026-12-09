import {
  apiDeleteJson,
  apiGet,
  apiGetRaw,
  apiPostJson,
  apiPutJson,
  apiRequestJson,
} from '@/api/client'
import { useApiUrl } from '@/composables/useApi'
import type {
  PersonLocation,
  TimelineAlternativeDate,
  TimelineAnalysisEncounters,
  TimelineAnalysisHeatmap,
  TimelineAnalysisPolity,
  TimelineAnalysisRegion,
  TimelineBacklinkItem,
  TimelineCollection,
  TimelineCollectionTrack,
  TimelineEntityRevision,
  TimelineEraConvertResult,
  TimelineEvent,
  TimelineEventParticipant,
  TimelineEventRelation,
  TimelineGeoLayer,
  TimelineHistoricalDateInput,
  TimelineImportBatch,
  TimelineImportValidation,
  TimelineMapGeoFeature,
  TimelineMapLocationCandidate,
  TimelineMapSnapshot,
  TimelinePerson,
  TimelinePersonAlias,
  TimelinePersonGraph,
  TimelinePlace,
  TimelinePlaceName,
  TimelinePlaceTraceResult,
  TimelinePolity,
  TimelineRecentChangeItem,
  TimelineReverseGeocodeResult,
  TimelineSourceItem,
  TimelineYearCrossSection,
} from '@/types/timeline'

const base = useApiUrl()

export interface PagedListResult<T> {
  data: T[]
  total: number
  page: number
  limit: number
}

export interface EventMutationPayload {
  title: string
  description?: string
  content?: string
  event_date?: string
  end_date?: string
  start_date?: TimelineHistoricalDateInput | null
  end_historical?: TimelineHistoricalDateInput | null
  location: string
  place_id?: string | null
  polity_id?: string | null
  parent_event_id?: string | null
  latitude?: number | null
  longitude?: number | null
  source?: string
  sources: TimelineSourceItem[]
  category: string
  tags?: string[]
  alternative_dates?: TimelineAlternativeDate[]
  participants?: TimelineEventParticipant[]
  change_summary?: string
  is_public?: boolean
}

export interface PersonMutationPayload {
  name: string
  bio?: string
  birth_date?: string
  death_date?: string
  birth_historical?: TimelineHistoricalDateInput | null
  death_historical?: TimelineHistoricalDateInput | null
  polity_id?: string | null
  aliases?: TimelinePersonAlias[]
  sources: TimelineSourceItem[]
  source?: string
  tags?: string[]
  change_summary?: string
  is_public?: boolean
}

export interface PlaceMutationPayload {
  canonical_name: string
  modern_name: string
  modern_admin_path?: string
  place_type?: string
  latitude: number
  longitude: number
  description?: string
  sources: TimelineSourceItem[]
  names?: TimelinePlaceName[]
  change_summary?: string
}

export interface PolityMutationPayload {
  name: string
  polity_type?: string
  start_year: number
  end_year: number
  capital_place_id?: string | null
  color_hex?: string
  description?: string
  aliases?: string[]
  sources: TimelineSourceItem[]
  change_summary?: string
}

export const timelineWikiApi = {
  // Events & Causal Links
  listEvents: (params: {
    page?: number
    limit?: number
    search?: string
    category?: string
    year_start?: number | null
    year_end?: number | null
    polity_id?: string
    place_id?: string
    tag?: string
    sort?: 'asc' | 'desc'
    include_relations?: boolean
  } = {}) => {
    const q = new URLSearchParams()
    if (params.page) q.set('page', String(params.page))
    if (params.limit) q.set('limit', String(params.limit))
    if (params.search?.trim()) q.set('search', params.search.trim())
    if (params.category?.trim()) q.set('category', params.category.trim())
    if (params.year_start !== undefined && params.year_start !== null && params.year_start !== 0) {
      q.set('year_start', String(params.year_start))
    }
    if (params.year_end !== undefined && params.year_end !== null && params.year_end !== 0) {
      q.set('year_end', String(params.year_end))
    }
    if (params.polity_id) q.set('polity_id', params.polity_id)
    if (params.place_id) q.set('place_id', params.place_id)
    if (params.tag) q.set('tag', params.tag)
    if (params.sort) q.set('sort', params.sort)
    if (params.include_relations) q.set('include_relations', '1')
    return apiGetRaw<PagedListResult<TimelineEvent>>(`${base}/timeline/events?${q}`)
  },

  checkDuplicates: (title: string, year?: number | null) => {
    const q = new URLSearchParams({ title })
    if (year && year !== 0) q.set('year', String(year))
    return apiGet<TimelineEvent[]>(`${base}/timeline/events/check-duplicates?${q}`)
  },

  getEvent: (id: string) =>
    apiGet<TimelineEvent>(`${base}/timeline/events/${encodeURIComponent(id)}`),

  createEvent: (input: EventMutationPayload) =>
    apiPostJson<TimelineEvent>(`${base}/timeline/events`, input),

  updateEvent: (id: string, input: EventMutationPayload) =>
    apiPutJson<TimelineEvent>(`${base}/timeline/events/${encodeURIComponent(id)}`, input),

  deleteEvent: (id: string) =>
    apiDeleteJson<void>(`${base}/timeline/events/${encodeURIComponent(id)}`),

  upsertEventRelation: (
    eventId: string,
    input: {
      target_event_id: string
      relation_type: 'causes' | 'precedes' | 'triggers' | 'relates_to'
      description?: string
      sources?: TimelineSourceItem[]
    },
  ) => apiPostJson<TimelineEventRelation>(`${base}/timeline/events/${encodeURIComponent(eventId)}/relations`, input),

  deleteEventRelation: (eventId: string, relationId: string) =>
    apiDeleteJson<void>(
      `${base}/timeline/events/${encodeURIComponent(eventId)}/relations/${encodeURIComponent(relationId)}`,
    ),

  // Persons & Trajectories
  listPersons: (params: { page?: number; limit?: number; search?: string; polity_id?: string } = {}) => {
    const q = new URLSearchParams()
    if (params.page) q.set('page', String(params.page))
    if (params.limit) q.set('limit', String(params.limit))
    if (params.search?.trim()) q.set('search', params.search.trim())
    if (params.polity_id) q.set('polity_id', params.polity_id)
    return apiGetRaw<PagedListResult<TimelinePerson>>(`${base}/timeline/persons?${q}`)
  },

  getPerson: (id: string) =>
    apiGet<TimelinePerson>(`${base}/timeline/persons/${encodeURIComponent(id)}`),

  createPerson: (input: PersonMutationPayload) =>
    apiPostJson<TimelinePerson>(`${base}/timeline/persons`, input),

  updatePerson: (id: string, input: PersonMutationPayload) =>
    apiPutJson<TimelinePerson>(`${base}/timeline/persons/${encodeURIComponent(id)}`, input),

  deletePerson: (id: string) =>
    apiDeleteJson<void>(`${base}/timeline/persons/${encodeURIComponent(id)}`),

  addPersonLocation: (
    personId: string,
    input: {
      date?: string
      end_date?: string
      start_historical?: TimelineHistoricalDateInput | null
      end_historical?: TimelineHistoricalDateInput | null
      place_name: string
      place_id?: string | null
      event_id?: string | null
      latitude: number
      longitude: number
      route_geojson?: string
      sources: TimelineSourceItem[]
      source?: string
      note?: string
    },
  ) => apiPostJson<PersonLocation>(`${base}/timeline/persons/${encodeURIComponent(personId)}/locations`, input),

  updatePersonLocation: (
    locationId: string,
    input: {
      date?: string
      end_date?: string
      start_historical?: TimelineHistoricalDateInput | null
      end_historical?: TimelineHistoricalDateInput | null
      place_name: string
      place_id?: string | null
      event_id?: string | null
      latitude: number
      longitude: number
      route_geojson?: string
      sources: TimelineSourceItem[]
      source?: string
      note?: string
    },
  ) => apiPutJson<PersonLocation>(`${base}/timeline/locations/${encodeURIComponent(locationId)}`, input),

  deletePersonLocation: (locationId: string) =>
    apiDeleteJson<void>(`${base}/timeline/locations/${encodeURIComponent(locationId)}`),

  // Places & Polities (Gazetteer)
  listPlaces: (params: { page?: number; limit?: number; search?: string; place_type?: string } = {}) => {
    const q = new URLSearchParams()
    if (params.page) q.set('page', String(params.page))
    if (params.limit) q.set('limit', String(params.limit))
    if (params.search?.trim()) q.set('search', params.search.trim())
    if (params.place_type?.trim()) q.set('place_type', params.place_type.trim())
    return apiGetRaw<PagedListResult<TimelinePlace>>(`${base}/timeline/places?${q}`)
  },

  getPlace: (id: string) =>
    apiGet<{ place: TimelinePlace; events: TimelineEvent[] }>(`${base}/timeline/places/${encodeURIComponent(id)}`),

  createPlace: (input: PlaceMutationPayload) =>
    apiPostJson<TimelinePlace>(`${base}/timeline/places`, input),

  updatePlace: (id: string, input: PlaceMutationPayload) =>
    apiPutJson<TimelinePlace>(`${base}/timeline/places/${encodeURIComponent(id)}`, input),

  tracePlace: (lat: number, lng: number, year?: number, radiusKm = 90) => {
    const q = new URLSearchParams({ lat: String(lat), lng: String(lng), radius_km: String(radiusKm) })
    if (year && year !== 0) q.set('year', String(year))
    return apiGet<TimelinePlaceTraceResult>(`${base}/timeline/places/trace?${q}`)
  },

  geocodeMapLocations: (query: string, limit = 8) => {
    const q = new URLSearchParams({ q: query.trim(), limit: String(limit) })
    return apiGet<TimelineMapLocationCandidate[]>(`${base}/timeline/map/geocode?${q}`)
  },

  reverseGeocodeMapPoint: (lat: number, lng: number) => {
    const q = new URLSearchParams({ lat: String(lat), lng: String(lng) })
    return apiGet<TimelineReverseGeocodeResult>(`${base}/timeline/map/reverse-geocode?${q}`)
  },

  listPolities: (params: { page?: number; limit?: number; search?: string; year?: number } = {}) => {
    const q = new URLSearchParams()
    if (params.page) q.set('page', String(params.page))
    if (params.limit) q.set('limit', String(params.limit))
    if (params.search?.trim()) q.set('search', params.search.trim())
    if (params.year && params.year !== 0) q.set('year', String(params.year))
    return apiGetRaw<PagedListResult<TimelinePolity>>(`${base}/timeline/polities?${q}`)
  },

  getPolity: (id: string) =>
    apiGet<{ polity: TimelinePolity; aliases: Array<{ id: string; alias: string }>; events: TimelineEvent[] }>(
      `${base}/timeline/polities/${encodeURIComponent(id)}`,
    ),

  createPolity: (input: PolityMutationPayload) =>
    apiPostJson<TimelinePolity>(`${base}/timeline/polities`, input),

  updatePolity: (id: string, input: PolityMutationPayload) =>
    apiPutJson<TimelinePolity>(`${base}/timeline/polities/${encodeURIComponent(id)}`, input),

  // Curated Collections
  listCollections: (params: { page?: number; limit?: number; search?: string } = {}) => {
    const q = new URLSearchParams()
    if (params.page) q.set('page', String(params.page))
    if (params.limit) q.set('limit', String(params.limit))
    if (params.search?.trim()) q.set('search', params.search.trim())
    return apiGetRaw<PagedListResult<TimelineCollection>>(`${base}/timeline/collections?${q}`)
  },

  getCollection: (id: string) =>
    apiGet<TimelineCollection>(`${base}/timeline/collections/${encodeURIComponent(id)}`),

  createCollection: (input: {
    title: string
    subtitle?: string
    summary?: string
    cover_year_start?: number | null
    cover_year_end?: number | null
    default_view_mode?: 'lanes' | 'chronicle' | 'causal'
    sources: TimelineSourceItem[]
  }) => apiPostJson<TimelineCollection>(`${base}/timeline/collections`, input),

  createCollectionTrack: (
    collectionId: string,
    input: {
      title: string
      track_kind: 'manual' | 'dynamic' | 'person'
      person_id?: string | null
      polity_id?: string | null
      color_hex?: string
      filter_json?: Record<string, unknown>
      sort_order?: number
    },
  ) =>
    apiPostJson<TimelineCollectionTrack>(
      `${base}/timeline/collections/${encodeURIComponent(collectionId)}/tracks`,
      input,
    ),

  addCollectionItem: (
    collectionId: string,
    input: { track_id: string; event_id: string; curator_note?: string; sort_order?: number },
  ) =>
    apiPostJson<unknown>(
      `${base}/timeline/collections/${encodeURIComponent(collectionId)}/items`,
      input,
    ),

  // Map Snapshot, Geo Editing & Spatial Analysis
  listMapLayers: () => apiGet<TimelineGeoLayer[]>(`${base}/timeline/map/layers`),

  getMapSnapshot: (params: { year: number; window?: number; categories?: string[]; person_ids?: string[] }) => {
    const q = new URLSearchParams({ year: String(params.year) })
    if (params.window !== undefined) q.set('window', String(params.window))
    if (params.categories?.length) q.set('categories', params.categories.join(','))
    if (params.person_ids?.length) q.set('person_ids', params.person_ids.join(','))
    return apiGet<TimelineMapSnapshot>(`${base}/timeline/map/snapshot?${q}`)
  },

  updateGeoFeature: (
    featureId: string,
    input: {
      geojson: string
      effective_mode: 'current' | 'split_from_year' | 'custom'
      split_year?: number | null
      valid_from_year?: number | null
      valid_to_year?: number | null
      change_note?: string
      change_summary: string
      sources: TimelineSourceItem[]
    },
  ) => apiPutJson<TimelineMapGeoFeature>(`${base}/timeline/map/features/${encodeURIComponent(featureId)}`, input),

  analyzeHeatmap: (year: number, window = 30) =>
    apiGet<TimelineAnalysisHeatmap>(`${base}/timeline/map/analysis/heatmap?year=${year}&window=${window}`),

  analyzePolity: (featureId: string, year?: number, window = 15) => {
    const q = new URLSearchParams({ window: String(window) })
    if (year && year !== 0) q.set('year', String(year))
    return apiGet<TimelineAnalysisPolity>(
      `${base}/timeline/map/analysis/polity/${encodeURIComponent(featureId)}?${q}`,
    )
  },

  analyzeRegion: (input: { geojson: string; year_start?: number | null; year_end?: number | null }) =>
    apiPostJson<TimelineAnalysisRegion>(`${base}/timeline/map/analysis/region`, input),

  analyzeEncounters: (input: { person_ids: string[]; radius_km?: number; year_tolerance?: number }) =>
    apiPostJson<TimelineAnalysisEncounters>(`${base}/timeline/map/analysis/encounters`, input),

  // Wiki History, Governance, Merge & Lock
  listRecentChanges: (params: { page?: number; limit?: number; kind?: string } = {}) => {
    const q = new URLSearchParams()
    if (params.page) q.set('page', String(params.page))
    if (params.limit) q.set('limit', String(params.limit))
    if (params.kind && params.kind !== 'all') q.set('kind', params.kind)
    return apiGetRaw<PagedListResult<TimelineRecentChangeItem>>(`${base}/timeline/recent-changes?${q}`)
  },

  listEntityRevisions: (kind: string, id: string) =>
    apiGet<TimelineEntityRevision[]>(
      `${base}/timeline/entities/${encodeURIComponent(kind)}/${encodeURIComponent(id)}/revisions`,
    ),

  revertEntityRevision: (kind: string, id: string, revisionId: string, changeSummary: string) =>
    apiPostJson<unknown>(
      `${base}/timeline/entities/${encodeURIComponent(kind)}/${encodeURIComponent(id)}/revisions/${encodeURIComponent(revisionId)}/revert`,
      { change_summary: changeSummary },
    ),

  reportDuplicate: (input: {
    target_kind: string
    source_entity_id: string
    target_entity_id: string
    reason: string
  }) => apiPostJson<unknown>(`${base}/timeline/duplicate-reports`, input),

  adminMerge: (input: { target_kind: string; source_id: string; target_id: string; reason: string }) =>
    apiPostJson<unknown>(`${base}/timeline/admin/merge`, input),

  adminSetProtection: (kind: string, id: string, protectionLevel: 'open' | 'protected') =>
    apiPutJson<unknown>(
      `${base}/timeline/admin/protection/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`,
      { protection_level: protectionLevel },
    ),

  // Batch Import & Export
  validateImport: (payload: Record<string, unknown>) =>
    apiPostJson<TimelineImportValidation>(`${base}/timeline/import/validate`, payload),

  commitImport: (payload: Record<string, unknown>) =>
    apiPostJson<{
      batch_id: string
      created_ids: Record<string, string[]>
      supplemented: number
      skipped: number
    }>(
      `${base}/timeline/import/commit`,
      payload,
    ),

  listImportBatches: () => apiGet<TimelineImportBatch[]>(`${base}/timeline/import/batches`),

  rollbackImportBatch: (batchId: string) =>
    apiPostJson<unknown>(`${base}/timeline/import/batches/${encodeURIComponent(batchId)}/rollback`, {}),

  exportUrl: (format: 'json' | 'csv' | 'geojson', year?: number | null) => {
    const q = new URLSearchParams({ format })
    if (year && year !== 0) q.set('year', String(year))
    return `${base}/timeline/export?${q}`
  },

  exportJson: (year?: number | null) => {
    const q = new URLSearchParams({ format: 'json' })
    if (year && year !== 0) q.set('year', String(year))
    return apiRequestJson<{ data: { events: TimelineEvent[] } }>(`${base}/timeline/export?${q}`)
  },

  // Toolkit & Backlinks
  convertEra: (query: string) =>
    apiGet<TimelineEraConvertResult[]>(
      `${base}/timeline/tools/era-convert?query=${encodeURIComponent(query)}`,
    ),

  getYearCrossSection: (year: number) =>
    apiGet<TimelineYearCrossSection>(`${base}/timeline/tools/year-cross-section?year=${year}`),

  getPersonGraph: (centerPersonId?: string) => {
    const q = centerPersonId ? `?person_id=${encodeURIComponent(centerPersonId)}` : ''
    return apiGet<TimelinePersonGraph>(`${base}/timeline/tools/person-graph${q}`)
  },

  getBacklinks: (targetType: string, targetId: string) =>
    apiGet<TimelineBacklinkItem[]>(
      `${base}/timeline/backlinks?target_type=${encodeURIComponent(targetType)}&target_id=${encodeURIComponent(targetId)}`,
    ),
}
