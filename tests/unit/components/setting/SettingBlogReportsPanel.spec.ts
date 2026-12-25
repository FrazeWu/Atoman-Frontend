import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import SettingBlogReportsPanel from '@/components/setting/SettingBlogReportsPanel.vue'

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({ token: 'admin-token', user: { role: 'admin' } }),
}))

const PButtonStub = defineComponent({
  props: ['disabled', 'loading', 'variant', 'size'],
  emits: ['click'],
  template: '<button :disabled="disabled || loading" @click="$emit(\'click\')"><slot /></button>',
})

describe('SettingBlogReportsPanel', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('loads pending blog post reports and submits restore/archive/reject moderation actions', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/api/v1/blog/admin/post-reports')) {
        return new Response(JSON.stringify({
          data: [
            {
              id: 'rep-1',
              content_id: 'post-hidden-1',
              reporter_id: 'user-2',
              reason: 'misinformation',
              note: '需要核实引用',
              status: 'pending',
              created_at: '2026-12-16T08:00:00Z',
            },
            {
              id: 'rep-2',
              content_id: 'post-old-2',
              reporter_id: 'user-3',
              reason: 'spam',
              note: '旧举报',
              status: 'rejected',
              created_at: '2026-12-15T08:00:00Z',
            },
          ],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }
      if (url.endsWith('/api/v1/blog/admin/post-reports/rep-1/moderation') && init?.method === 'PUT') {
        return new Response(null, { status: 204 })
      }
      throw new Error(`unexpected fetch: ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = mount(SettingBlogReportsPanel, {
      global: {
        stubs: {
          PButton: PButtonStub,
          RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
        },
      },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('内容不实')
    expect(wrapper.text()).toContain('需要核实引用')
    expect(wrapper.text()).not.toContain('旧举报')

    await wrapper.get('[data-test="blog-report-restore-rep-1"]').trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/blog\/admin\/post-reports\/rep-1\/moderation$/),
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ action: 'restore' }),
      }),
    )
    expect(wrapper.text()).toContain('已恢复文章公开')

    await wrapper.get('[data-test="blog-report-filter-all"]').trigger('click')
    expect(wrapper.text()).toContain('旧举报')
  })
  it('loads the next page when the first page is full', async () => {
    const row = (n: number) => ({ id: `rep-${n}`, content_id: `post-${n}`, reporter_id: 'u', reason: 'spam', status: 'pending', created_at: '2026-12-16T08:00:00Z' })
    const first = Array.from({ length: 100 }, (_, n) => row(n))
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      const data = url.includes('page=2') ? [row(100)] : first
      return new Response(JSON.stringify({ data }), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = mount(SettingBlogReportsPanel, {
      global: { stubs: { PButton: PButtonStub, RouterLink: { template: '<a><slot /></a>' } } },
    })
    await flushPromises()
    expect(wrapper.findAll('[data-test^="blog-report-item-"]')).toHaveLength(100)

    await wrapper.get('[data-test="blog-report-load-more"]').trigger('click')
    await flushPromises()

    expect(String(fetchMock.mock.calls[1]?.[0])).toContain('page=2')
    expect(wrapper.findAll('[data-test^="blog-report-item-"]')).toHaveLength(101)
    expect(wrapper.find('[data-test="blog-report-load-more"]').exists()).toBe(false)
  })
})
