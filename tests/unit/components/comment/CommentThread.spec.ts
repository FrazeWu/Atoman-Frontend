import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

// @ts-expect-error Vitest resolves the src alias outside tsconfig's src-only include.
import type { CommentDTO } from '@/api/comments'
// @ts-expect-error Vitest resolves Vue SFC imports through Vite, outside tsconfig's src-only include.
import CommentThread from '@/components/comment/CommentThread.vue'

function makeComment(overrides: Partial<CommentDTO> = {}): CommentDTO {
  return {
    id: 'root-1',
    author_id: 'user-1',
    author: {
      id: 'user-1',
      username: 'linge',
      display_name: '林歌',
      avatar_url: '',
    },
    root_id: null,
    reply_to_id: null,
    reply_to_author: null,
    floor_number: 1,
    content: '主楼评论',
    rendered_html: '<p>主楼评论</p>',
    status: 'active',
    edited_at: null,
    like_count: 10,
    reply_count: 0,
    hot_score: 0,
    created_at: '2026-01-01T00:00:00Z',
    marked: false,
    liked: false,
    mentions: [],
    references: [],
    attachments: [],
    time_anchors: [],
    replies: [],
    ...overrides,
  }
}

describe('CommentThread', () => {
  it('默认展示 2 条子回复，点击 1px 竖线可折叠并重新展开分支', async () => {
    const replies = ['r1', 'r2', 'r3'].map((id, idx) => makeComment({
      id,
      root_id: 'root-1',
      author_id: `u-${idx}`,
      author: { id: `u-${idx}`, username: `u${idx}`, display_name: `读者${idx + 1}`, avatar_url: '' },
      content: `子回复 ${idx + 1}`,
      rendered_html: `<p>子回复 ${idx + 1}</p>`,
      floor_number: 0,
    }))
    const wrapper = mount(CommentThread, {
      props: {
        root: makeComment({ reply_count: 5, replies }),
        authenticated: true,
        currentUserId: 'me',
      },
      global: { stubs: { PAvatar: true, UserSummaryCard: true, PReferenceMenu: true } },
    })

    expect(wrapper.findAll('[data-comment-depth="1"]')).toHaveLength(2)
    expect(wrapper.get('[data-test="expand-replies"]').text()).toContain('展开全部 5 条回复')

    await wrapper.get('[data-test="collapse-branch"]').trigger('click')
    expect(wrapper.findAll('[data-comment-depth="1"]')).toHaveLength(0)
    expect(wrapper.get('[data-test="expand-branch"]').text()).toContain('展开 5 条回复')

    await wrapper.get('[data-test="expand-branch"]').trigger('click')
    expect(wrapper.findAll('[data-comment-depth="1"]')).toHaveLength(2)
  })

  it('点击子回复的回复按钮时，将输入框紧贴挂载在该子回复下方', async () => {
    const r1 = makeComment({
      id: 'r1',
      root_id: 'root-1',
      author_id: 'u-1',
      author: { id: 'u-1', username: 'nanyu', display_name: '南屿', avatar_url: '' },
      content: '第一条回复',
      rendered_html: '<p>第一条回复</p>',
      floor_number: 0,
    })
    const r2 = makeComment({
      id: 'r2',
      root_id: 'root-1',
      author_id: 'u-2',
      author: { id: 'u-2', username: 'baichuan', display_name: '白川', avatar_url: '' },
      content: '第二条回复',
      rendered_html: '<p>第二条回复</p>',
      floor_number: 0,
    })
    const wrapper = mount(CommentThread, {
      props: {
        root: makeComment({ reply_count: 2, replies: [r1, r2] }),
        authenticated: true,
        currentUserId: 'me',
      },
      global: { stubs: { PAvatar: true, UserSummaryCard: true, PReferenceMenu: true } },
    })

    await wrapper.get('#comment-r1 [data-test="reply-comment"]').trigger('click')
    expect(wrapper.find('#comment-r1 .comment-composer').exists()).toBe(true)
    expect(wrapper.find('#comment-r2 .comment-composer').exists()).toBe(false)
    expect(wrapper.get('#comment-r1 .comment-composer').text()).toContain('回复 @南屿')
  })

  it('已展开超过 2 条回复时提供收起回复入口', async () => {
    const replies = ['r1', 'r2', 'r3'].map((id, idx) => makeComment({
      id,
      root_id: 'root-1',
      content: `子回复 ${idx + 1}`,
      rendered_html: `<p>子回复 ${idx + 1}</p>`,
      floor_number: 0,
    }))
    const wrapper = mount(CommentThread, {
      props: {
        root: makeComment({ reply_count: 3, replies }),
        expanded: true,
        authenticated: true,
        currentUserId: 'me',
      },
      global: { stubs: { PAvatar: true, UserSummaryCard: true, PReferenceMenu: true } },
    })

    expect(wrapper.findAll('[data-comment-depth="1"]')).toHaveLength(3)
    await wrapper.get('[data-test="collapse-replies"]').trigger('click')
    expect(wrapper.findAll('[data-comment-depth="1"]')).toHaveLength(0)
  })

  it('菜单展开时解除 content-visibility 裁剪', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/components/comment/CommentThread.vue'), 'utf8')
    expect(source).toMatch(/\.comment-thread:has\(\.comment-item__menu\)\s*\{[^}]*content-visibility:\s*visible;/s)
  })
})
