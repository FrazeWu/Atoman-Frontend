import type {
  CalendarConfig,
  TimePoint,
  TimelineAxisMode,
  TimelineLinkKind,
  TimelineNodeKind,
  TimelineRelationType,
  TimelineVisibility,
} from '@/types/timelineBoard'

export const AXIS_MODE_OPTIONS: Array<{ value: TimelineAxisMode; label: string }> = [
  { value: 'gregorian', label: '公历年表' },
  { value: 'datetime', label: '精准时刻' },
  { value: 'sequence', label: '阶段 / 序号' },
  { value: 'custom', label: '自定义历法' },
]

export const VISIBILITY_OPTIONS: Array<{ value: TimelineVisibility; label: string }> = [
  { value: 'private', label: '仅自己' },
  { value: 'unlisted', label: '链接只读' },
  { value: 'public', label: '公开' },
]

export const NODE_KIND_OPTIONS: Array<{ value: TimelineNodeKind; label: string }> = [
  { value: 'event', label: '事件' },
  { value: 'milestone', label: '里程碑' },
  { value: 'span', label: '区间' },
  { value: 'era_band', label: '时期带' },
]

export const RELATION_META: Record<TimelineRelationType, { label: string; color: string; strokeDasharray?: string }> = {
  causes: { label: '因果', color: '#2563eb' },
  triggers: { label: '触发', color: '#dc2626' },
  precedes: { label: '先后', color: '#64748b' },
  relates_to: { label: '相关', color: '#6366f1', strokeDasharray: '5 4' },
  supports: { label: '佐证', color: '#059669' },
  contradicts: { label: '矛盾', color: '#e11d48', strokeDasharray: '5 4' },
  responds_to: { label: '回应', color: '#d97706' },
}

export const RELATION_OPTIONS = (Object.keys(RELATION_META) as TimelineRelationType[]).map((key) => ({
  value: key,
  label: RELATION_META[key].label,
}))

export const LINK_KIND_OPTIONS: Array<{ value: TimelineLinkKind; label: string }> = [
  { value: 'blog_post', label: '博客文章' },
  { value: 'music_album', label: '音乐专辑' },
  { value: 'music_track', label: '歌曲' },
  { value: 'book', label: '书籍' },
  { value: 'movie', label: '影视' },
  { value: 'debate', label: '辩题' },
  { value: 'oracle_entry', label: '甲骨文' },
  { value: 'history_event', label: '纪年事件' },
  { value: 'url', label: '外部链接' },
]

export function linkKindLabel(kind: TimelineLinkKind): string {
  return LINK_KIND_OPTIONS.find((o) => o.value === kind)?.label ?? kind
}

export function axisModeLabel(mode: TimelineAxisMode): string {
  return AXIS_MODE_OPTIONS.find((o) => o.value === mode)?.label ?? mode
}

export function nodeKindLabel(kind: TimelineNodeKind): string {
  return NODE_KIND_OPTIONS.find((o) => o.value === kind)?.label ?? kind
}

export function safeHref(raw?: string): string {
  const s = (raw || '').trim()
  if (!s) return ''
  if (s.startsWith('/') && !s.startsWith('//')) return s
  try {
    const parsed = new URL(s)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return s
  } catch {
    return ''
  }
  return ''
}

export function previewCustomDate(cfg: CalendarConfig, tp: TimePoint): string {
  if (tp.year == null) return ''
  const year = tp.year
  let eraName = ''
  let displayYear = year
  const eras = cfg.eras ?? []
  for (const era of eras) {
    if (era.start_year != null && year < era.start_year) continue
    if (era.end_year != null && year > era.end_year) continue
    eraName = (era.name || era.abbr || '').trim()
    if (era.reverse) {
      displayYear = era.end_year != null ? era.end_year - year + 1 : Math.abs(year)
    } else if (era.start_year != null) {
      displayYear = year - era.start_year + 1
    }
    break
  }
  const months = cfg.months?.length ? cfg.months : [{ name: '1月', days: 30 }]
  const mIdx = tp.month && tp.month >= 1 ? Math.min(tp.month - 1, months.length - 1) : 0
  const monthName = tp.month ? months[mIdx].name : ''
  const hourStr = tp.hour != null && tp.hour >= 0
    ? (cfg.hour_labels?.[tp.hour] ?? String(tp.hour).padStart(2, '0'))
    : ''
  const minStr = tp.minute != null && tp.minute >= 0 ? String(tp.minute).padStart(2, '0') : ''
  const tpl = (tp.month == null && tp.day == null && cfg.short_template?.trim())
    ? cfg.short_template
    : (cfg.display_template?.trim() || '{era}{year}年 {monthName}{day}日')
  return tpl
    .replaceAll('{era}', eraName)
    .replaceAll('{year}', String(displayYear))
    .replaceAll('{monthName}', monthName)
    .replaceAll('{month}', tp.month ? String(tp.month) : '')
    .replaceAll('{day}', tp.day ? String(tp.day) : '')
    .replaceAll('{hour}', hourStr)
    .replaceAll('{minute}', minStr)
    .replaceAll('{second}', tp.second != null ? String(tp.second).padStart(2, '0') : '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function defaultCustomCalendarConfig(): CalendarConfig {
  return {
    name: '自定义历法',
    has_year_zero: false,
    epoch_gregorian_year: null,
    eras: [
      { name: '纪元前', abbr: '前', end_year: -1, reverse: true },
      { name: '纪元', abbr: '纪', start_year: 1, reverse: false },
    ],
    months: Array.from({ length: 12 }, (_, i) => ({ name: `${i + 1}月`, days: 30 })),
    leap_month: null,
    leap_rule: { type: 'none', interval: 4, offset: 0, years: [], target_month_index: 1, extra_days: 1, use_leap_month: false },
    weekdays: ['曜一', '曜二', '曜三', '曜四', '曜五', '曜六', '曜七'],
    weekday_offset: 0,
    hours_per_day: 24,
    minutes_per_hour: 60,
    hour_labels: [],
    display_template: '{era}{year}年 {monthName}{day}日',
    short_template: '{era}{year}年',
  }
}

export const TAG_PALETTE = [
  '#2563eb',
  '#7c3aed',
  '#0d9488',
  '#d97706',
  '#dc2626',
  '#db2777',
  '#475569',
  '#059669',
]
