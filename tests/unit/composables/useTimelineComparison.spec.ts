import { computed, defineComponent, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useTimelineComparison } from '@/composables/timeline/useTimelineComparison'
import type { TimelineEvent } from '@/types'

const event = (id: string, title: string): TimelineEvent => ({
  id,
  user_id: 'user-1',
  title,
  description: '',
  content: '',
  event_date: '2026-07-18T00:00:00Z',
  location: 'Berlin',
  source: 'Archive',
  category: '历史',
  tags: [],
  is_public: true,
})

describe('useTimelineComparison', () => {
  afterEach(() => vi.restoreAllMocks())

  it('restores the comparison from the route, hydrates missing events, and writes changes back', async () => {
    const localEvent = event('event-a', '本地事件')
    const remoteEvent = event('event-b', '补载事件')
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ data: remoteEvent }), { status: 200 }),
    )
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/timeline', component: { template: '<div />' } }],
    })
    await router.push('/timeline?mode=map&compare=event-a,event-b')
    await router.isReady()

    const sortedEvents = ref<TimelineEvent[]>([localEvent])
    let comparison!: ReturnType<typeof useTimelineComparison>
    const Harness = defineComponent({
      setup() {
        comparison = useTimelineComparison({ sortedEvents: computed(() => sortedEvents.value) })
        return () => null
      },
    })
    const wrapper = mount(Harness, { global: { plugins: [router] } })
    await flushPromises()

    expect(comparison.viewMode.value).toBe('map')
    expect(comparison.compareIds.value).toEqual(['event-a', 'event-b'])
    expect(comparison.compareEvents.value.map(({ id }) => id)).toEqual(['event-a', 'event-b'])
    expect(comparison.activeCompareId.value).toBe('event-b')
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/timeline/events/event-b', { credentials: 'include' })

    comparison.removeCompareId('event-a')
    comparison.viewMode.value = 'lanes'
    await flushPromises()

    expect(router.currentRoute.value.query).toMatchObject({ compare: 'event-b' })
    expect(router.currentRoute.value.query.mode).toBeUndefined()
    wrapper.unmount()
  })

  it('handles BCE legacy ISO dates without producing NaN duration or broken swimlane bounds', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ data: null }), { status: 404 }))
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/timeline', component: { template: '<div />' } }],
    })
    await router.push('/timeline')
    await router.isReady()

    const bceSingle: TimelineEvent = {
      ...event('bce-1', '周平王东迁洛邑'),
      event_date: '-0770-01-01T00:00:00Z',
      start_year: -770,
      date_display: '前 770 年',
      latitude: 34.62,
      longitude: 112.454,
    }
    const bceSpan: TimelineEvent = {
      ...event('bce-2', '晋公子重耳流亡'),
      event_date: '-0655-01-01T00:00:00Z',
      end_date: '-0636-01-01T00:00:00Z',
      start_year: -655,
      end_year: -636,
      date_display: '前 655 年',
      latitude: 35.6,
      longitude: 111.3,
    }
    const invalidEvent: TimelineEvent = {
      ...event('bad-date', '缺失日期事件'),
      event_date: '',
    }

    const sortedEvents = ref<TimelineEvent[]>([bceSpan, bceSingle, invalidEvent])
    let comparison!: ReturnType<typeof useTimelineComparison>
    const Harness = defineComponent({
      setup() {
        comparison = useTimelineComparison({ sortedEvents: computed(() => sortedEvents.value) })
        return () => null
      },
    })
    const wrapper = mount(Harness, { global: { plugins: [router] } })
    await flushPromises()

    expect(comparison.isInstantEvent(bceSingle)).toBe(true)
    expect(comparison.getDurationLabel(bceSingle)).toBe('单点事件')
    expect(comparison.formatEventRange(bceSingle)).toBe('前 770 年')

    expect(comparison.isInstantEvent(bceSpan)).toBe(false)
    expect(comparison.getDurationLabel(bceSpan)).toBe('19 年')
    expect(comparison.formatEventRange(bceSpan)).toBe('前 655 年 — 公元前 636 年')

    expect(comparison.isInstantEvent(invalidEvent)).toBe(true)
    expect(comparison.getDurationLabel(invalidEvent)).toBe('单点事件')

    expect(comparison.mapRenderableEvents.value.map((e) => e.id)).toEqual(['bce-1', 'bce-2'])

    comparison.toggleCompareEvent(bceSingle)
    comparison.toggleCompareEvent(bceSpan)
    await flushPromises()

    expect(comparison.laneTicks.value.length).toBeGreaterThanOrEqual(4)
    expect(comparison.laneTicks.value[0].label).toBe('前 770 年')
    expect(comparison.laneTicks.value.every((tick) => !tick.label.includes('NaN'))).toBe(true)
    expect(comparison.getLaneStyle(bceSingle)).toEqual({ left: '0%' })
    expect(Number.parseFloat(String(comparison.getLaneStyle(bceSpan).width))).toBeGreaterThan(0)

    wrapper.unmount()
  })
})
