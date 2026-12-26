import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'

import InboxModeratedView from '@/views/feed/InboxModeratedView.vue'
import { useAuthStore } from '@/stores/auth'

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
  RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
}))

afterEach(() => vi.clearAllMocks())

const item = (over: Record<string, unknown> = {}) => ({
  kind: 'short_note', target_type: 'short_note', target_id: 'n1', title: '短话', excerpt: '被隐藏的内容', appeal: null, ...over,
})

function setup(items: unknown[], onPost?: (body: unknown) => Response) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore(pinia).token = 'jwt'
  const fetchMock = vi.mocked(globalThis.fetch)
  fetchMock.mockImplementation(async (input, init) => {
    if (init?.method === 'POST') return onPost ? onPost(JSON.parse(String(init.body))) : new Response('{}', { status: 201 })
    void input
    return new Response(JSON.stringify({ data: { items } }), { status: 200 })
  })
  const wrapper = mount(InboxModeratedView, { global: { plugins: [pinia], stubs: { teleport: true } } })
  return { wrapper, fetchMock }
}

describe('InboxModeratedView', () => {
  it('lists moderated content and submits an appeal', async () => {
    const { wrapper, fetchMock } = setup([item()])
    await flushPromises()
    expect(wrapper.text()).toContain('被隐藏的内容')

    await wrapper.get('[data-test="moderated-appeal-n1"]').trigger('click')
    await wrapper.get('textarea').setValue('没有违规')
    await wrapper.get('[data-test="appeal-submit"]').trigger('click')
    await flushPromises()

    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')
    expect(String(post?.[0])).toContain('/moderation/appeals')
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ kind: 'short_note', target_id: 'n1', body: '没有违规' })
    expect(wrapper.text()).toContain('申诉已提交')
  })

  it('shows the appeal outcome and hides the appeal button while one is pending', async () => {
    const { wrapper } = setup([
      item({ appeal: { id: 'a1', status: 'pending', body: 'x' } }),
      item({ target_id: 'n2', appeal: { id: 'a2', status: 'rejected', body: 'x', review_note: '维持原判' } }),
    ])
    await flushPromises()
    expect(wrapper.find('[data-test="moderated-appeal-n1"]').exists()).toBe(false)
    expect(wrapper.get('[data-test="moderated-status-n1"]').text()).toContain('申诉处理中')
    expect(wrapper.get('[data-test="moderated-status-n2"]').text()).toContain('申诉未通过：维持原判')
    expect(wrapper.find('[data-test="moderated-appeal-n2"]').exists()).toBe(true)
  })

  it('explains a duplicate appeal', async () => {
    const { wrapper } = setup([item()], () => new Response(JSON.stringify({ error: { code: 'moderation.appeal_already_pending' } }), { status: 409 }))
    await flushPromises()
    await wrapper.get('[data-test="moderated-appeal-n1"]').trigger('click')
    await wrapper.get('textarea').setValue('再次申诉')
    await wrapper.get('[data-test="appeal-submit"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-test="appeal-error"]').text()).toContain('已经提交过申诉')
  })
})

describe('InboxModeratedView guidelines link', () => {
  it('links to the community guidelines', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore(pinia).token = 'u'
    vi.mocked(globalThis.fetch).mockResolvedValue(new Response(JSON.stringify({ data: { items: [] } }), { status: 200 }))
    const wrapper = mount(InboxModeratedView, { global: { plugins: [pinia] } })
    await flushPromises()
    expect(wrapper.get('[data-test="moderated-guidelines-link"]').attributes('href')).toBe('/guidelines')
  })
})
