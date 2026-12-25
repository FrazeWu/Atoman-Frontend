import {
  ApiErrorResponseError,
  apiRequestEnvelope,
  apiRequestJson,
} from '@/api/client'
import { useApiUrl } from '@/composables/useApi'

export type ContentReportTargetType =
  | 'debate_topic'
  | 'debate_entry'
  | 'video'
  | 'podcast_episode'
  | 'music_album'
  | 'music_song'
  | 'music_playlist'

export type ContentReportReason =
  | 'spam'
  | 'harassment'
  | 'hate'
  | 'sexual'
  | 'violence'
  | 'misinformation'
  | 'copyright'
  | 'other'

export type ContentReportStatus = 'pending' | 'upheld' | 'rejected'
export type ContentReportDecision = 'upheld' | 'rejected'

export interface ContentReport {
  id: string
  target_type: ContentReportTargetType
  target_id: string
  reporter_id: string
  reason: ContentReportReason | string
  note: string
  status: ContentReportStatus | string
  reviewer_id?: string | null
  reviewed_at?: string | null
  resolution_note?: string
  created_at: string
  updated_at?: string
}

export interface CreateContentReportPayload {
  target_type: ContentReportTargetType
  target_id: string
  reason: ContentReportReason
  note?: string
}

export interface SubmitReportReasonInput {
  reason: ContentReportReason
  note: string
}

export interface ListContentReportsParams {
  status?: 'pending' | 'upheld' | 'rejected' | 'all'
  target_type?: ContentReportTargetType | ''
  page?: number
  page_size?: number
}

export interface ContentReportPageMeta {
  page: number
  page_size: number
  total: number
  has_more: boolean
}

export const ALL_CONTENT_REPORT_REASONS: ContentReportReason[] = [
  'spam',
  'harassment',
  'hate',
  'sexual',
  'violence',
  'misinformation',
  'copyright',
  'other',
]

export const SHORT_NOTE_REPORT_REASONS: ContentReportReason[] = [
  'spam',
  'harassment',
  'copyright',
  'misinformation',
  'other',
]

export const CONTENT_REPORT_REASON_LABELS: Record<ContentReportReason, string> = {
  spam: '垃圾或广告内容',
  harassment: '骚扰、辱骂或人身攻击',
  hate: '仇恨或歧视言论',
  sexual: '色情或低俗内容',
  violence: '暴力或危险内容',
  misinformation: '虚假或误导信息',
  copyright: '侵权或抄袭内容',
  other: '其他原因',
}

export const CONTENT_REPORT_TARGET_LABELS: Record<ContentReportTargetType, string> = {
  debate_topic: '辩题',
  debate_entry: '论点',
  video: '视频',
  podcast_episode: '播客单集',
  music_album: '专辑',
  music_song: '歌曲',
  music_playlist: '歌单',
}

function authHeaders(token?: string): Record<string, string> {
  return token && token !== 'cookie-session' ? { Authorization: `Bearer ${token}` } : {}
}

export function formatContentReportError(err: unknown, fallback = '提交举报失败，请稍后重试'): string {
  if (err instanceof ApiErrorResponseError) {
    if (err.code === 'content.report_exists' || err.code === 'shortnote.report_exists' || err.status === 409) {
      return '你已经举报过该内容，无需重复提交。'
    }
    if (err.code === 'content.report_own_item' || err.code === 'shortnote.report_own_note') {
      return '不能举报自己发布的内容。'
    }
    if (err.code === 'content.report_note_required') {
      return '选择“其他原因”时请填写具体说明。'
    }
    if (err.code === 'content.report_rate_limited' || err.status === 429) {
      return '提交举报过于频繁，请稍后再试。'
    }
    if (err.status === 401) {
      return '请先登录后再提交举报。'
    }
    return err.message || fallback
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message
  }
  return fallback
}

function unwrapReportPayload(payload: ContentReport | { data?: ContentReport }): ContentReport {
  if (payload && typeof payload === 'object' && 'data' in payload && payload.data) {
    return payload.data
  }
  return payload as ContentReport
}

export async function submitContentReport(payload: CreateContentReportPayload, token?: string): Promise<ContentReport> {
  const res = await apiRequestJson<ContentReport | { data: ContentReport }>(`${useApiUrl()}/reports`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
    body: JSON.stringify(payload),
  })
  return unwrapReportPayload(res)
}

export function submitShortNoteReport(
  shortNoteId: string,
  input: SubmitReportReasonInput,
  token?: string,
): Promise<unknown> {
  return apiRequestJson<unknown>(`${useApiUrl()}/short-notes/${encodeURIComponent(shortNoteId)}/reports`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
    body: JSON.stringify(input),
  })
}

export function listAdminContentReports(params: ListContentReportsParams = {}, token?: string) {
  const query = new URLSearchParams()
  if (params.status) query.set('status', params.status)
  if (params.target_type) query.set('target_type', params.target_type)
  if (params.page) query.set('page', String(params.page))
  if (params.page_size) query.set('page_size', String(params.page_size))
  const suffix = query.toString()
  const url = `${useApiUrl()}/admin/reports${suffix ? `?${suffix}` : ''}`
  return apiRequestEnvelope<ContentReport[], ContentReportPageMeta>(url, {
    headers: authHeaders(token),
  })
}

export async function resolveAdminContentReport(
  reportId: string,
  payload: { decision: ContentReportDecision; resolution_note?: string },
  token?: string,
): Promise<ContentReport> {
  const res = await apiRequestJson<ContentReport | { data: ContentReport }>(
    `${useApiUrl()}/admin/reports/${encodeURIComponent(reportId)}/resolve`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
      body: JSON.stringify(payload),
    },
  )
  return unwrapReportPayload(res)
}
