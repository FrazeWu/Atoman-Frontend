import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'

import SettingModerationAppealsPanel from '@/components/setting/SettingModerationAppealsPanel.vue'
import { useAuthStore } from '@/stores/auth'

afterEach(() => vi.clearAllMocks())

describe('SettingModerationAppealsPanel', () => {
  it('lists pending appeals and resolves one with a note', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore(pinia).token = 'admin'
    const fetchMock = vi.mocked(globalThis.fetch)
    fetchMock.mockImplementation(async (_input, init) => {
      if (init?.method === 'POST') return new Response(JSON.stringify({ data: { resolved: true } }), { status: 200 })
      return new Response(JSON.stringify({ data: { items: [{
        kind: 'short_note', appeal_id: 'ap1', target_type: 'short_note', target_id: 'n1', target_title: '短话',
        target_excerpt: '被隐藏的内容', appellant_id: 'u1', body: '没有违规', status: 'pending', created_at: '2026-12-25T08:00:00Z',
      }] } }), { status: 200 })
    })
    const wrapper = mount(SettingModerationAppealsPanel, { global: { plugins: [pinia] } })
    await flushPromises()
    expect(wrapper.text()).toContain('没有违规')

    await wrapper.get('input').setValue('复核通过')
    await wrapper.get('[data-test="appeal-approved-ap1"]').trigger('click')
    await flushPromises()

    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')
    expect(String(post?.[0])).toContain('/admin/moderation/appeals/short_note/ap1/resolve')
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ decision: 'approved', note: '复核通过' })
    expect(wrapper.find('[data-test="appeal-ap1"]').exists()).toBe(false)
    expect(wrapper.emitted('changed')).toHaveLength(1)
  })
})
