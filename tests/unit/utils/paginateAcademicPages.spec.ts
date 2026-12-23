import { describe, expect, it } from 'vitest'
import {
  extractAcademicBlocks,
  paginateAcademicContentFallback,
  paginateBlocksByHeight,
  type MeasuredAcademicBlock,
} from '@/utils/paginateAcademicPages'

const block = (
  html: string,
  height: number,
  options: Partial<MeasuredAcademicBlock> = {},
): MeasuredAcademicBlock => ({
  html,
  height,
  marginTop: 0,
  marginBottom: 0,
  isHeading: false,
  ...options,
})

describe('paginateAcademicPages', () => {
  it('fills left column before right column, then opens a new page', () => {
    const pages = paginateBlocksByHeight(
      [
        block('<p>1</p>', 100),
        block('<p>2</p>', 100),
        block('<p>3</p>', 100),
        block('<p>4</p>', 100),
        block('<p>5</p>', 100),
      ],
      { firstPageColHeight: 220, otherPageColHeight: 220 },
    )

    expect(pages).toEqual([
      { leftHtml: '<p>1</p><p>2</p>', rightHtml: '<p>3</p><p>4</p>' },
      { leftHtml: '<p>5</p>', rightHtml: '' },
    ])
  })

  it('pushes an orphaned heading to the next column with its following block', () => {
    const pages = paginateBlocksByHeight(
      [
        block('<p>intro</p>', 140),
        block('<h2>Section</h2>', 40, { isHeading: true }),
        block('<p>body</p>', 80),
      ],
      { firstPageColHeight: 220, otherPageColHeight: 220 },
    )

    expect(pages).toEqual([
      { leftHtml: '<p>intro</p>', rightHtml: '<h2>Section</h2><p>body</p>' },
    ])
  })

  it('never loops on a single block taller than the column height', () => {
    const pages = paginateBlocksByHeight(
      [block('<pre>huge</pre>', 900), block('<p>after</p>', 80)],
      { firstPageColHeight: 200, otherPageColHeight: 200 },
    )

    expect(pages).toEqual([
      { leftHtml: '<pre>huge</pre>', rightHtml: '<p>after</p>' },
    ])
  })

  it('falls back cleanly to character-based blocks in non-layout environments', () => {
    const pages = paginateAcademicContentFallback('<p>短文</p>', 900)
    expect(pages).toEqual([{ leftHtml: '<p>短文</p>', rightHtml: '' }])
  })

  it('splits large footnote sections into numbered seamless blocks and skips hidden dividers', () => {
    const items = Array.from({ length: 4 }, (_, i) => `<li id="footnote-${i + 1}"><p>注释 ${i + 1}</p></li>`).join('')
    const html = `<div data-atoman-sanitize-root="true"><p>正文</p><hr data-footnotes=""><section class="footnotes" data-footnotes=""><h2 id="footnote-label" class="sr-only">注释</h2><ol>${items}</ol></section></div>`
    const blocks = extractAcademicBlocks(html)

    expect(blocks).toHaveLength(5)
    expect(blocks[0]).toBe('<p>正文</p>')
    expect(blocks[1]).toContain('footnote-fragment--first')
    expect(blocks[1]).toContain('footnote-label')
    expect(blocks[1]).toContain('<ol start="1">')
    expect(blocks[1]).toContain('id="footnote-1"')
    expect(blocks[2]).toContain('footnote-fragment--cont')
    expect(blocks[2]).not.toContain('footnote-label')
    expect(blocks[2]).toContain('<ol start="2">')
    expect(blocks[4]).toContain('<ol start="4">')
    expect(blocks.some((b) => b.includes('<hr'))).toBe(false)

    const pages = paginateBlocksByHeight(
      blocks.map((b) => block(b, 110)),
      { firstPageColHeight: 230, otherPageColHeight: 230 },
    )
    expect(pages).toHaveLength(2)
    expect(pages[0].leftHtml).toContain('id="footnote-1"')
    expect(pages[0].rightHtml).toContain('id="footnote-2"')
    expect(pages[0].rightHtml).toContain('id="footnote-3"')
    expect(pages[1].leftHtml).toContain('id="footnote-4"')
  })

  it('splits multi-item lists into numbered fragments preserving order', () => {
    const html = '<ol start="3"><li>a</li><li>b</li><li>c</li></ol>'
    const blocks = extractAcademicBlocks(html)

    expect(blocks).toHaveLength(3)
    expect(blocks[0]).toContain('start="3"')
    expect(blocks[0]).toContain('academic-list-fragment--first')
    expect(blocks[1]).toContain('start="4"')
    expect(blocks[1]).toContain('academic-list-fragment--mid')
    expect(blocks[2]).toContain('start="5"')
    expect(blocks[2]).toContain('academic-list-fragment--last')
  })
})
