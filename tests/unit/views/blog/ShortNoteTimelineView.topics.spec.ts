import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
// @ts-expect-error Vitest resolves Vue SFCs through Vite; this test is outside the Vue TS project.
import ShortNoteTimelineView from '@/views/blog/ShortNoteTimelineView.vue'
import { apiRequestEnvelope, apiRequestResult } from '@/api/client'

vi.mock('@/api/client', () => ({
  apiRequestEnvelope: vi.fn(),
  apiRequestResult: vi.fn(),
}))

const ShortNoteCardStub = {
  name: 'ShortNoteCard',
  props: ['note'],
  emits: ['delete', 'select-tag'],
  template: `
    <article data-test="short-note-item">
      <button type="button" data-test="stub-hashtag" @click="$emit('select-tag', 'cupertino')">#Cupertino</button>
      <span>{{ note.content }}</span>
    </article>
  `,
}

describe('ShortNoteTimelineView topics & sorting', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(apiRequestResult).mockResolvedValue({ ok: true, data: [] } as never)
    vi.mocked(apiRequestEnvelope).mockImplementation(async (url: string) => {
      if (url.includes('/topics/trending')) {
        return { data: [{ name: 'cupertino', count: 5 }, { name: '设计规范', count: 3 }] } as never
      }
      return {
        data: [
          {
            id: 'note-1',
            user_id: 'u-1',
            content: '聊一聊 #Cupertino 动效细节',
            created_at: '2026-12-10T10:00:00Z',
            media: [],
            likes_count: 12,
            dislikes_count: 0,
            vote_score: 12,
            comments_count: 2,
            liked: false,
          },
        ],
        meta: { has_more: false },
      } as never
    })
  })

  it('hydrates tag and sort from route query and renders case-insensitive tag matches', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/posts/notes', component: ShortNoteTimelineView }],
    })
    await router.push('/posts/notes?tag=Cupertino&sort=hot')
    await router.isReady()

    const wrapper = mount(ShortNoteTimelineView, {
      global: {
        plugins: [router],
        stubs: {
          ShortNoteCard: ShortNoteCardStub,
          ShortNoteComposer: true,
          PPageHeader: true,
          PEmpty: true,
          PConfirm: true,
          PButton: true,
        },
      },
    })
    await flushPromises()

    expect(vi.mocked(apiRequestEnvelope)).toHaveBeenCalledWith(
      expect.stringMatching(/\/short-notes\?.*sort=hot.*tag=cupertino|tag=cupertino.*sort=hot/),
    )
    expect(wrapper.get('[data-testid="shortnote-filter-banner"]').text()).toContain('#cupertino')
    expect(wrapper.text()).toContain('聊一聊 #Cupertino 动效细节')
  })

  it('updates query params and reloads when toggling sort or clicking trending/inline hashtags', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/posts/notes', component: ShortNoteTimelineView }],
    })
    await router.push('/posts/notes')
    await router.isReady()

    const wrapper = mount(ShortNoteTimelineView, {
      global: {
        plugins: [router],
        stubs: {
          ShortNoteCard: ShortNoteCardStub,
          ShortNoteComposer: true,
          PPageHeader: true,
          PEmpty: true,
          PConfirm: true,
          PButton: true,
        },
      },
    })
    await flushPromises()

    await wrapper.get('[data-testid="shortnote-sort-hot"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query.sort).toBe('hot')

    await wrapper.get('[data-test="stub-hashtag"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query.tag).toBe('cupertino')
  })

  it('does not render invented fallback tags when trending topics and notes have no hashtags', async () => {
    vi.mocked(apiRequestEnvelope).mockImplementation(async (url: string) => {
      if (url.includes('/topics/trending')) return { data: [] } as never
      return {
        data: [
          {
            id: 'plain-1',
            user_id: 'u-1',
            content: '一条没有标签的短笺',
            created_at: '2026-12-10T10:00:00Z',
            media: [],
            likes_count: 1,
            dislikes_count: 0,
            vote_score: 1,
            comments_count: 0,
            liked: false,
          },
        ],
        meta: { has_more: false },
      } as never
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/posts/notes', component: ShortNoteTimelineView }],
    })
    await router.push('/posts/notes')
    await router.isReady()

    const wrapper = mount(ShortNoteTimelineView, {
      global: {
        plugins: [router],
        stubs: {
          ShortNoteCard: ShortNoteCardStub,
          ShortNoteComposer: true,
          PPageHeader: true,
          PEmpty: true,
          PConfirm: true,
          PButton: true,
        },
      },
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="shortnote-trending-topics"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('灵感碎片')
  })
})
