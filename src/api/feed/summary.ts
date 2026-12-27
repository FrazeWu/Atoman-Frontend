import { apiRequestResult } from '@/api/client'

export type FeedSummaryKind = 'short' | 'keypoints'

export interface FeedSummaryPoint {
  text: string
  paragraph_ids: number[]
}

export interface FeedSummary {
  kind: FeedSummaryKind
  variant: 'rss' | 'full_text'
  paragraph_count: number
  points: FeedSummaryPoint[]
}

export type FeedSummaryOutcome =
  | { status: 'ok'; summary: FeedSummary }
  | { status: 'missing' }
  | { status: 'too_short' }
  | { status: 'limit' }
  | { status: 'unavailable' }

const toOutcome = (status: number, body: { data?: FeedSummary } | undefined): FeedSummaryOutcome => {
  if (status >= 200 && status < 300 && body?.data) return { status: 'ok', summary: body.data }
  if (status === 404) return { status: 'missing' }
  if (status === 400) return { status: 'too_short' }
  if (status === 429) return { status: 'limit' }
  return { status: 'unavailable' }
}

const headers = (token?: string | null): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {})

export async function loadFeedSummary(
  baseURL: string,
  itemId: string,
  kind: FeedSummaryKind,
  token?: string | null,
): Promise<FeedSummaryOutcome> {
  const result = await apiRequestResult<{ data?: FeedSummary }>(
    `${baseURL}/feed/items/${itemId}/summary?kind=${kind}`,
    { method: 'GET', credentials: 'include', headers: headers(token) },
  )
  return toOutcome(result.status, result.data)
}

export async function generateFeedSummary(
  baseURL: string,
  itemId: string,
  kind: FeedSummaryKind,
  token?: string | null,
): Promise<FeedSummaryOutcome> {
  const result = await apiRequestResult<{ data?: FeedSummary }>(
    `${baseURL}/feed/items/${itemId}/summary?kind=${kind}`,
    { method: 'POST', credentials: 'include', headers: headers(token) },
  )
  const outcome = toOutcome(result.status, result.data)
  return outcome.status === 'missing' ? { status: 'unavailable' } : outcome
}
