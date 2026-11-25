import { describe, expect, it } from 'vitest'
import {
  ageAtYear,
  computeYearGanZhi,
  formatHistoricalDate,
  formatHistoricalYear,
  historicalDateToMaskState,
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
})
