import { apiRequestResult } from '@/api/client'

export type AccessToken = {
  id: string
  name: string
  tokenPrefix: string
  scopes: string[]
  createdAt: string
  lastUsedAt: string | null
  expiresAt: string
}

export type AccessTokenList = { tokens: AccessToken[]; availableScopes: string[] }

export type AccessTokenExpiryDays = 30 | 90 | 365

export type CreateAccessTokenInput = {
  name: string
  scopes: string[]
  expiresInDays: AccessTokenExpiryDays
  password: string
}

export type AccessTokenFailure = { status: 'unavailable' } | { status: 'error'; message: string }

export type AccessTokenListOutcome = { status: 'ok'; list: AccessTokenList } | AccessTokenFailure
export type AccessTokenCreateOutcome = { status: 'ok'; token: string; item: AccessToken } | AccessTokenFailure
export type AccessTokenRevokeOutcome = { status: 'ok' } | AccessTokenFailure

type ItemBody = {
  id?: unknown
  name?: unknown
  token_prefix?: unknown
  scopes?: unknown
  created_at?: unknown
  last_used_at?: unknown
  expires_at?: unknown
}

type ErrorBody = { code?: unknown; error?: unknown }

const text = (value: unknown) => (typeof value === 'string' ? value : '')

const toItem = (raw: ItemBody | undefined): AccessToken | null => {
  if (!raw || typeof raw.id !== 'string') return null
  return {
    id: raw.id,
    name: text(raw.name),
    tokenPrefix: text(raw.token_prefix),
    scopes: Array.isArray(raw.scopes) ? raw.scopes.filter((scope): scope is string => typeof scope === 'string') : [],
    createdAt: text(raw.created_at),
    lastUsedAt: typeof raw.last_used_at === 'string' ? raw.last_used_at : null,
    expiresAt: text(raw.expires_at),
  }
}

// 后端未上线或当前登录方式不能管理令牌时，整块隐藏。
const hiddenStatuses = new Set([403, 404, 405, 501, 503])

const failure = (status: number, body: unknown, fallback: string): AccessTokenFailure => {
  if (hiddenStatuses.has(status)) return { status: 'unavailable' }
  const message = text((body as ErrorBody | undefined)?.error)
  return { status: 'error', message: message || fallback }
}

const tokensURL = (baseURL: string) => `${baseURL}/auth/tokens`

/** 列出当前账号的令牌（不含令牌值）。只接受网页登录。 */
export async function listAccessTokens(baseURL: string): Promise<AccessTokenListOutcome> {
  const result = await apiRequestResult<{ tokens?: ItemBody[]; available_scopes?: unknown }>(tokensURL(baseURL), {
    credentials: 'include',
  })
  if (!result.ok || !result.data) return failure(result.status, result.data, '无法加载访问令牌')
  const tokens = Array.isArray(result.data.tokens) ? result.data.tokens.map(toItem).filter((item): item is AccessToken => item !== null) : []
  const availableScopes = Array.isArray(result.data.available_scopes)
    ? result.data.available_scopes.filter((scope): scope is string => typeof scope === 'string')
    : []
  return { status: 'ok', list: { tokens, availableScopes } }
}

/** 创建令牌；返回的 token 只出现这一次。 */
export async function createAccessToken(baseURL: string, input: CreateAccessTokenInput): Promise<AccessTokenCreateOutcome> {
  const result = await apiRequestResult<{ token?: unknown; item?: ItemBody }>(tokensURL(baseURL), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: input.name,
      scopes: input.scopes,
      expires_in_days: input.expiresInDays,
      password: input.password,
    }),
  })
  const item = toItem(result.data?.item)
  const token = text(result.data?.token)
  if (!result.ok || !item || !token) {
    // 创建时 403 不隐藏，直接提示。
    if (result.status === 403) return { status: 'error', message: text((result.data as ErrorBody | undefined)?.error) || '创建失败，请稍后重试' }
    return failure(result.status, result.data, '创建失败，请稍后重试')
  }
  return { status: 'ok', token, item }
}

/** 撤销令牌，立即失效。 */
export async function revokeAccessToken(baseURL: string, id: string): Promise<AccessTokenRevokeOutcome> {
  const result = await apiRequestResult(`${tokensURL(baseURL)}/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
  })
  if (result.ok) return { status: 'ok' }
  if (result.status === 404) return { status: 'error', message: '这个令牌已不存在，请刷新后重试' }
  if (result.status === 403) return { status: 'error', message: text((result.data as ErrorBody | undefined)?.error) || '撤销失败，请稍后重试' }
  return failure(result.status, result.data, '撤销失败，请稍后重试')
}
