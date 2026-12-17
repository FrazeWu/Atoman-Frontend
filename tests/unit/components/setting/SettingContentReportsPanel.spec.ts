import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'

import SettingContentReportsPanel from '@/components/setting/SettingContentReportsPanel.vue'
import { useAuthStore } from '@/stores/auth'

afterEach(() => {
  vi.clearAllMocks()
})

describe('SettingContentReportsPanel', () => {
  it('loads admin content reports and resolves a pending item', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const authStore = useAuthStore(pinia)
    authStore.token = 'admin-jwt'

    const reportItem = {
      id: 'rep-1',
      target_type: 'debate_topic',
      target_id: 'debate-99',
      reporter_id: 'user-2',
      reason: 'misinformation',
      note: '缺少事实来源',
      status: 'pending',
      created_at: '2026-12-17T10:00:00Z',
    }

    const fetchMock = vi.mocked(globalThis.fetch)
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: [reportItem], meta: { page: 1, page_size: 20, total: 1, has_more: false } }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { ...reportItem, status: 'upheld', resolution_note: '已核实处理' } }), { status: 200 }),
      )

    const wrapper = mount(SettingContentReportsPanel, {
      global: {
        plugins: [pinia],
        stubs: {
          RouterLink: {
            props: ['to'],
            template: '<a :href="to"><slot /></a>',
          },
        },
      },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('辩题')
    expect(wrapper.text()).toContain('虚假或误导信息')
    expect(wrapper.get('a').attributes('href')).toBe('/debate/debate-99')

    await wrapper.get('input').setValue('已核实处理')
    await wrapper.get('[data-test="content-report-uphold"]').trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain('/admin/reports/rep-1/resolve')
    expect(wrapper.text()).toContain('已支持该举报')
    expect(wrapper.text()).toContain('已支持')
  })
})
