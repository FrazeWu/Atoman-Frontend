import { apiRequestResult } from '@/api/client'

export type NewsletterInboxOutcome =
  | { status: 'ok'; address: string | null }
  | { status: 'limit' }
  | { status: 'unavailable' }
  | { status: 'error' }

type InboxBody = { data?: { address?: string | null } }

const headers = (token?: string | null): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {})

const toOutcome = (ok: boolean, status: number, body: InboxBody | undefined): NewsletterInboxOutcome => {
  if (ok && body?.data) return { status: 'ok', address: body.data.address ?? null }
  if (status === 429) return { status: 'limit' }
  if (status === 503) return { status: 'unavailable' }
  return { status: 'error' }
}

const request = async (baseURL: string, path: string, method: 'GET' | 'POST', token?: string | null) => {
  const result = await apiRequestResult<InboxBody>(`${baseURL}/feed/newsletter${path}`, {
    method,
    credentials: 'include',
    headers: headers(token),
  })
  return toOutcome(result.ok, result.status, result.data)
}

/** 读取当前收件地址；没有地址时 address 为 null。 */
export const loadNewsletterInbox = (baseURL: string, token?: string | null) => request(baseURL, '', 'GET', token)

/** 创建收件地址；已有地址时返回原地址。 */
export const createNewsletterInbox = (baseURL: string, token?: string | null) => request(baseURL, '', 'POST', token)

/** 换一个新地址，旧地址立即停止接收。 */
export const resetNewsletterInbox = (baseURL: string, token?: string | null) => request(baseURL, '/reset', 'POST', token)
