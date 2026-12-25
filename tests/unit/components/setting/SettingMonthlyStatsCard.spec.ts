import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { apiRequestResult } = vi.hoisted(() => ({ apiRequestResult: vi.fn() }))
vi.mock('@/api/client', () => ({ apiRequestResult }))

import SettingMonthlyStatsCard from '@/components/setting/SettingMonthlyStatsCard.vue'

const stat = (count: number, withCitation: number) => ({
  count, with_citation: withCitation, citation_rate: count ? withCitation / count : 0,
})
const month = (key: string, complete: boolean, posts: ReturnType<typeof stat>) => ({
  month: key, complete, new_accounts: 3, active_posters: 5, posts,
  replies: stat(10, 1), short_notes: stat(0, 0), debate_entries: stat(4, 2),
  new_subscriptions: 7, source_health: 0.5, source_count: 4, client_errors: { total: 9 },
})

const mountCard = async () => {
  setActivePinia(createPinia())
  const wrapper = mount(SettingMonthlyStatsCard)
  await flushPromises()
  return wrapper
}

describe('SettingMonthlyStatsCard', () => {
  beforeEach(() => apiRequestResult.mockReset())

  it('requests six months and shows citation rates with month-over-month change', async () => {
    apiRequestResult.mockResolvedValue({ ok: true, data: { data: { items: [
      month('2027-01', false, stat(10, 5)),
      month('2026-12', true, stat(10, 3)),
    ] } } })
    const wrapper = await mountCard()
    expect(apiRequestResult.mock.calls[0][0]).toContain('/admin/stats/monthly?months=6')
    const rows = wrapper.findAll('[data-test="monthly-row"]')
    expect(rows).toHaveLength(2)
    expect(rows[0].text()).toContain('2027-01')
    expect(rows[0].text()).toContain('进行中')
    expect(rows[0].find('[data-test="monthly-posts"]').text()).toContain('50.0%')
    expect(rows[0].find('[data-test="monthly-posts"]').text()).toContain('+20.0pt')
    expect(rows[1].find('[data-test="monthly-posts"]').text()).not.toContain('pt')
    expect(rows[0].find('[data-test="monthly-short_notes"]').text()).not.toContain('pt')
  })

  it('shows an error message when loading fails', async () => {
    apiRequestResult.mockResolvedValue({ ok: false })
    const wrapper = await mountCard()
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
  })

  it('shows the empty state when there are no months', async () => {
    apiRequestResult.mockResolvedValue({ ok: true, data: { data: { items: [] } } })
    const wrapper = await mountCard()
    expect(wrapper.find('[data-test="monthly-empty"]').exists()).toBe(true)
  })
})
