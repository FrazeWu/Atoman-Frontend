export type ModerationAction = 'uphold' | 'reject' | 'hide' | 'remove' | 'restore'

export interface ModerationQueueItem {
  kind: string
  report_id: string
  target_type: string
  target_id: string
  target_title: string
  target_excerpt: string
  reporter_count: number
  top_reason: string
  first_reported_at: string
  last_reported_at: string
  status: string
  priority: number
  author_id?: string
}

export const MODERATION_KIND_LABELS: Record<string, string> = {
  forum: '论坛',
  comment: '评论',
  blog_post: '文章',
  book: '书籍',
  dm: '私信',
  content: '内容',
  short_note: '短话',
  movie_review: '影评',
  auto_flag: '关键词命中',
}

export const MODERATION_ACTION_LABELS: Record<ModerationAction, string> = {
  uphold: '成立',
  reject: '驳回',
  hide: '隐藏',
  remove: '删除',
  restore: '恢复',
}

// Mirrors what each backend source accepts; anything else is rejected by the server.
const KIND_ACTIONS: Record<string, ModerationAction[]> = {
  forum: ['uphold', 'reject', 'hide'],
  comment: ['uphold', 'reject', 'hide', 'remove'],
  blog_post: ['uphold', 'reject', 'hide', 'remove'],
  book: ['uphold', 'reject'],
  dm: ['uphold', 'reject'],
  content: ['uphold', 'reject'],
  short_note: ['uphold', 'reject', 'hide'],
  movie_review: ['uphold', 'reject'],
  auto_flag: ['uphold', 'reject'],
}

export function actionsForKind(kind: string): ModerationAction[] {
  return KIND_ACTIONS[kind] ?? []
}

// Returns an in-app path to the reported content, or '' when it cannot be derived from the item alone.
export function moderationTargetLink(item: Pick<ModerationQueueItem, 'kind' | 'target_type' | 'target_id'>): string {
  const id = item.target_id
  if (item.kind === 'forum' && item.target_type === 'topic') return `/forum/topic/${id}`
  if (item.kind === 'blog_post') return `/posts/post/${id}`
  if (item.kind === 'auto_flag') {
    if (item.target_type === 'topic') return `/forum/topic/${id}`
    if (item.target_type === 'post') return `/posts/post/${id}`
    if (item.target_type === 'debate_entry') return ''
  }
  if (item.kind === 'content') {
    switch (item.target_type) {
      case 'debate_topic': return `/debate/${id}`
      case 'video': return `/videos/watch/${id}`
      case 'podcast_episode': return `/podcasts/episode/${id}`
      case 'music_album': return `/music/album/${id}`
      case 'music_song': return `/music/song/${id}`
      case 'music_playlist': return `/music/playlist/${id}`
    }
  }
  return ''
}

export function shouldIgnoreShortcut(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el || !el.tagName) return false
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable
}

export type AppealDecision = 'approved' | 'rejected'

export interface ModerationAppealItem {
  kind: string
  appeal_id: string
  target_type: string
  target_id: string
  target_title: string
  target_excerpt: string
  appellant_id: string
  body: string
  status: string
  created_at: string
}

export interface ModerationAppealRecord {
  id: string
  status: 'pending' | 'approved' | 'rejected' | string
  body: string
  review_note?: string
}

export interface ModeratedItem {
  kind: string
  target_type: string
  target_id: string
  title: string
  excerpt: string
  appeal?: ModerationAppealRecord | null
}

export const APPEAL_DECISION_LABELS: Record<AppealDecision, string> = {
  approved: '恢复内容',
  rejected: '维持处置',
}

export function appealStatusLabel(status?: string | null): string {
  if (status === 'pending') return '申诉处理中'
  if (status === 'approved') return '申诉已通过'
  if (status === 'rejected') return '申诉未通过'
  return ''
}

// A new appeal is allowed unless one is still pending.
export function canAppeal(item: Pick<ModeratedItem, 'appeal'>): boolean {
  return !item.appeal || item.appeal.status !== 'pending'
}

export const GUARD_SCOPE_LABELS: Record<string, string> = {
  all: '全部',
  forum: '论坛',
  debate: '辩论',
  short_note: '短话',
  blog: '文章',
  comment: '评论',
  dm: '私信',
}

export const GUARD_LEVEL_LABELS: Record<string, string> = { block: '拦截', review: '待审' }

export interface ContentGuardRule {
  id: string
  pattern: string
  match_type: 'literal' | 'regex'
  level: 'block' | 'review'
  scope: string
  enabled: boolean
  hit_count: number
}

export interface FootprintItem {
  kind: string
  target_type: string
  target_id: string
  title: string
  excerpt: string
  created_at: string
  report_kind?: string
  report_id?: string
}

export interface BatchResult {
  kind: string
  report_id: string
  ok: boolean
  code?: string
  message?: string
}

// Actions every selected item supports; the batch bar only offers these.
export function commonActions(items: Pick<ModerationQueueItem, 'kind'>[]): ModerationAction[] {
  if (!items.length) return []
  const [first, ...rest] = items
  return actionsForKind(first.kind).filter((action) => rest.every((item) => actionsForKind(item.kind).includes(action)))
}

export const SWEEP_WINDOW_MS = 24 * 60 * 60 * 1000

export interface SweepPlan {
  hide: { kind: string; report_id: string }[]
  uphold: { kind: string; report_id: string }[]
}

// Picks the user's last-24h items that have a pending report. Kinds that can hide are hidden;
// the others are marked as upheld because that is all they support.
export function planSweep(items: FootprintItem[], now: number = Date.now()): SweepPlan {
  const plan: SweepPlan = { hide: [], uphold: [] }
  for (const item of items) {
    if (!item.report_kind || !item.report_id) continue
    if (now - new Date(item.created_at).getTime() > SWEEP_WINDOW_MS) continue
    const target = { kind: item.report_kind, report_id: item.report_id }
    if (actionsForKind(item.report_kind).includes('hide')) plan.hide.push(target)
    else if (actionsForKind(item.report_kind).includes('uphold')) plan.uphold.push(target)
  }
  return plan
}

export interface ModerationStats {
  resolved_today: number
  resolved_week: number
  avg_handling_seconds: number | null
  rule_hits_week: number
}

export function formatHandlingTime(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return '暂无'
  if (seconds < 60) return `${Math.round(seconds)} 秒`
  if (seconds < 3600) return `${Math.round(seconds / 60)} 分钟`
  return `${(seconds / 3600).toFixed(1)} 小时`
}
