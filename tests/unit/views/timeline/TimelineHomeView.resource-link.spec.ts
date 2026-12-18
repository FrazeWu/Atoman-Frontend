import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import TimelineHomeView from '@/views/timeline/TimelineHomeView.vue'

const event = {
  id: 'event-123',
  user_id: 'user-1',
  title: '被推荐的历史事件',
  description: '事件摘要',
  content: '',
  event_date: '2026-07-18T00:00:00Z',
  location: 'Berlin',
  source: 'Archive',
  category: '历史',
  tags: [],
  is_public: true,
}

describe('TimelineHomeView resource link', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('opens the event selected by the event query parameter', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.endsWith('/timeline/events/event-123')) {
        return new Response(JSON.stringify({ data: event }), { status: 200 })
      }
      if (url.includes('/timeline/events?')) {
        return new Response(JSON.stringify({ data: [], total: 0, page: 1, limit: 200 }), { status: 200 })
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/timeline', component: TimelineHomeView }],
    })
    await router.push('/timeline?event=event-123')
    await router.isReady()

    const wrapper = mount(TimelineHomeView, {
      global: {
        plugins: [router],
        stubs: {
          PModal: {
            props: ['title'],
            template: '<div data-testid="event-detail"><h2>{{ title }}</h2><slot /></div>',
          },
          TimelineRevisionProposal: true,
          PDiscussionFAB: true,
          TimelineLocationEditor: true,
        },
      },
    })
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/timeline/events/event-123',
      expect.objectContaining({ credentials: 'include' }),
    )
    expect(wrapper.get('[data-testid="event-detail"]').text()).toContain('被推荐的历史事件')
  })

  it('renders BCE historical events in filter mode sorted without NaN duration', async () => {
    const bceEvents = [
      {
        ...event,
        id: 'bce-707',
        title: '繻葛之战',
        event_date: '-0707-09-01T00:00:00Z',
        start_year: -707,
        date_display: '前 707 年秋',
        location: '繻葛 · 今长葛东北',
        category: 'military',
        category_label: '军事战争',
      },
      {
        ...event,
        id: 'bce-770',
        title: '周平王东迁洛邑',
        event_date: '-0770-01-01T00:00:00Z',
        start_year: -770,
        date_display: '前 770 年',
        location: '洛邑 · 今洛阳',
        category: 'politics',
        category_label: '政治制度',
      },
    ]
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes('/timeline/events?')) {
        return new Response(JSON.stringify({ data: bceEvents, total: 2, page: 1, limit: 200 }), { status: 200 })
      }
      if (url.includes('/timeline/collections')) {
        return new Response(JSON.stringify({ data: [] }), { status: 200 })
      }
      return new Response(JSON.stringify({ data: [] }), { status: 200 })
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/timeline', component: TimelineHomeView }],
    })
    await router.push('/timeline')
    await router.isReady()

    const wrapper = mount(TimelineHomeView, {
      global: {
        plugins: [router],
        stubs: {
          TimelineCuratedBoard: true,
          TimelineRevisionProposal: true,
          PDiscussionFAB: true,
          TimelineLocationEditor: true,
        },
      },
    })
    await flushPromises()
    await wrapper.get('[data-testid="chronicle-scope-filter"]').trigger('click')
    await flushPromises()

    const titles = wrapper.findAll('.tl-event-card__title').map((n) => n.text())
    expect(titles).toEqual(['周平王东迁洛邑', '繻葛之战'])
    expect(wrapper.text()).not.toContain('NaN')
    expect(wrapper.findAll('.tl-event-card__meta')[0].text()).toContain('单点事件')
    wrapper.unmount()
  })
})
