import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'

import SettingModerationQueuePanel from '@/components/setting/SettingModerationQueuePanel.vue'
import { useAuthStore } from '@/stores/auth'

vi.mock('vue-router', () => ({
  useRouter: () => ({ resolve: (path: string) => ({ href: path }) }),
}))

const PSheetStub = { props: ['show'], template: '<div v-if="show"><slot /></div>' }
const mounted: Array<{ unmount: () => void }> = []

afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  vi.clearAllMocks()
})

const item = (over: Record<string, unknown>) => ({
  kind: 'forum', report_id: 'r1', target_type: 'topic', target_id: 't1', target_title: '广告帖', target_excerpt: '买买买',
  reporter_count: 2, top_reason: 'spam', first_reported_at: '2026-12-20T10:00:00Z', last_reported_at: '2026-12-21T10:00:00Z',
  status: 'pending', priority: 2, ...over,
})

type Handler = (url: string, init?: RequestInit) => Response | undefined

function setup(items: unknown[], extra: Handler = () => undefined) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore(pinia).token = 'test-admin-token'
  const fetchMock = vi.mocked(globalThis.fetch)
  fetchMock.mockImplementation(async (input, init) => {
    const url = String(input)
    const custom = extra(url, init)
    if (custom) return custom
    if (url.includes('/admin/moderation/counts')) return new Response(JSON.stringify({ data: { counts: {} } }), { status: 200 })
    return new Response(JSON.stringify({ data: { items } }), { status: 200 })
  })
  const wrapper = mount(SettingModerationQueuePanel, { global: { plugins: [pinia], stubs: { PSheet: PSheetStub } } })
  mounted.push(wrapper)
  return { wrapper, fetchMock }
}

const choose = async (wrapper: ReturnType<typeof mount>, id: string) => {
  await wrapper.get(`[data-test="mod-select-${id}"] input`).setValue(true)
}

describe('batch resolve', () => {
  it('sends the selected items and keeps the ones that failed', async () => {
    const { wrapper, fetchMock } = setup(
      [item({ report_id: 'r1' }), item({ report_id: 'r2', target_id: 't2' }), item({ report_id: 'r3', target_id: 't3' })],
      (url) => url.endsWith('/admin/moderation/batch')
        ? new Response(JSON.stringify({ data: { results: [
          { kind: 'forum', report_id: 'r1', ok: true },
          { kind: 'forum', report_id: 'r2', ok: false, code: 'moderation.report_not_found' },
        ] } }), { status: 200 })
        : undefined,
    )
    await flushPromises()
    await choose(wrapper, 'r1')
    await choose(wrapper, 'r2')
    expect(wrapper.get('[data-test="mod-batch-count"]').text()).toContain('已选 2 项')

    await wrapper.get('[data-test="mod-batch-hide"]').trigger('click')
    await flushPromises()

    const post = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/admin/moderation/batch'))
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({
      items: [{ kind: 'forum', report_id: 'r1' }, { kind: 'forum', report_id: 'r2' }], action: 'hide', reason: '',
    })
    expect(wrapper.find('[data-test="mod-item-r1"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="mod-item-r2"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="mod-item-r3"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('已隐藏 1 项，1 项失败')
    expect(wrapper.get('[data-test="mod-batch-count"]').text()).toContain('已选 1 项')
  })

  it('selects the whole page and only offers actions every selected kind supports', async () => {
    const { wrapper } = setup([item({ report_id: 'r1' }), item({ kind: 'dm', report_id: 'r2', target_type: 'message', target_id: 'm1' })])
    await flushPromises()
    await wrapper.get('[data-test="mod-select-all"] input').setValue(true)
    expect(wrapper.get('[data-test="mod-batch-count"]').text()).toContain('已选 2 项')
    expect(wrapper.find('[data-test="mod-batch-uphold"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="mod-batch-reject"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="mod-batch-hide"]').exists()).toBe(false)
  })
})

describe('user footprint', () => {
  const recent = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()
  const old = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString()
  const footprint = [
    { kind: 'forum', target_type: 'topic', target_id: 'f1', title: '广告帖', excerpt: 'x', created_at: recent, report_kind: 'forum', report_id: 'r1' },
    { kind: 'content', target_type: 'debate_entry', target_id: 'd1', title: '广告论点', excerpt: 'y', created_at: recent, report_kind: 'content', report_id: 'r9' },
    { kind: 'short_note', target_type: 'short_note', target_id: 's1', title: '', excerpt: 'z', created_at: recent },
    { kind: 'comment', target_type: 'comment', target_id: 'c1', title: '', excerpt: 'w', created_at: old, report_kind: 'comment', report_id: 'r5' },
  ]

  it('handles the last 24 hours of reported content and mutes the user', async () => {
    const { wrapper, fetchMock } = setup([item({ author_id: 'u-spam' })], (url, init) => {
      if (url.endsWith('/users/u-spam/footprint')) return new Response(JSON.stringify({ data: { items: footprint } }), { status: 200 })
      if (url.endsWith('/admin/moderation/batch')) {
        const body = JSON.parse(String(init?.body))
        return new Response(JSON.stringify({ data: { results: body.items.map((i: { kind: string; report_id: string }) => ({ ...i, ok: true })) } }), { status: 200 })
      }
      if (url.includes('/forum/moderation/users/u-spam/actions')) return new Response(JSON.stringify({ data: {} }), { status: 201 })
      return undefined
    })
    await flushPromises()
    await wrapper.get('[data-test="mod-user-r1"]').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('[data-test^="footprint-"][data-test$="1"]').length).toBeGreaterThan(0)
    expect(wrapper.get('[data-test="footprint-sweep"]').text()).toContain('（2）')

    await wrapper.get('[data-test="footprint-sweep"]').trigger('click')
    await flushPromises()

    const batches = fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/admin/moderation/batch'))
    expect(batches.map(([, init]) => JSON.parse(String(init?.body)))).toEqual([
      { items: [{ kind: 'forum', report_id: 'r1' }], action: 'hide', reason: '' },
      { items: [{ kind: 'content', report_id: 'r9' }], action: 'uphold', reason: '' },
    ])
    const mute = fetchMock.mock.calls.find(([url]) => String(url).includes('/forum/moderation/users/u-spam/actions'))
    expect(JSON.parse(String(mute?.[1]?.body))).toEqual({ action: 'silence', reason: '垃圾内容', duration_hours: 168 })
    expect(wrapper.get('[data-test="footprint-feedback"]').text()).toContain('已处理 2 项，已禁言')
  })

  it('skips the mute when the box is cleared', async () => {
    const { wrapper, fetchMock } = setup([item({ author_id: 'u-spam' })], (url, init) => {
      if (url.endsWith('/users/u-spam/footprint')) return new Response(JSON.stringify({ data: { items: footprint } }), { status: 200 })
      if (url.endsWith('/admin/moderation/batch')) {
        const body = JSON.parse(String(init?.body))
        return new Response(JSON.stringify({ data: { results: body.items.map((i: { kind: string; report_id: string }) => ({ ...i, ok: true })) } }), { status: 200 })
      }
      return undefined
    })
    await flushPromises()
    await wrapper.get('[data-test="mod-user-r1"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-test="footprint-mute"] input').setValue(false)
    await wrapper.get('[data-test="footprint-sweep"]').trigger('click')
    await flushPromises()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/forum/moderation/users/'))).toBe(false)
  })
})
