import { useApi } from '@/composables/useApi'
import { apiRequestResult } from '@/api/client'
import { useAuthStore } from '@/stores/auth'
import type { StudioModule } from '@/types'

export type ContentLifecycleEvent = 'impression' | 'open' | 'engaged' | 'complete' | 'like' | 'comment' | 'bookmark' | 'share' | 'follow'

export interface ContentEventInput {
  module: StudioModule
  content_id: string
  event: ContentLifecycleEvent
  source?: string
  session_id?: string
  client_event_id?: string
  position_sec?: number
  duration_sec?: number
  progress?: number
}

export interface ContentProgressInput {
  module: StudioModule
  content_id: string
  position_sec: number
  duration_sec: number
  progress: number
  completed: boolean
  source?: string
}

export interface ContentProgress extends ContentProgressInput {
  id?: string
  updated_at?: string
}

export interface ContinueContentItem {
  content_id: string
  module: StudioModule
  title: string
  path: string
  cover_url: string
  position_sec: number
  duration_sec: number
  progress: number
  updated_at: string
}

export interface ScheduledContent {
  module?: StudioModule
  content_id?: string
  status: string
  publish_at?: string
}

export interface BlogScheduleStatus extends ScheduledContent {
  timezone: string
  attempts: number
  next_run_at: string
  last_error?: string
  published_at?: string
  cancelled_at?: string
}

export interface ContentNotificationPreference {
  id?: string
  source_type: 'internal_user' | 'internal_channel' | 'internal_collection'
  source_id: string
  mode: 'feed_only' | 'all' | 'daily'
}

type ClientOptions = {
  baseUrl: string
  token: () => string | null | undefined
}

type ConsumptionTrackerOptions = {
  onEvent: (event: 'open' | 'engaged' | 'complete') => void
  onProgress: (progress: number) => void
  now?: () => number
  progressIntervalMs?: number
}

export function createContentConsumptionTracker(options: ConsumptionTrackerOptions) {
  const now = options.now || Date.now
  const interval = options.progressIntervalMs ?? 10_000
  let opened = false
  let engaged = false
  let completed = false
  let lastProgressAt = Number.NEGATIVE_INFINITY

  const emit = (event: 'open' | 'engaged' | 'complete') => options.onEvent(event)
  return {
    open() {
      if (opened) return
      opened = true
      emit('open')
    },
    update(rawProgress: number) {
      const progress = Math.max(0, Math.min(1, rawProgress))
      if (!engaged && progress >= 0.1) {
        engaged = true
        emit('engaged')
      }
      const completedNow = !completed && progress >= 0.95
      if (completedNow) {
        completed = true
        emit('complete')
      }
      const timestamp = now()
      if ((!completedNow && timestamp - lastProgressAt < interval) || progress <= 0) return
      lastProgressAt = timestamp
      options.onProgress(progress)
    },
  }
}

function eventID() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

async function request<T>(url: string, token: string | null | undefined, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token && token !== 'cookie-session') headers.Authorization = `Bearer ${token}`
  const requestInit = { credentials: 'include' as const, ...init, headers: { ...headers, ...(init.headers || {}) } }
  const response = await apiRequestResult<T>(url, requestInit)
  const body = response.data as unknown
  const payload = body && typeof body === 'object' ? body as Record<string, unknown> : {}
  if (!response.ok) {
    const nestedError = payload.error
    const nestedMessage = nestedError && typeof nestedError === 'object'
      ? (nestedError as Record<string, unknown>).message
      : undefined
    throw new Error(typeof nestedMessage === 'string'
      ? nestedMessage
      : typeof nestedError === 'string' ? nestedError : '请求失败')
  }
  return (payload.data ?? body) as T
}

export function createContentLifecycleClient(options: ClientOptions) {
  const auth = () => options.token()
  return {
    recordEvent(input: ContentEventInput) {
      if (!auth()) return Promise.resolve({ recorded: false })
      return request<{ recorded: boolean }>(`${options.baseUrl}/events`, auth(), {
        method: 'POST', body: JSON.stringify({ ...input, client_event_id: input.client_event_id || eventID() }),
      })
    },
    async recordEventsBatch(inputs: ContentEventInput[]) {
      if (!auth() || !inputs.length) return { recorded: 0 }
      let recorded = 0
      const chunkSize = 50
      for (let i = 0; i < inputs.length; i += chunkSize) {
        const chunk = inputs.slice(i, i + chunkSize).map(item => ({
          ...item,
          client_event_id: item.client_event_id || eventID(),
        }))
        const result = await request<{ recorded: number }>(`${options.baseUrl}/events/batch`, auth(), {
          method: 'POST',
          body: JSON.stringify({ events: chunk }),
        })
        recorded += Number(result?.recorded ?? chunk.length)
      }
      return { recorded }
    },
    saveProgress(input: ContentProgressInput) {
      if (!auth()) return Promise.resolve(input)
      return request<ContentProgress>(`${options.baseUrl}/progress`, auth(), { method: 'PUT', body: JSON.stringify(input) })
    },
    getProgress(module: StudioModule, contentID: string) {
      if (!auth()) return Promise.resolve(null)
      return request<ContentProgress | null>(`${options.baseUrl}/progress/${module}/${contentID}`, auth())
    },
    listContinue(module: StudioModule, limit = 12) {
      if (!auth()) return Promise.resolve([] as ContinueContentItem[])
      const query = new URLSearchParams({ module, limit: String(limit) })
      return request<ContinueContentItem[]>(`${options.baseUrl}/continue?${query}`, auth())
    },
    schedule(module: StudioModule, contentID: string, publishAt: string, timezone?: string) {
      return request<ScheduledContent>(`${options.baseUrl}/${module}/${contentID}/schedule`, auth(), {
        method: 'POST', body: JSON.stringify({ publish_at: publishAt, ...(timezone ? { timezone } : {}) }),
      })
    },
    getSchedule(module: StudioModule, contentID: string) {
      return request<BlogScheduleStatus>(`${options.baseUrl}/${module}/${contentID}/schedule`, auth())
    },
    retrySchedule(module: StudioModule, contentID: string) {
      return request<BlogScheduleStatus>(`${options.baseUrl}/${module}/${contentID}/schedule/retry`, auth(), { method: 'POST' })
    },
    cancelSchedule(module: StudioModule, contentID: string) {
      return request<{ cancelled: boolean }>(`${options.baseUrl}/${module}/${contentID}/schedule`, auth(), { method: 'DELETE' })
    },
    listNotificationPreferences() {
      return request<ContentNotificationPreference[]>(`${options.baseUrl}/notification-preferences`, auth())
    },
    saveNotificationPreference(input: ContentNotificationPreference) {
      return request<ContentNotificationPreference>(`${options.baseUrl}/notification-preferences`, auth(), {
        method: 'PUT', body: JSON.stringify(input),
      })
    },
  }
}

export function useContentLifecycle() {
  const api = useApi()
  const auth = useAuthStore()
  return createContentLifecycleClient({ baseUrl: `${api.url}/content`, token: () => auth.token })
}
