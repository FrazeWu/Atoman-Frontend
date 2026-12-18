import type { TimelineHistoricalDateInput } from '@/types/timeline'

export type TimelineCategoryKey =
  | 'politics'
  | 'military'
  | 'diplomacy'
  | 'economy'
  | 'culture'
  | 'science'
  | 'society'
  | 'disaster'

export interface TimelineCategoryMeta {
  key: TimelineCategoryKey
  label: string
  color: string
  softBg: string
}

export const TIMELINE_CATEGORIES: TimelineCategoryMeta[] = [
  { key: 'politics', label: '政治制度', color: '#5b4b8a', softBg: '#f3f0fa' },
  { key: 'military', label: '军事战争', color: '#a64438', softBg: '#fdf2f0' },
  { key: 'diplomacy', label: '外交会盟', color: '#b4842a', softBg: '#fdf8ec' },
  { key: 'economy', label: '经济水利', color: '#2f7671', softBg: '#eff8f7' },
  { key: 'culture', label: '文化思想', color: '#7a3e65', softBg: '#faf0f6' },
  { key: 'science', label: '科技历法', color: '#2b5b84', softBg: '#eff5fb' },
  { key: 'society', label: '社会迁徙', color: '#52637a', softBg: '#f3f5f8' },
  { key: 'disaster', label: '自然灾异', color: '#64748b', softBg: '#f5f6f8' },
]

const CATEGORY_MAP = new Map(TIMELINE_CATEGORIES.map((c) => [c.key, c] as const))

export function resolveCategoryMeta(raw?: string): TimelineCategoryMeta {
  const key = (raw || '').trim().toLowerCase()
  if (CATEGORY_MAP.has(key as TimelineCategoryKey)) {
    return CATEGORY_MAP.get(key as TimelineCategoryKey)!
  }
  const byLabel = TIMELINE_CATEGORIES.find((c) => c.label === (raw || '').trim())
  if (byLabel) return byLabel
  const legacyMap: Record<string, TimelineCategoryKey> = {
    政治: 'politics',
    制度: 'politics',
    历史: 'politics',
    军事: 'military',
    战争: 'military',
    外交: 'diplomacy',
    会盟: 'diplomacy',
    经济: 'economy',
    文化: 'culture',
    思想: 'culture',
    科技: 'science',
    历法: 'science',
    社会: 'society',
    自然: 'disaster',
    灾异: 'disaster',
  }
  const matched = legacyMap[(raw || '').trim()]
  return matched ? CATEGORY_MAP.get(matched)! : CATEGORY_MAP.get('politics')!
}

export const SEASON_OPTIONS = [
  { value: '', label: '不限季候' },
  { value: 'spring', label: '春' },
  { value: 'summer', label: '夏' },
  { value: 'autumn', label: '秋' },
  { value: 'winter', label: '冬' },
]

export function seasonLabel(raw?: string): string {
  switch ((raw || '').trim()) {
    case 'spring':
    case '春':
      return '春'
    case 'summer':
    case '夏':
      return '夏'
    case 'autumn':
    case '秋':
      return '秋'
    case 'winter':
    case '冬':
      return '冬'
    default:
      return ''
  }
}

export function formatHistoricalYear(year: number, circa = false): string {
  if (!Number.isFinite(year) || year === 0) return '—'
  const prefix = circa ? '约 ' : ''
  return year < 0 ? `${prefix}公元前 ${Math.abs(Math.trunc(year))} 年` : `${prefix}公元 ${Math.trunc(year)} 年`
}

export function formatHistoricalDate(input?: Partial<TimelineHistoricalDateInput> | null, fallbackISO?: string): string {
  if (input && typeof input.year === 'number' && input.year !== 0) {
    let text = formatHistoricalYear(input.year, Boolean(input.circa))
    const season = seasonLabel(input.season)
    if (input.month && input.month >= 1 && input.month <= 12) {
      text += `${input.month}月`
      if (input.day && input.day >= 1 && input.day <= 31) {
        text += `${input.day}日`
      }
    } else if (season) {
      text += season
    }
    if (input.calendar_text?.trim()) {
      text += `（${input.calendar_text.trim()}）`
    }
    return text
  }
  if (!fallbackISO) return '—'
  const parsed = parseLegacyISOToHistorical(fallbackISO)
  if (!parsed) return fallbackISO
  return formatHistoricalDate(parsed)
}

export function extractEventDisplayDate(event: {
  date_display?: string
  start_year?: number
  start_month?: number | null
  start_day?: number | null
  start_season?: string
  start_circa?: boolean
  start_calendar_text?: string
  event_date: string
}): string {
  if (event.date_display) return event.date_display
  if (typeof event.start_year === 'number' && event.start_year !== 0) {
    return formatHistoricalDate({
      year: event.start_year,
      month: event.start_month ?? undefined,
      day: event.start_day ?? undefined,
      season: event.start_season,
      circa: event.start_circa,
      calendar_text: event.start_calendar_text,
    })
  }
  return formatHistoricalDate(undefined, event.event_date)
}

export function extractEventYear(event: { start_year?: number; event_date: string }): number | null {
  if (typeof event.start_year === 'number' && event.start_year !== 0) return event.start_year
  const parsed = parseLegacyISOToHistorical(event.event_date)
  return parsed?.year ?? null
}

/**
 * Astronomical-free chronological year distance (no year 0 between -1 and 1).
 */
export function yearsBetweenNoZero(fromYear: number, toYear: number): number {
  if (fromYear === 0 || toYear === 0) return 0
  let diff = toYear - fromYear
  if (fromYear < 0 && toYear > 0) diff -= 1
  if (fromYear > 0 && toYear < 0) diff += 1
  return diff
}

export function ageAtYear(birthYear?: number | null, targetYear?: number | null): number | null {
  if (!birthYear || !targetYear || birthYear === 0 || targetYear === 0) return null
  const age = yearsBetweenNoZero(birthYear, targetYear)
  if (age < 0 || age > 120) return null
  return age
}

const HEAVENLY_STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸']
const EARTHLY_BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥']

export function computeYearGanZhi(year: number): string {
  if (!Number.isFinite(year) || year === 0) return ''
  // Astronomical year matches: BCE N -> 1 - N
  const astroYear = year < 0 ? year + 1 : year
  const offset = (((astroYear - 4) % 60) + 60) % 60
  return `${HEAVENLY_STEMS[offset % 10]}${EARTHLY_BRANCHES[offset % 12]}`
}

export function parseLegacyISOToHistorical(iso?: string | null): TimelineHistoricalDateInput | null {
  if (!iso) return null
  const trimmed = iso.trim()
  if (!trimmed) return null
  const match = /^(-?\d{1,4})(?:[-/](\d{1,2}|--))?(?:[-/](\d{1,2}|--))?/.exec(trimmed)
  if (!match) return null
  const year = Number.parseInt(match[1], 10)
  if (!Number.isFinite(year) || year === 0) return null
  const month = match[2] && match[2] !== '--' && match[2] !== '00' ? Number.parseInt(match[2], 10) : null
  const day = match[3] && match[3] !== '--' && match[3] !== '00' ? Number.parseInt(match[3], 10) : null
  let precision: TimelineHistoricalDateInput['precision'] = 'year'
  if (month && day) precision = 'day'
  else if (month) precision = 'month'
  return {
    year,
    month: month && month >= 1 && month <= 12 ? month : null,
    day: day && day >= 1 && day <= 31 ? day : null,
    precision,
  }
}

export interface MaskedHistoricalDateState {
  era: 'BCE' | 'CE'
  maskText: string // YYYY/MM/DD supporting '--'
  circa: boolean
  season: string
  calendar_text: string
}

export function historicalDateToMaskState(input?: TimelineHistoricalDateInput | null): MaskedHistoricalDateState {
  if (!input || !input.year) {
    return { era: 'BCE', maskText: '----/--/--', circa: false, season: '', calendar_text: '' }
  }
  const era: 'BCE' | 'CE' = input.year < 0 ? 'BCE' : 'CE'
  const absY = String(Math.abs(input.year)).padStart(4, '0')
  const mm = input.month && input.month >= 1 && input.month <= 12 ? String(input.month).padStart(2, '0') : '--'
  const dd = input.day && input.day >= 1 && input.day <= 31 ? String(input.day).padStart(2, '0') : '--'
  return {
    era,
    maskText: `${absY}/${mm}/${dd}`,
    circa: Boolean(input.circa),
    season: input.season || '',
    calendar_text: input.calendar_text || '',
  }
}

export function parseMaskedHistoricalDate(
  era: 'BCE' | 'CE',
  maskText: string,
  extra?: { circa?: boolean; season?: string; calendar_text?: string },
): { value: TimelineHistoricalDateInput | null; error: string } {
  const cleaned = maskText.trim().replace(/-/g, (m) => m)
  if (!cleaned || cleaned === '----/--/--') {
    return { value: null, error: '' }
  }
  const match = /^(\d{1,4})(?:\/(\d{1,2}|--))?(?:\/(\d{1,2}|--))?$/.exec(cleaned)
  if (!match) {
    return { value: null, error: '请按 年/月/日 格式输入，不详可填 --（如 0632/04/--）' }
  }
  const absYear = Number.parseInt(match[1], 10)
  if (absYear === 0) {
    return { value: null, error: '历史上不存在公元 0 年，公元前 1 年后紧接公元 1 年' }
  }
  if (absYear < 1 || absYear > 9999) {
    return { value: null, error: '年份须在 1 到 9999 之间' }
  }
  const month = match[2] && match[2] !== '--' ? Number.parseInt(match[2], 10) : null
  if (month !== null && (month < 1 || month > 12)) {
    return { value: null, error: '月份须在 01 到 12 之间，不详请填 --' }
  }
  const day = match[3] && match[3] !== '--' ? Number.parseInt(match[3], 10) : null
  if (day !== null && !month) {
    return { value: null, error: '填写日期前请先明确月份，或将日数保留为 --' }
  }
  if (day !== null && (day < 1 || day > 31)) {
    return { value: null, error: '日期须在 01 到 31 之间，不详请填 --' }
  }
  const signedYear = era === 'BCE' ? -absYear : absYear
  const season = extra?.season?.trim() || ''
  let precision = 'year'
  if (month && day) precision = 'day'
  else if (month) precision = 'month'
  else if (season) precision = 'season'

  return {
    value: {
      year: signedYear,
      month,
      day,
      season,
      precision,
      circa: Boolean(extra?.circa),
      calendar_text: extra?.calendar_text?.trim() || '',
    },
    error: '',
  }
}

export function historicalDateToLegacyISO(input?: TimelineHistoricalDateInput | null): string {
  if (!input || !input.year || input.year === 0) return ''
  const absY = String(Math.abs(input.year)).padStart(4, '0')
  const sign = input.year < 0 ? '-' : ''
  const mm = String(input.month || 1).padStart(2, '0')
  const dd = String(input.day || 1).padStart(2, '0')
  return `${sign}${absY}-${mm}-${dd}T00:00:00Z`
}

const SEASON_DEFAULT_MONTH: Record<string, number> = {
  spring: 3,
  春: 3,
  summer: 6,
  夏: 6,
  autumn: 9,
  fall: 9,
  秋: 9,
  winter: 12,
  冬: 12,
}

export interface HistoricalTimestampFields {
  year?: number | null
  month?: number | null
  day?: number | null
  season?: string | null
  iso?: string | null
}

/**
 * Parse historical BCE/CE date fields or ISO strings into UTC milliseconds.
 * Maps BCE historical years to astronomical years (BCE 1 -> astro 0) so
 * chronological ordering and spans skip nonexistent year 0.
 */
export function parseHistoricalDateToMs(input?: HistoricalTimestampFields | null): number {
  if (!input) return Number.NaN

  const trimmedIso = input.iso?.trim() || ''
  let year = typeof input.year === 'number' && Number.isFinite(input.year) && input.year !== 0
    ? Math.trunc(input.year)
    : null
  let month = typeof input.month === 'number' && Number.isFinite(input.month) && input.month >= 1 && input.month <= 12
    ? Math.trunc(input.month)
    : null
  let day = typeof input.day === 'number' && Number.isFinite(input.day) && input.day >= 1 && input.day <= 31
    ? Math.trunc(input.day)
    : null
  let hour = 0
  let minute = 0
  let second = 0
  let ms = 0

  if (trimmedIso) {
    const isoMatch = /^(-?\d{1,6})(?:[-/](\d{1,2}|--))?(?:[-/](\d{1,2}|--))?(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?/.exec(trimmedIso)
    if (isoMatch) {
      const isoYear = Number.parseInt(isoMatch[1], 10)
      if (year === null && Number.isFinite(isoYear) && isoYear !== 0) year = isoYear

      // Preserve timezone offsets and exact native timestamps for modern CE ISO strings.
      if (
        !trimmedIso.startsWith('-') &&
        isoYear >= 100 &&
        month === null &&
        day === null &&
        (input.year == null || year === isoYear)
      ) {
        const nativeMs = Date.parse(trimmedIso)
        if (Number.isFinite(nativeMs)) return nativeMs
      }

      if (month === null && isoMatch[2] && isoMatch[2] !== '--' && isoMatch[2] !== '00') {
        const parsedMonth = Number.parseInt(isoMatch[2], 10)
        if (parsedMonth >= 1 && parsedMonth <= 12) month = parsedMonth
      }
      if (day === null && isoMatch[3] && isoMatch[3] !== '--' && isoMatch[3] !== '00') {
        const parsedDay = Number.parseInt(isoMatch[3], 10)
        if (parsedDay >= 1 && parsedDay <= 31) day = parsedDay
      }
      if (isoMatch[4] !== undefined) {
        hour = Number.parseInt(isoMatch[4], 10) || 0
        minute = Number.parseInt(isoMatch[5] || '0', 10) || 0
        second = Number.parseInt(isoMatch[6] || '0', 10) || 0
        ms = Number.parseInt((isoMatch[7] || '0').padEnd(3, '0'), 10) || 0
      }
    } else if (year === null) {
      const nativeMs = Date.parse(trimmedIso)
      if (Number.isFinite(nativeMs)) return nativeMs
    }
  }

  if (year === null) return Number.NaN
  if (month === null && input.season) {
    month = SEASON_DEFAULT_MONTH[input.season.trim().toLowerCase()] ?? SEASON_DEFAULT_MONTH[input.season.trim()] ?? null
  }

  const astroYear = year < 0 ? year + 1 : year
  const d = new Date(0)
  d.setUTCFullYear(astroYear, (month ?? 1) - 1, day ?? 1)
  d.setUTCHours(hour, minute, second, ms)
  return d.getTime()
}

export interface TimelineEventTimestampLike {
  event_date?: string
  date?: string
  end_date?: string
  start_year?: number
  start_month?: number | null
  start_day?: number | null
  start_season?: string
  start_sort_key?: number
  end_year?: number | null
  end_month?: number | null
  end_day?: number | null
  end_season?: string
}

export function extractEventBoundaryMs(event: TimelineEventTimestampLike, boundary: 'start' | 'end'): number {
  const startMs = parseHistoricalDateToMs({
    year: event.start_year,
    month: event.start_month,
    day: event.start_day,
    season: event.start_season,
    iso: event.event_date ?? event.date,
  })
  if (boundary === 'start') return startMs

  const hasEnd = Boolean(event.end_date?.trim()) || (typeof event.end_year === 'number' && event.end_year !== 0)
  if (!hasEnd) return startMs

  const endMs = parseHistoricalDateToMs({
    year: event.end_year,
    month: event.end_month,
    day: event.end_day,
    season: event.end_season,
    iso: event.end_date,
  })
  return Number.isFinite(endMs) ? endMs : startMs
}

export function compareTimelineEventsByDate(a: TimelineEventTimestampLike, b: TimelineEventTimestampLike): number {
  const aMs = extractEventBoundaryMs(a, 'start')
  const bMs = extractEventBoundaryMs(b, 'start')
  if (Number.isFinite(aMs) && Number.isFinite(bMs)) return aMs - bMs
  if (Number.isFinite(aMs)) return -1
  if (Number.isFinite(bMs)) return 1
  return (a.start_sort_key ?? 0) - (b.start_sort_key ?? 0)
}
