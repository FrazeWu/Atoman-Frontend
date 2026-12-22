import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import TimelineCuratedBoard from '@/components/timeline/TimelineCuratedBoard.vue'

const mockApi = vi.hoisted(() => ({
  listCollections: vi.fn(),
  getCollection: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
  RouterLink: { template: '<a><slot /></a>' },
}))

vi.mock('@/api/timeline/wiki', () => ({
  timelineWikiApi: mockApi,
}))

describe('TimelineCuratedBoard', () => {
  beforeEach(() => {
    mockApi.listCollections.mockResolvedValue({
      data: [{ id: 'col-1', title: '春秋战国', slug: 'spring-autumn', featured: true }],
    })
    mockApi.getCollection.mockResolvedValue({
      id: 'col-1',
      title: '春秋战国',
      min_year: -770,
      max_year: -221,
      resolved_tracks: [
        {
          id: 'track-1',
          title: '秦国',
          track_kind: 'dynamic',
          color_hex: '#333333',
          events: [
            { event: { id: 'ev-1', title: '商鞅变法', category: 'politics', start_sort_key: -356 } },
            { event: { id: 'ev-2', title: '长平之战', category: 'military', start_sort_key: -260 } },
          ],
        },
      ],
      relations: [],
    })
  })

  it('shows horizontal scroll arrows when track overflows and scrolls on click', async () => {
    const wrapper = mount(TimelineCuratedBoard, {
      props: { externalMode: 'lanes', hideModeSwitch: true },
      global: {
        stubs: {
          PSelect: { template: '<div />' },
        },
      },
    })
    await flushPromises()

    const track = wrapper.get('.tl-track-cards').element as HTMLElement
    const scrollBy = vi.fn()
    Object.defineProperty(track, 'scrollWidth', { configurable: true, value: 900 })
    Object.defineProperty(track, 'clientWidth', { configurable: true, value: 300 })
    Object.defineProperty(track, 'scrollLeft', { configurable: true, writable: true, value: 0 })
    track.scrollBy = scrollBy

    window.dispatchEvent(new Event('resize'))
    await flushPromises()

    expect(wrapper.find('button[aria-label="向左滚动"]').exists()).toBe(false)
    const rightBtn = wrapper.get('button[aria-label="向右滚动"]')
    await rightBtn.trigger('click')
    expect(scrollBy).toHaveBeenCalledWith({ left: 220, behavior: 'smooth' })

    ;(track as { scrollLeft: number }).scrollLeft = 200
    await wrapper.get('.tl-track-cards').trigger('scroll')
    expect(wrapper.find('button[aria-label="向左滚动"]').exists()).toBe(true)
    expect(wrapper.find('button[aria-label="向右滚动"]').exists()).toBe(true)
    await wrapper.get('button[aria-label="向左滚动"]').trigger('click')
    expect(scrollBy).toHaveBeenLastCalledWith({ left: -220, behavior: 'smooth' })
  })
})
