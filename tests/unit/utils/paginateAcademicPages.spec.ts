import { describe, expect, it } from 'vitest'
import {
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
})
