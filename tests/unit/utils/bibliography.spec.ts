import { describe, expect, it } from 'vitest'
import {
  buildBibliographyInsertPlan,
  formatBibliographyEntry,
  parseBibTeX,
  parsePlainReferences,
} from '@/utils/bibliography'

const sampleBib = `
@article{einstein1905,
  title = {Zur {Elektrodynamik} bewegter K\\"orper},
  author = {Einstein, Albert},
  journal = {Annalen der Physik},
  volume = {322},
  number = {10},
  pages = {891--921},
  year = {1905},
  doi = {10.1002/andp.19053221004}
}

@book{knuth1997,
  author = {Knuth, Donald E.},
  title = {The Art of Computer Programming},
  publisher = {Addison-Wesley},
  address = {Reading},
  year = {1997}
}
`

describe('bibliography', () => {
  it('parses BibTeX entries with nested braces and formats GB/T 7714 and APA citations', () => {
    const entries = parseBibTeX(sampleBib)
    expect(entries).toHaveLength(2)
    expect(entries[0].key).toBe('einstein1905')
    expect(entries[0].authors).toEqual(['Albert Einstein'])
    expect(entries[0].pages).toBe('891-921')

    expect(formatBibliographyEntry(entries[0], 'gbt7714')).toBe(
      'Albert Einstein. Zur Elektrodynamik bewegter Korper[J]. Annalen der Physik, 1905, 322(10): 891-921. https://doi.org/10.1002/andp.19053221004',
    )
    expect(formatBibliographyEntry(entries[1], 'gbt7714')).toBe(
      'Donald E. Knuth. The Art of Computer Programming[M]. Reading: Addison-Wesley, 1997.',
    )
    expect(formatBibliographyEntry(entries[0], 'apa')).toBe(
      'Albert Einstein. (1905). Zur Elektrodynamik bewegter Korper. Annalen der Physik, 322(10), 891-921. https://doi.org/10.1002/andp.19053221004',
    )
  })

  it('parses numbered GB/T 7714 plain text reference lists cleanly', () => {
    const input = [
      '[1] Ambrose Bierce. The Devil’s Dictionary[M]. 1911.',
      '[2] Jimmy Carr. Telling Jokes',
      '    (2009)',
      '[^3]: 已存在的脚注写法',
    ].join('\n')

    const entries = parsePlainReferences(input)
    expect(entries).toHaveLength(3)
    expect(entries[0].raw).toBe('Ambrose Bierce. The Devil’s Dictionary[M]. 1911.')
    expect(entries[1].raw).toBe('Jimmy Carr. Telling Jokes (2009)')
    expect(entries[2].raw).toBe('已存在的脚注写法')
  })

  it('links in-text \\cite{key} and [^key] markers and appends numbered footnote definitions', () => {
    const doc = '前文[^1]，引用\\cite{einstein1905}与[^knuth1997]。\n\n[^1]: 旧注释'
    const plan = buildBibliographyInsertPlan(doc, sampleBib, {
      inputFormat: 'auto',
      style: 'gbt7714',
      cursorFrom: 0,
      cursorTo: 0,
      insertMarkersAtCursor: true,
    })

    expect(plan.items.map((item) => item.number)).toEqual([2, 3])
    expect(plan.replacedTotal).toBe(2)
    expect(plan.insertedCursorMarkers).toBe(false)

    // Apply edits from back to front just like a text buffer.
    let result = doc
    for (const edit of [...plan.changes].sort((a, b) => b.from - a.from)) {
      result = result.slice(0, edit.from) + edit.insert + result.slice(edit.to)
    }

    expect(result).toContain('引用[^2]与[^3]。')
    expect(result).toContain('[^1]: 旧注释\n[^2]: Albert Einstein.')
    expect(result).toContain('\n[^3]: Donald E. Knuth.')
  })

  it('inserts markers at cursor when requested for unlinked plain references', () => {
    const doc = '正文结尾'
    const plan = buildBibliographyInsertPlan(doc, '[1] 来源一\n[2] 来源二', {
      inputFormat: 'gbt7714',
      cursorFrom: doc.length,
      cursorTo: doc.length,
      insertMarkersAtCursor: true,
    })

    expect(plan.insertedCursorMarkers).toBe(true)
    let result = doc
    for (const edit of [...plan.changes].sort((a, b) => b.from - a.from)) {
      result = result.slice(0, edit.from) + edit.insert + result.slice(edit.to)
    }
    expect(result).toBe('正文结尾[^1][^2]\n\n[^1]: 来源一\n[^2]: 来源二')
  })
})
