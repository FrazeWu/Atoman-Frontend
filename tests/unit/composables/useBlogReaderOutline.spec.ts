import { describe, expect, it } from 'vitest'
import { extractBlogOutlineHeadings } from '../../../src/composables/blog/useBlogReaderOutline'

describe('extractBlogOutlineHeadings', () => {
  it('returns empty list when content is missing', () => {
    expect(extractBlogOutlineHeadings('', '标题')).toEqual([])
    expect(extractBlogOutlineHeadings(null, '标题')).toEqual([])
  })

  it('extracts markdown headings up to level 4 and filters duplicate article titles', () => {
    const markdown = [
      '# 追赶型科技巨头的治理张力',
      '## 一、引言',
      '### 1.1 研究背景',
      '#### 细节补充',
      '## 追赶型科技巨头的治理张力',
    ].join('\n')

    expect(extractBlogOutlineHeadings(markdown, '追赶型科技巨头的治理张力')).toEqual([
      { id: '一-引言', level: 2, text: '一、引言' },
      { id: '1-1-研究背景', level: 3, text: '1.1 研究背景' },
      { id: '细节补充', level: 4, text: '细节补充' },
    ])
  })
})
