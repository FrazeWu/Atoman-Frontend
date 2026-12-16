import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import SettingObservabilityPanel from '@/components/setting/SettingObservabilityPanel.vue'

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({ token: 'admin-token', user: { role: 'owner' } }),
}))

const PButtonStub = defineComponent({
  props: ['disabled', 'loading', 'variant', 'size', 'type'],
  emits: ['click'],
  template: '<button :type="type || \'button\'" :disabled="disabled || loading" @click="$emit(\'click\')"><slot /></button>',
})

const PInputStub = defineComponent({
  props: ['id', 'modelValue', 'label', 'type', 'placeholder'],
  emits: ['update:modelValue'],
  template: '<label>{{ label }}<input :id="id" :type="type || \'text\'" :value="modelValue" :placeholder="placeholder" @input="$emit(\'update:modelValue\', ($event.target).value)" /></label>',
})

describe('SettingObservabilityPanel', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('loads client error summary with filters and handles reputation snapshot trigger and 409 conflicts', async () => {
    let runAttempts = 0
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/api/v1/admin/client-errors/summary')) {
        return new Response(JSON.stringify({
          data: {
            from: '2026-12-10',
            to: '2026-12-16',
            groups: [
              {
                release: 'v0.4.0',
                route: '/posts/:id',
                count: 5,
                kinds: { vue: 3, chunk: 2 },
              },
            ],
          },
        }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }
      if (url.endsWith('/api/v1/reputation/runs') && init?.method === 'POST') {
        runAttempts += 1
        if (runAttempts === 1) {
          return new Response(JSON.stringify({ data: { run_id: 'run-123', status: 'published' } }), {
            status: 201,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        return new Response(JSON.stringify({ error: { message: 'already running' } }), {
          status: 409,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      throw new Error(`unexpected fetch: ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = mount(SettingObservabilityPanel, {
      global: {
        stubs: {
          PButton: PButtonStub,
          PInput: PInputStub,
        },
      },
    })
    await flushPromises()

    expect(wrapper.get('[data-test="obs-total-count"]').text()).toBe('5')
    expect(wrapper.get('[data-test="obs-group-row"]').text()).toContain('/posts/:id')
    expect(wrapper.get('[data-test="obs-group-row"]').text()).toContain('vue: 3')

    await wrapper.get('#obs-release').setValue('v0.4.0')
    await wrapper.get('.observability-panel__filters').trigger('submit')
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('release=v0.4.0'), expect.any(Object))

    await wrapper.get('[data-test="run-reputation-shadow"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('已更新信誉快照（run-123）')

    await wrapper.get('[data-test="run-reputation-shadow"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('已有计算任务正在进行')
  })
})
