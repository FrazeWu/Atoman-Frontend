import { describe, expect, it } from 'vitest'
import {
  AXIS_MODE_OPTIONS,
  RELATION_META,
  defaultCustomCalendarConfig,
  previewCustomDate,
  safeHref,
} from '@/utils/timelineCalendar'

describe('timelineCalendar helpers', () => {
  it('supports all four axis modes and all seven relation types', () => {
    expect(AXIS_MODE_OPTIONS.map((o) => o.value)).toEqual([
      'gregorian',
      'datetime',
      'sequence',
      'custom',
    ])
    expect(Object.keys(RELATION_META)).toEqual([
      'causes',
      'triggers',
      'precedes',
      'relates_to',
      'supports',
      'contradicts',
      'responds_to',
    ])
  })

  it('formats custom calendar eras and months with template tokens', () => {
    const cfg = defaultCustomCalendarConfig()
    cfg.eras = [
      { name: '旧纪', end_year: -1, reverse: true },
      { name: '星元', start_year: 1, reverse: false },
    ]
    cfg.months = [
      { name: '春月', days: 20 },
      { name: '夏月', days: 25 },
    ]
    cfg.display_template = '{era}{year}年 {monthName}{day}日 {hour}:{minute}'
    expect(previewCustomDate(cfg, { year: 4, month: 2, day: 10, hour: 8, minute: 5 })).toBe(
      '星元4年 夏月10日 08:05',
    )
    expect(previewCustomDate(cfg, { year: -3 })).toBe('旧纪3年')
  })

  it('blocks unsafe URL schemes and keeps safe links', () => {
    expect(safeHref('https://example.com/a')).toBe('https://example.com/a')
    expect(safeHref('/posts/post/123')).toBe('/posts/post/123')
    expect(safeHref('javascript:alert(1)')).toBe('')
    expect(safeHref('//evil.example/x')).toBe('')
  })
})
