import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
// @ts-expect-error Vitest resolves Vue SFCs through Vite; this test is outside the Vue TS project.
import ShortNoteCard from '@/components/shortnote/ShortNoteCard.vue'
// @ts-expect-error Vitest resolves the alias through Vite; this test is outside the Vue TS project.
import type { ShortNote } from '@/types'
import { useShortNoteSync } from '@/composables/blog/useShortNoteSync'
import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>()
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  }
})

const CommentSideSheetStub = {
  name: 'CommentSideSheet',
  props: ['show', 'target', 'partialAnchor'],
  template: '<aside v-if="show" data-test="short-note-comment-sheet" />',
}

const InteractionActionsStub = {
  name: 'PInteractionActions',
  props: ['liked', 'likeCount', 'disliked', 'dislikeCount'],
  emits: ['like-change', 'dislike-change'],
  template: '<button data-test="short-note-votes" @click="$emit(\'dislike-change\', true)" />',
}

describe('ShortNoteCard', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  const mockNote: ShortNote = {
    id: 'note-test-1',
    user_id: 'user-1',
    content: '这是一条灵感短笺测试内容',
    created_at: new Date().toISOString(),
    media: [],
    likes_count: 5,
    dislikes_count: 2,
    vote_score: 3,
    comments_count: 1,
    liked: false,
  }

  it('首行显示一位小数的点赞率与赞踩总数', () => {
    const wrapper = mount(ShortNoteCard, {
      props: { note: mockNote },
      global: {
        plugins: [createPinia()],
        stubs: { RouterLink: true, CommentSideSheet: CommentSideSheetStub, PImageLightbox: true },
      },
    })

    const headerStats = wrapper.findAll('.sticky-stat').map((stat) => stat.text())
    expect(headerStats).toEqual(['71.4(7)'])
  })

  it('使用赞踩组件，并在点踩后同步服务端投票结果', async () => {
    const pinia = createPinia()
    const authStore = useAuthStore(pinia)
    authStore.token = 'token'
    authStore.user = { uuid: 'reader-1', username: 'reader', role: 'user' } as never
    authStore.isAuthenticated = true
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      data: { likes_count: 4, dislikes_count: 3, viewer_vote: 'down' },
    }), { status: 200 }))
    const wrapper = mount(ShortNoteCard, {
      props: { note: mockNote },
      global: {
        plugins: [pinia],
        stubs: { RouterLink: true, CommentSideSheet: CommentSideSheetStub, PImageLightbox: true, PInteractionActions: InteractionActionsStub },
      },
    })

    const actions = wrapper.getComponent(InteractionActionsStub)
    expect(actions.props()).toMatchObject({ liked: false, likeCount: 5, disliked: false, dislikeCount: 2 })

    await wrapper.get('[data-test="short-note-votes"]').trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/short-notes/note-test-1/vote',
      expect.objectContaining({ method: 'PUT', body: JSON.stringify({ direction: 'down' }) }),
    )
    expect(actions.props()).toMatchObject({ liked: false, likeCount: 4, disliked: true, dislikeCount: 3 })
    expect(wrapper.get('.sticky-stat').text()).toBe('57.1(7)')
  })

  it('投票失败时显示可重试提示而不是产生未处理错误', async () => {
    const pinia = createPinia()
    const authStore = useAuthStore(pinia)
    authStore.token = 'token'
    authStore.user = { uuid: 'reader-1', username: 'reader', role: 'user' } as never
    authStore.isAuthenticated = true
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network down'))
    const wrapper = mount(ShortNoteCard, {
      props: { note: mockNote },
      global: {
        plugins: [pinia],
        stubs: { RouterLink: true, CommentSideSheet: CommentSideSheetStub, PImageLightbox: true, PInteractionActions: InteractionActionsStub },
      },
    })

    await wrapper.get('[data-test="short-note-votes"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain('投票失败')
  })

  it('正文区域支持键盘打开讨论', async () => {
    const wrapper = mount(ShortNoteCard, {
      props: { note: mockNote },
      global: {
        plugins: [createPinia()],
        stubs: { RouterLink: true, CommentSideSheet: CommentSideSheetStub, PImageLightbox: true },
      },
    })

    const body = wrapper.get('.sticky-memo-body')
    expect(body.attributes('role')).toBe('button')
    expect(body.attributes('tabindex')).toBe('0')

    await body.trigger('keydown.enter')

    const commentSheet = wrapper.getComponent(CommentSideSheetStub)
    expect(commentSheet.props('show')).toBe(true)
    expect(wrapper.find('[data-test="short-note-comment-sheet"]').exists()).toBe(true)
  })

  it('未读时初始渲染，光标扫过 (mouseenter) 时自动标记为已读', async () => {
    const pinia = createPinia()
    const wrapper = mount(ShortNoteCard, {
      props: {
        note: mockNote,
      },
      global: {
        plugins: [pinia],
        stubs: {
          RouterLink: {
            props: ['to'],
            template: '<a :href="to"><slot /></a>',
          },
          CommentSideSheet: CommentSideSheetStub,
          PImageLightbox: true,
        },
      },
    })

    const article = wrapper.get('article.sticky-memo-card')
    // 初始状态下未读
    expect(article.classes()).not.toContain('is-read')

    // 模拟光标扫过 (mouseenter)
    await article.trigger('mouseenter')

    // 扫过后变为已读
    expect(article.classes()).toContain('is-read')
  })

  it('点击未读短笺后同步服务端已读状态', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const authStore = useAuthStore(pinia)
    authStore.token = 'token'
    authStore.isAuthenticated = true
    const markItemsRead = vi.spyOn(useFeedStore(pinia), 'markItemsRead').mockResolvedValue(true)
    const note = { ...mockNote, id: 'note-click-1' }
    const wrapper = mount(ShortNoteCard, {
      props: { note },
      global: {
        plugins: [pinia],
        stubs: { RouterLink: true, CommentSideSheet: CommentSideSheetStub, PImageLightbox: true },
      },
    })

    await wrapper.get('.sticky-memo-body').trigger('click')
    await flushPromises()

    expect(markItemsRead).toHaveBeenCalledWith([], ['note-click-1'])
  })

  it('旧的本地已读标记仍会补写服务端状态', async () => {
    useShortNoteSync().markNoteAsRead('note-legacy-1')
    const pinia = createPinia()
    setActivePinia(pinia)
    const authStore = useAuthStore(pinia)
    authStore.token = 'token'
    authStore.isAuthenticated = true
    const markItemsRead = vi.spyOn(useFeedStore(pinia), 'markItemsRead').mockResolvedValue(true)
    const wrapper = mount(ShortNoteCard, {
      props: { note: { ...mockNote, id: 'note-legacy-1' }, isRead: false },
      global: {
        plugins: [pinia],
        stubs: { RouterLink: true, CommentSideSheet: CommentSideSheetStub, PImageLightbox: true },
      },
    })

    await wrapper.get('.sticky-memo-body').trigger('click')
    await flushPromises()

    expect(markItemsRead).toHaveBeenCalledWith([], ['note-legacy-1'])
  })

  it('挂载时自动迁移旧的本地已读标记', async () => {
    useShortNoteSync().markNoteAsRead('note-legacy-mount')
    const pinia = createPinia()
    setActivePinia(pinia)
    const authStore = useAuthStore(pinia)
    authStore.token = 'token'
    authStore.isAuthenticated = true
    const markItemsRead = vi.spyOn(useFeedStore(pinia), 'markItemsRead').mockResolvedValue(true)
    mount(ShortNoteCard, {
      props: { note: { ...mockNote, id: 'note-legacy-mount' }, isRead: false },
      global: {
        plugins: [pinia],
        stubs: { RouterLink: true, CommentSideSheet: CommentSideSheetStub, PImageLightbox: true },
      },
    })

    await flushPromises()

    expect(markItemsRead).toHaveBeenCalledWith([], ['note-legacy-mount'])
  })

  it('当存在视听附件时渲染 MediaAttachmentCard，点击附件不触发展开讨论', async () => {
    const pinia = createPinia()
    const noteWithMedia: ShortNote = {
      ...mockNote,
      id: 'note-with-media',
      media_attachment: {
        type: 'song',
        id: 'song-123',
        title: '测试音乐',
        subtitle: '测试歌手',
      },
    }

    const wrapper = mount(ShortNoteCard, {
      props: { note: noteWithMedia },
      global: {
        plugins: [pinia],
        stubs: { RouterLink: true, CommentSideSheet: CommentSideSheetStub, PImageLightbox: true },
      },
    })

    const attachmentCard = wrapper.find('.sticky-media-attachment')
    expect(attachmentCard.exists()).toBe(true)
    expect(attachmentCard.text()).toContain('测试音乐')

    // 点击媒体附件
    await attachmentCard.trigger('click')
    await flushPromises()

    // 验证未展开讨论侧边栏
    const commentSheet = wrapper.findComponent(CommentSideSheetStub)
    expect(commentSheet.props('show')).toBe(false)
    expect(wrapper.find('[data-test="short-note-comment-sheet"]').exists()).toBe(false)
  })

  it('渲染正文中内联引用链接与底部统一引用卡片且点击不展开讨论', async () => {
    const pinia = createPinia()
    const content = '很有启发的观点 @article:01900000-0000-7000-8000-000000000111 值得深入'
    const token = '@article:01900000-0000-7000-8000-000000000111'
    const start = Array.from(content.slice(0, content.indexOf(token))).length
    const noteWithRefs: ShortNote = {
      ...mockNote,
      id: 'note-with-refs',
      content,
      references: [
        {
          kind: 'resource',
          target_type: 'article',
          target_id: '01900000-0000-7000-8000-000000000111',
          field: 'content',
          start,
          end: start + Array.from(token).length,
          label: '核心算法演进',
          excerpt: '拆解阶段一到阶段三的设计权衡',
          source_name: '系统观察',
          published_at: '2026-11-19T10:00:00Z',
          module: 'feed',
          path: '/item/01900000-0000-7000-8000-000000000111',
          available: true,
        },
      ],
    }

    const wrapper = mount(ShortNoteCard, {
      props: { note: noteWithRefs },
      global: {
        plugins: [pinia],
        stubs: { RouterLink: true, CommentSideSheet: CommentSideSheetStub, PImageLightbox: true },
      },
    })

    const inlineLink = wrapper.get('[data-test="short-note-inline-ref-link"]')
    expect(inlineLink.text()).toBe('@核心算法演进')
    expect(inlineLink.attributes('href')).toBe('/feed/item/01900000-0000-7000-8000-000000000111')

    const refCard = wrapper.get('[data-test="reference-card"]')
    expect(refCard.text()).toContain('资讯')
    expect(refCard.text()).toContain('核心算法演进')
    expect(refCard.text()).toContain('拆解阶段一到阶段三的设计权衡')
    expect(refCard.text()).toContain('系统观察')
    expect(refCard.text()).toContain('2026/11/19')

    await inlineLink.trigger('click')
    await refCard.trigger('click')
    await flushPromises()

    const commentSheet = wrapper.findComponent(CommentSideSheetStub)
    expect(commentSheet.props('show')).toBe(false)
    expect(wrapper.find('[data-test="short-note-comment-sheet"]').exists()).toBe(false)
  })

  it('将正文 #话题 渲染为可点击话题按钮，触发规范化 select-tag 且不展开讨论', async () => {
    const pinia = createPinia()
    const noteWithTags: ShortNote = {
      ...mockNote,
      id: 'note-with-tags',
      content: '探讨 #Cupertino 与 #设计规范 的设计原则',
    }
    const wrapper = mount(ShortNoteCard, {
      props: { note: noteWithTags },
      global: {
        plugins: [pinia],
        stubs: { RouterLink: true, CommentSideSheet: CommentSideSheetStub, PImageLightbox: true },
      },
    })

    const hashtags = wrapper.findAll('[data-test="short-note-hashtag"]')
    expect(hashtags.map((btn) => btn.text())).toEqual(['#Cupertino', '#设计规范'])

    await hashtags[0].trigger('click')
    await flushPromises()

    expect(wrapper.emitted('select-tag')).toEqual([['cupertino']])
    expect(wrapper.find('[data-test="short-note-comment-sheet"]').exists()).toBe(false)
  })
})
