import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'

import SettingModerationSummary from '@/components/setting/SettingModerationSummary.vue'
import { useAuthStore } from '@/stores/auth'
import { formatHandlingTime } from '@/utils/moderationQueue'

afterEach(() => vi.clearAllMocks())

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

function setup(routes: Record<string, () => Response>) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore(pinia).token = 'test-admin-token'
  vi.mocked(globalThis.fetch).mockImplementation(async (input) => {
    const url = String(input)
    const key = Object.keys(routes).find((k) => url.includes(k))
    return key ? routes[key]() : json({}, 404)
  })
  return mount(SettingModerationSummary, { global: { plugins: [pinia] } })
}

describe('SettingModerationSummary', () => {
  it('shows pending reports and appeals, resolved today, handling time and rule hits', async () => {
    const wrapper = setup({
      '/admin/moderation/appeals/counts': () => json({ data: { counts: { short_note: 2, forum: 1 } } }),
      '/admin/moderation/counts': () => json({ data: { counts: { forum: 4, comment: 3 } } }),
      '/admin/moderation/stats': () => json({ data: { resolved_today: 6, resolved_week: 20, avg_handling_seconds: 5400, rule_hits_week: 9 } }),
    })
    await flushPromises()
    expect(wrapper.get('[data-test="summary-reports"]').text()).toContain('7')
    expect(wrapper.get('[data-test="summary-appeals"]').text()).toContain('3')
    expect(wrapper.get('[data-test="summary-today"]').text()).toContain('6')
    expect(wrapper.get('[data-test="summary-avg"]').text()).toContain('1.5 小时')
    expect(wrapper.get('[data-test="summary-rules"]').text()).toContain('9')
    expect(wrapper.get('[data-test="moderation-summary-link"]').attributes('href')).toBe('/site/setting#community')
  })

  it('shows 暂无 for handling time before any resolution has one', async () => {
    const wrapper = setup({
      '/admin/moderation/appeals/counts': () => json({ data: { counts: {} } }),
      '/admin/moderation/counts': () => json({ data: { counts: {} } }),
      '/admin/moderation/stats': () => json({ data: { resolved_today: 0, resolved_week: 0, avg_handling_seconds: null, rule_hits_week: 0 } }),
    })
    await flushPromises()
    expect(wrapper.get('[data-test="summary-avg"]').text()).toContain('暂无')
  })

  it('shows a plain message when loading fails', async () => {
    const wrapper = setup({ '/admin/moderation/counts': () => json({}, 500) })
    await flushPromises()
    expect(wrapper.text()).toContain('加载失败')
  })
})

describe('formatHandlingTime', () => {
  it('picks seconds, minutes or hours', () => {
    expect(formatHandlingTime(null)).toBe('暂无')
    expect(formatHandlingTime(42)).toBe('42 秒')
    expect(formatHandlingTime(600)).toBe('10 分钟')
    expect(formatHandlingTime(7200)).toBe('2.0 小时')
  })
})
