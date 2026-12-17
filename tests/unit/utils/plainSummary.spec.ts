import { describe, expect, it } from 'vitest'
import { sanitizeCardSummary } from '@/utils/plainSummary'

describe('sanitizeCardSummary', () => {
  it('strips custom directives, footnotes, table syntax, and decodes HTML entities', () => {
    const raw = '引言[^1] :::music{id="abc"}::: | A | B |\n|---|---|\nFoo &amp; Bar **bold** [link](https://example.com)'
    expect(sanitizeCardSummary(raw)).toBe('引言 A B Foo & Bar bold link')
  })

  it('handles empty and nullish inputs safely', () => {
    expect(sanitizeCardSummary('')).toBe('')
    expect(sanitizeCardSummary(null)).toBe('')
    expect(sanitizeCardSummary(undefined)).toBe('')
  })
})
