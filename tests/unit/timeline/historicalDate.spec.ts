import { describe, expect, it } from 'vitest'
import {
  ageAtYear,
  compareTimelineEventsByDate,
  computeYearGanZhi,
  extractEventBoundaryMs,
  formatHistoricalDate,
  formatHistoricalYear,
  historicalDateToMaskState,
  parseHistoricalDateToMs,
  parseMaskedHistoricalDate,
  resolveCategoryMeta,
  yearsBetweenNoZero,
} from '@/utils/historicalDate'

describe('historicalDate utility', () => {
  it('formats BCE and CE years without year 0', () => {
    expect(formatHistoricalYear(-632)).toBe('公元前 632 年')
    expect(formatHistoricalYear(-551, true)).toBe('约 公元前 551 年')
    expect(formatHistoricalYear(220)).toBe('公元 220 年')
    expect(formatHistoricalYear(0)).toBe('—')
  })

  it('computes year distance and age across BCE/CE boundary skipping year 0', () => {
    expect(yearsBetweenNoZero(-1, 1)).toBe(1)
    expect(yearsBetweenNoZero(-697, -632)).toBe(65)
    expect(ageAtYear(-697, -632)).toBe(65)
    expect(ageAtYear(-1, 1)).toBe(1)
  })

  it('computes classical GanZhi sexagenary cycle accurately', () => {
    expect(computeYearGanZhi(-632)).toBe('己丑')
    expect(computeYearGanZhi(-403)).toBe('戊寅')
    expect(computeYearGanZhi(1911)).toBe('辛亥')
  })

  it('parses YYYY/MM/DD mask allowing -- unknown slots and rejecting year 0000', () => {
    const okMonth = parseMaskedHistoricalDate('BCE', '0632/04/--', { calendar_text: '鲁僖公二十八年夏四月' })
    expect(okMonth.error).toBe('')
    expect(okMonth.value).toEqual({
      year: -632,
      month: 4,
      day: null,
      season: '',
      precision: 'month',
      circa: false,
      calendar_text: '鲁僖公二十八年夏四月',
    })
    expect(formatHistoricalDate(okMonth.value)).toBe('公元前 632 年4月（鲁僖公二十八年夏四月）')

    const okYearOnly = parseMaskedHistoricalDate('BCE', '0770/--/--')
    expect(okYearOnly.error).toBe('')
    expect(okYearOnly.value?.year).toBe(-770)
    expect(okYearOnly.value?.month).toBeNull()

    const zeroErr = parseMaskedHistoricalDate('CE', '0000/01/01')
    expect(zeroErr.value).toBeNull()
    expect(zeroErr.error).toContain('公元 0 年')

    const roundTrip = historicalDateToMaskState({ year: -632, month: 4, day: null })
    expect(roundTrip.era).toBe('BCE')
    expect(roundTrip.maskText).toBe('0632/04/--')
  })

  it('resolves fixed categories and legacy Chinese category aliases', () => {
    expect(resolveCategoryMeta('military').label).toBe('军事战争')
    expect(resolveCategoryMeta('历史').key).toBe('politics')
    expect(resolveCategoryMeta('外交').key).toBe('diplomacy')
  })

  it('parses BCE legacy ISO strings and chronological order without year 0 or NaN', () => {
    const bce770 = parseHistoricalDateToMs({ year: -770, iso: '-0770-01-01T00:00:00Z' })
    const bce707Autumn = parseHistoricalDateToMs({ year: -707, season: 'autumn', iso: '-0707-09-01T00:00:00Z' })
    const bce1 = parseHistoricalDateToMs({ year: -1, iso: '-0001-01-01T00:00:00Z' })
    const ce1 = parseHistoricalDateToMs({ year: 1, iso: '0001-01-01T00:00:00Z' })
    const ce42 = parseHistoricalDateToMs({ iso: '0042-05-01T00:00:00Z' })

    expect(Number.isFinite(bce770)).toBe(true)
    expect(Number.isFinite(bce707Autumn)).toBe(true)
    expect(bce770).toBeLessThan(bce707Autumn)
    expect(bce707Autumn).toBeLessThan(bce1)
    expect(bce1).toBeLessThan(ce1)
    expect(ce1).toBeLessThan(ce42)

    // -1 BCE -> +1 CE spans 1 calendar year (366 days in astro year 0), skipping nonexistent year 0.
    expect(Math.round((ce1 - bce1) / (24 * 60 * 60 * 1000))).toBe(366)
    expect(Number.isNaN(parseHistoricalDateToMs({ iso: 'invalid-date' }))).toBe(true)

    const eEarly = { event_date: '-0770-01-01T00:00:00Z', start_year: -770 }
    const eMid = { event_date: '-0707-09-01T00:00:00Z', start_year: -707 }
    const eLate = { event_date: '0220-01-01T00:00:00Z', start_year: 220 }
    expect(extractEventBoundaryMs(eEarly, 'start')).toBe(extractEventBoundaryMs(eEarly, 'end'))
    expect([eLate, eEarly, eMid].sort(compareTimelineEventsByDate)).toEqual([eEarly, eMid, eLate])

    const locEarly = { date: '-0655-01-01T00:00:00Z', start_year: -655 }
    const locLate = { date: '-0632-04-01T00:00:00Z', start_year: -632 }
    expect([locLate, locEarly].sort(compareTimelineEventsByDate)).toEqual([locEarly, locLate])
  })
})
