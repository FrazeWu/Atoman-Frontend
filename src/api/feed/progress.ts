import { apiRequestResult } from '@/api/client'

const authHeaders = (token?: string | null): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {})

/** 读取订阅文章的已同步阅读进度（0 到 1）；没有记录时返回 null。 */
export async function loadFeedItemProgress(baseURL: string, itemId: string, token?: string | null): Promise<number | null> {
  const result = await apiRequestResult<{ data?: { progress?: number } }>(
    `${baseURL}/content/progress/feed_item/${itemId}`,
    { method: 'GET', credentials: 'include', headers: authHeaders(token) },
  )
  const value = result.data?.data?.progress
  return result.ok && typeof value === 'number' ? Math.min(1, Math.max(0, value)) : null
}

export async function saveFeedItemProgress(baseURL: string, itemId: string, progress: number, token?: string | null): Promise<boolean> {
  const result = await apiRequestResult(`${baseURL}/content/progress`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
    body: JSON.stringify({ module: 'feed_item', content_id: itemId, progress, source: 'web' }),
  })
  return result.ok
}
