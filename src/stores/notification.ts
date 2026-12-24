import { apiRequestResult } from '@/api/client'
import { createRequestCoalescer } from '@/utils/coalesceRequest'
import { computed, onScopeDispose, ref } from 'vue'
import { registerSessionReset } from '@/stores/sessionReset'
import { defineStore, getActivePinia } from 'pinia'
import { useApi } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'
import type { InboxTab, Notification, NotificationCategory, NotificationPreference } from '@/types'
import type { RouteLocationRaw } from 'vue-router'
import { modulePathUrl } from '@/router/siteUrls'

const notificationCategories: InboxTab[] = ['like', 'interaction', 'mention', 'reply', 'collaboration', 'system', 'dm']
const commentNotificationTypes = new Set<Notification['type']>([
  'comment_reply', 'comment_mention', 'comment_marked', 'comment_like', 'forum_topic_comment',
])
export type NotificationSelection = NotificationCategory | readonly Notification['type'][] | 'all'

function isTypeSelection(selection: NotificationSelection): selection is readonly Notification['type'][] {
  return Array.isArray(selection)
}

const emptyUnreadCounts = (): Record<InboxTab, number> => ({
  like: 0,
  interaction: 0,
  mention: 0,
  reply: 0,
  collaboration: 0,
  system: 0,
  dm: 0,
})

export function forumNotificationLocation(notification: Notification): RouteLocationRaw | null {
  const topicId = notification.meta.topic_id
  if (!topicId) return null
  return { path: modulePathUrl('forum', `/topic/${topicId}`) }
}

export function contentPublishedLocation(notification: Notification): RouteLocationRaw | null {
  if (notification.type !== 'content_published') return null
  const path = notification.meta.path
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return null
  return { path, query: { source: 'notification' } }
}

export function isCommentNotification(notification: Notification) {
  return commentNotificationTypes.has(notification.type)
}

export function commentNotificationLocation(notification: Notification): RouteLocationRaw | null {
  const { target_kind: kind, resource_id: id, comment_id: commentId, root_id: rootId } = notification.meta
  if (!kind || !id || !rootId) return null
  const paths: Record<string, string> = {
    blog_post: modulePathUrl('blog', `/post/${id}`),
    video: modulePathUrl('video', `/watch/${id}`),
    podcast_episode: modulePathUrl('podcast', `/episode/${id}`),
    feed_article: modulePathUrl('feed', `/item/${id}`),
    music_artist: modulePathUrl('music', `/artist/${id}`),
    music_album: modulePathUrl('music', `/album/${id}`),
    forum_topic: modulePathUrl('forum', `/topic/${id}`),
    debate: modulePathUrl('debate', `/${id}`),
    timeline_person: modulePathUrl('timeline', `/person/${id}`),
    music_song: modulePathUrl('music', '/'),
    timeline_event: modulePathUrl('timeline', '/'),
  }
  const path = paths[kind]
  if (!path) return null
  const query: Record<string, string> = {}
  if (commentId) query.comment_id = commentId
  if (kind === 'music_song') query.song_id = id
  if (kind === 'timeline_event') query.event_id = id
  return { path, query, hash: `#comment-${rootId}` }
}

export const useNotificationStore = defineStore('notification', () => {
  const pinia = getActivePinia()
  if (!pinia) throw new Error('通知状态必须在 Pinia 实例中创建')
  const api = useApi()
  const authStore = useAuthStore()

  const unreadCounts = ref<Record<InboxTab, number>>(emptyUnreadCounts())
  const unreadCount = computed(() => notificationCategories.reduce((sum, key) => sum + (unreadCounts.value[key] || 0), 0))
  const notifications = ref<Notification[]>([])
  const loading = ref(false)
  const total = ref(0)
  const page = ref(1)
  const currentCategory = ref<InboxTab>('mention')
  const currentType = currentCategory
  const currentTypes = ref<Notification['type'][]>([])
  let requestGeneration = 0
  let listRequestSeq = 0

  const authHeaders = () => ({
    Authorization: `Bearer ${authStore.token}`,
    'Content-Type': 'application/json',
  })

  const unreadRequests = createRequestCoalescer<void>()
  const fetchUnreadCounts = () => unreadRequests(JSON.stringify([requestGeneration, authStore.token, authStore.user?.uuid]), async () => {
    if (!authStore.token) return
    const generation = requestGeneration
    const token = authStore.token
    const userId = authStore.user?.uuid
    const res = await apiRequestResult(api.notifications.unreadCounts, { headers: authHeaders() })
    if (!res.ok || generation !== requestGeneration || token !== authStore.token || userId !== authStore.user?.uuid) return
    const data = res.data
    const payload = data.data || data
    if (generation === requestGeneration && token === authStore.token && userId === authStore.user?.uuid) unreadCounts.value = { ...emptyUnreadCounts(), ...(payload.items || {}) }
  })

  const fetchUnreadCount = fetchUnreadCounts

  const fetchNotifications = async (selection: NotificationSelection = currentCategory.value as NotificationCategory, nextPage = 1) => {
    const listRequest = ++listRequestSeq
    if (!authStore.token) return
    const generation = requestGeneration
    const token = authStore.token
    const isCurrentListRequest = () => (
      listRequest === listRequestSeq && generation === requestGeneration && token === authStore.token
    )
    loading.value = true
    try {
      page.value = nextPage
      if (isTypeSelection(selection)) {
        currentTypes.value = [...selection]
        const responses = await Promise.all(selection.map(async (type) => {
          const params = new URLSearchParams({ page: String(nextPage), type })
          const res = await apiRequestResult(`${api.notifications.list}?${params.toString()}`, { headers: authHeaders() })
          if (!res.ok) throw new Error('获取通知失败')
          return res.data
        }))
        if (!isCurrentListRequest()) return
        notifications.value = responses.flatMap((data) => data.data || [])
          .sort((left, right) => right.created_at.localeCompare(left.created_at))
        total.value = responses.reduce((sum, data) => sum + (data.meta?.total ?? data.total ?? 0), 0)
      } else if (selection === 'all') {
        currentTypes.value = []
        const params = new URLSearchParams({ page: String(nextPage) })
        const res = await apiRequestResult(`${api.notifications.list}?${params.toString()}`, { headers: authHeaders() })
        if (!res.ok) throw new Error('获取通知失败')
        const data = res.data
        if (!isCurrentListRequest()) return
        notifications.value = data.data || []
        total.value = data.meta?.total ?? data.total ?? 0
      } else {
        currentTypes.value = []
        currentCategory.value = selection
        const params = new URLSearchParams({ page: String(nextPage), category: selection })
        const res = await apiRequestResult(`${api.notifications.list}?${params.toString()}`, { headers: authHeaders() })
        if (!res.ok) throw new Error('获取通知失败')
        const data = res.data
        if (!isCurrentListRequest()) return
        notifications.value = data.data || []
        total.value = data.meta?.total ?? data.total ?? 0
      }
    } finally {
      if (isCurrentListRequest()) loading.value = false
    }
  }

  const markRead = async (id: string) => {
    if (!authStore.token) return
    const generation = requestGeneration
    const token = authStore.token
    const target = notifications.value.find((item) => item.id === id)
    const prevReadAt = target?.read_at
    if (target && !target.read_at) {
      target.read_at = new Date().toISOString()
      unreadCounts.value[target.category] = Math.max(0, (unreadCounts.value[target.category] || 0) - 1)
    }
    const res = await apiRequestResult(api.notifications.markRead(id), {
      method: 'PUT',
      headers: authHeaders(),
    })
    if (!res.ok || generation !== requestGeneration || token !== authStore.token) {
      if (target && !prevReadAt) {
        target.read_at = null
        unreadCounts.value[target.category] = (unreadCounts.value[target.category] || 0) + 1
      }
      return
    }
  }

  const markAllRead = async (selection: NotificationSelection = currentTypes.value.length ? currentTypes.value : currentCategory.value as NotificationCategory) => {
    if (!authStore.token) return
    const generation = requestGeneration
    const token = authStore.token
    if (isTypeSelection(selection)) {
      const responses = await Promise.all(selection.map((type) => apiRequestResult(`${api.notifications.markAllRead}?type=${encodeURIComponent(type)}`, {
        method: 'PUT', headers: authHeaders(),
      })))
      if (responses.some((res) => !res.ok)) return
    } else if (selection === 'all') {
      const res = await apiRequestResult(api.notifications.markAllRead, {
        method: 'PUT',
        headers: authHeaders(),
      })
      if (!res.ok) return
    } else {
      const res = await apiRequestResult(`${api.notifications.markAllRead}?category=${encodeURIComponent(selection)}`, {
        method: 'PUT',
        headers: authHeaders(),
      })
      if (!res.ok) return
    }
    if (generation !== requestGeneration || token !== authStore.token) return
    const readAt = new Date().toISOString()
    const matches = (item: Notification) =>
      selection === 'all'
        ? true
        : isTypeSelection(selection)
          ? selection.includes(item.type)
          : item.category === selection
    notifications.value = notifications.value.map((item) =>
      matches(item) ? { ...item, read_at: item.read_at || readAt } : item,
    )
    if (selection === 'all') {
      for (const category of notificationCategories) unreadCounts.value[category] = 0
    } else if (isTypeSelection(selection)) {
      const categories = new Set(
        notifications.value
          .filter((item) => selection.includes(item.type))
          .map((item) => item.category),
      )
      for (const category of categories) unreadCounts.value[category] = 0
    } else {
      unreadCounts.value[selection] = 0
    }
  }

  const receiveNotification = (notification: Notification) => {
    // An aggregated notification (for example new debate entries) is pushed again each time it
    // grows. Replace the row that is already loaded instead of adding a second one.
    const existing = notifications.value.find((item) => item.id === notification.id)
    if (existing) {
      notifications.value = [notification, ...notifications.value.filter((item) => item.id !== notification.id)]
      if (existing.read_at && !notification.read_at) {
        unreadCounts.value[notification.category] = (unreadCounts.value[notification.category] || 0) + 1
      }
      return
    }
    if (Number(notification.meta?.count) > 1) {
      // The row may be an update of one that is not loaded here, so let the server count.
      void fetchUnreadCounts()
    } else {
      unreadCounts.value[notification.category] = (unreadCounts.value[notification.category] || 0) + 1
    }
    if (currentTypes.value.includes(notification.type) || (!currentTypes.value.length && currentCategory.value === notification.category)) {
      notifications.value = [notification, ...notifications.value]
      total.value += 1
    }
  }

  const setDMUnread = (count: number) => {
    unreadCounts.value.dm = Math.max(0, count)
  }

  const savePreference = async (category: NotificationCategory, eventType: string, enabled: boolean) => {
    return savePreferences([{ category, event_type: eventType, enabled }])
  }

  const fetchPreferences = async (): Promise<NotificationPreference[]> => {
    if (!authStore.token) return []
    const res = await apiRequestResult(api.notifications.preferences, { headers: authHeaders() })
    if (!res.ok) return []
    const data = res.data
    return data.data || data
  }

  const savePreferences = async (items: NotificationPreference[]) => {
    if (!authStore.token) return false
    const res = await apiRequestResult(api.notifications.preferences, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ items }),
    })
    if (!res.ok) return false
    const disabledTypes = new Set(items.filter((item) => !item.enabled).map((item) => item.event_type))
    if (disabledTypes.size) {
      const previousLength = notifications.value.length
      notifications.value = notifications.value.filter((item) => !disabledTypes.has(item.type))
      total.value = Math.max(0, total.value - (previousLength - notifications.value.length))
      await fetchUnreadCounts()
    }
    return true
  }

  const createMute = async (sourceType: string, sourceId: string, reason: string) => {
    if (!authStore.token) return false
    const res = await apiRequestResult(api.notifications.mutes, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ source_type: sourceType, source_id: sourceId, reason }),
    })
    if (!res.ok) return false
    const previousLength = notifications.value.length
    notifications.value = notifications.value.filter((item) => item.source_type !== sourceType || item.source_id !== sourceId)
    total.value = Math.max(0, total.value - (previousLength - notifications.value.length))
    await fetchUnreadCounts()
    return true
  }

  const resetStore = () => {
    requestGeneration += 1
    unreadCounts.value = emptyUnreadCounts()
    notifications.value = []
    loading.value = false
    total.value = 0
    page.value = 1
    currentCategory.value = 'mention'
    currentTypes.value = []
  }
  onScopeDispose(registerSessionReset(pinia, resetStore))

  return {
    unreadCount,
    unreadCounts,
    notifications,
    loading,
    total,
    page,
    currentCategory,
    currentType,
    fetchUnreadCounts,
    fetchUnreadCount,
    fetchNotifications,
    markRead,
    markAllRead,
    receiveNotification,
    setDMUnread,
    fetchPreferences,
    savePreference,
    savePreferences,
    createMute,
    resetStore,
  }
})
