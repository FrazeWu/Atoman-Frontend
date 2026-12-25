import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'

import SettingContentGuardPanel from '@/components/setting/SettingContentGuardPanel.vue'
import { useAuthStore } from '@/stores/auth'

afterEach(() => vi.clearAllMocks())

const rule = { id: 'r1', pattern: '广告', match_type: 'literal', level: 'review', scope: 'all', enabled: true, hit_count: 4 }

function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore(pinia).token = 'admin'
  const fetchMock = vi.mocked(globalThis.fetch)
  let items = [{ ...rule }]
  fetchMock.mockImplementation(async (_input, init) => {
    if (init?.method === 'POST') {
      items = [...items, { ...rule, id: 'r2', ...JSON.parse(String(init.body)), hit_count: 0, enabled: true }]
      return new Response(JSON.stringify({ data: items[items.length - 1] }), { status: 201 })
    }
    if (init?.method === 'DELETE') return new Response(null, { status: 204 })
    if (init?.method === 'PUT') return new Response(JSON.stringify({ data: {} }), { status: 200 })
    return new Response(JSON.stringify({ data: { items } }), { status: 200 })
  })
  return { fetchMock, wrapper: mount(SettingContentGuardPanel, { global: { plugins: [pinia] } }) }
}

describe('SettingContentGuardPanel', () => {
  it('lists rules with hit counts', async () => {
    const { wrapper } = setup()
    await flushPromises()
    expect(wrapper.text()).toContain('广告')
    expect(wrapper.text()).toContain('命中 4 次')
  })

  it('creates a block regex rule and reloads the list', async () => {
    const { fetchMock, wrapper } = setup()
    await flushPromises()
    await wrapper.get('input').setValue('spam\\d+')
    await wrapper.get('[data-test="guard-match-regex"]').trigger('click')
    await wrapper.get('[data-test="guard-level-block"]').trigger('click')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')
    expect(String(post?.[0])).toContain('/admin/content-guard/rules')
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ pattern: 'spam\\d+', match_type: 'regex', level: 'block', scope: 'all' })
    expect(wrapper.find('[data-test="guard-rule-r2"]').exists()).toBe(true)
  })

  it('disables and deletes a rule', async () => {
    const { fetchMock, wrapper } = setup()
    await flushPromises()
    await wrapper.get('[data-test="guard-toggle-r1"]').trigger('click')
    await flushPromises()
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')
    expect(String(put?.[0])).toContain('/admin/content-guard/rules/r1')
    expect(JSON.parse(String(put?.[1]?.body)).enabled).toBe(false)
    expect(wrapper.get('[data-test="guard-toggle-r1"]').text()).toBe('启用')

    await wrapper.get('[data-test="guard-delete-r1"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-test="guard-rule-r1"]').exists()).toBe(false)
  })
})
