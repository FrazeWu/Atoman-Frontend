import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'

import SettingModerationQueuePanel from '@/components/setting/SettingModerationQueuePanel.vue'
import { useAuthStore } from '@/stores/auth'

vi.mock('vue-router', () => ({
  useRouter: () => ({ resolve: (path: string) => ({ href: path }) }),
}))

const mounted: Array<{ unmount: () => void }> = []

afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  vi.clearAllMocks()
})

const item = (over: Record<string, unknown>) => ({
  kind: 'forum',
  report_id: 'r1',
  target_type: 'topic',
  target_id: 't1',
  target_title: '标题一',
  target_excerpt: '摘录',
  reporter_count: 3,
  top_reason: 'spam',
  first_reported_at: '2026-12-20T10:00:00Z',
  last_reported_at: '2026-12-21T10:00:00Z',
  status: 'pending',
  priority: 3,
  ...over,
})

function setup(items: unknown[]) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore(pinia).token = 'admin-jwt'
  const fetchMock = vi.mocked(globalThis.fetch)
  fetchMock.mockImplementation(async (input) => {
    const url = String(input)
    if (url.includes('/admin/moderation/counts')) {
      return new Response(JSON.stringify({ data: { counts: { forum: 1, dm: 1 } } }), { status: 200 })
    }
    if (url.includes('/resolve')) return new Response(JSON.stringify({ data: { resolved: true } }), { status: 200 })
    return new Response(JSON.stringify({ data: { items } }), { status: 200 })
  })
  const wrapper = mount(SettingModerationQueuePanel, { global: { plugins: [pinia] } })
  mounted.push(wrapper)
  return { wrapper, fetchMock }
}

describe('SettingModerationQueuePanel', () => {
  it('shows counts, per-kind actions and the original-content link', async () => {
    const { wrapper } = setup([item({}), item({ kind: 'dm', report_id: 'r2', target_type: 'message', target_id: 'm1' })])
    await flushPromises()

    expect(wrapper.get('[data-test="mod-filter-all"]').text()).toContain('2')
    expect(wrapper.get('[data-test="mod-item-r1"]').text()).toContain('3 人举报')
    expect(wrapper.find('[data-test="mod-hide-r1"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="mod-hide-r2"]').exists()).toBe(false)
    expect(wrapper.get('[data-test="mod-item-r1"] [data-test="mod-open"]').attributes('href')).toBe('/forum/topic/t1')
    expect(wrapper.find('[data-test="mod-item-r2"] [data-test="mod-open"]').exists()).toBe(false)
  })

  it('resolves an item with the chosen action and removes it from the list', async () => {
    const { wrapper, fetchMock } = setup([item({})])
    await flushPromises()

    await wrapper.get('[data-test="mod-hide-r1"]').trigger('click')
    await flushPromises()

    const call = fetchMock.mock.calls.find(([url]) => String(url).includes('/resolve'))
    expect(String(call?.[0])).toContain('/admin/moderation/queue/forum/r1/resolve')
    expect(JSON.parse(String((call?.[1] as RequestInit).body))).toMatchObject({ action: 'hide' })
    expect(wrapper.find('[data-test="mod-item-r1"]').exists()).toBe(false)
  })

  it('supports j/k selection and u/r shortcuts', async () => {
    const { wrapper, fetchMock } = setup([item({}), item({ report_id: 'r2', target_id: 't2' })])
    await flushPromises()

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j' }))
    await flushPromises()
    expect(wrapper.get('[data-test="mod-item-r2"]').classes()).toContain('is-selected')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r' }))
    await flushPromises()
    const call = fetchMock.mock.calls.find(([url]) => String(url).includes('/queue/forum/r2/resolve'))
    expect(JSON.parse(String((call?.[1] as RequestInit).body))).toMatchObject({ action: 'reject' })
  })
  it('switches to the appeals list and stops reacting to report shortcuts there', async () => {
    const { wrapper, fetchMock } = setup([item({})])
    await flushPromises()

    await wrapper.get('[data-test="mod-mode-appeals"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-test="moderation-appeals"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="mod-item-r1"]').exists()).toBe(false)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'u' }))
    await flushPromises()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/queue/forum/r1/resolve'))).toBe(false)
  })
})
