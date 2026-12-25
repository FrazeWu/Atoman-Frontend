import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { apiRequestResult, push } = vi.hoisted(() => ({ apiRequestResult: vi.fn(), push: vi.fn() }))

vi.mock('@/api/client', () => ({ apiRequestResult }))
vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  useRouter: () => ({ push }),
}))

import InboxWeeklyView from '@/views/feed/InboxWeeklyView.vue'

const base = {
  week: '2027-W02',
  start: '2027-01-10T16:00:00Z',
  end: '2027-01-17T16:00:00Z',
  complete: true,
  prev_week: '2027-W01',
  topics: [],
  debates: [],
  mentions: { count: 0, items: [] },
  citations: { count: 0, items: [] },
  empty: false,
}

const respond = (data: object) => apiRequestResult.mockResolvedValue({ ok: true, data: { data } })

const mountView = async () => {
  setActivePinia(createPinia())
  const wrapper = mount(InboxWeeklyView)
  await flushPromises()
  return wrapper
}

describe('InboxWeeklyView', () => {
  beforeEach(() => {
    apiRequestResult.mockReset()
    push.mockReset()
  })

  it('shows the empty state when nothing happened', async () => {
    respond({ ...base, empty: true })
    const wrapper = await mountView()
    expect(wrapper.find('[data-test="weekly-empty"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('本周没有新进展')
  })

  it('lists followed topics, debates, mentions and citations with links', async () => {
    respond({
      ...base,
      topics: [{ topic_id: 't1', title: '话题一', new_replies: 3, last_active_at: base.start }],
      debates: [{ debate_id: 'd1', title: '辩题一', new_entries: 2, new_challenges: 1, conclusion_changed: true, conclusion: 'no' }],
      mentions: { count: 4, items: [] },
      citations: { count: 1, items: [{ target_type: 'thread', target_id: 't2', title: '我的话题', count: 2, last_cited_at: base.start }] },
    })
    const wrapper = await mountView()
    expect(wrapper.find('[data-test="weekly-topics"]').text()).toContain('3 条新回复')
    expect(wrapper.find('[data-test="weekly-debates"]').text()).toContain('2 条新论点，1 条质询，结论变为反对')
    expect(wrapper.find('[data-test="weekly-mentions"]').text()).toContain('4')
    expect(wrapper.find('[data-test="weekly-citations"]').text()).toContain('被 2 处引用')
    const paths = wrapper.findAllComponents(RouterLinkStub).map((link) => String(link.props('to')))
    expect(paths.some((p) => p.includes('/topic/t1'))).toBe(true)
    expect(paths.some((p) => p.includes('d1'))).toBe(true)
    expect(paths.some((p) => p.includes('/topic/t2'))).toBe(true)
  })

  it('switches weeks and disables next on the current week', async () => {
    respond(base)
    const wrapper = await mountView()
    expect(apiRequestResult.mock.calls[0][0]).toMatch(/\/notifications\/weekly$/)
    expect(wrapper.find('[data-test="weekly-next"]').attributes('disabled')).toBeDefined()
    await wrapper.find('[data-test="weekly-prev"]').trigger('click')
    await flushPromises()
    expect(apiRequestResult.mock.calls[1][0]).toContain('week=2027-W01')
  })

  it('shows a retry message when loading fails', async () => {
    apiRequestResult.mockResolvedValue({ ok: false })
    const wrapper = await mountView()
    expect(wrapper.find('[data-test="weekly-error"]').exists()).toBe(true)
  })
})
