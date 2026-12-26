import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import GuidelinesView from '@/views/system/GuidelinesView.vue'
import ModerationLogView from '@/views/system/ModerationLogView.vue'

afterEach(() => vi.clearAllMocks())

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

async function mountAt(component: object, path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/guidelines', component },
      { path: '/guidelines/:slug', component },
      { path: '/moderation-log', component },
    ],
  })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(component, { global: { plugins: [router] } })
  await flushPromises()
  return { wrapper, router }
}

describe('GuidelinesView', () => {
  it('lists current guidelines and links to each one', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(json({ data: { items: [
      { slug: 'spam', title: '垃圾信息', body_md: 'x', version: 2, effective_at: '2027-02-01T00:00:00Z' },
    ] } }))
    const { wrapper } = await mountAt(GuidelinesView, '/guidelines')
    expect(wrapper.get('[data-test="guideline-spam"]').attributes('href')).toBe('/guidelines/spam')
    expect(wrapper.text()).toContain('垃圾信息')
  })

  it('renders one guideline as markdown and offers older versions', async () => {
    const fetchMock = vi.mocked(globalThis.fetch)
    fetchMock.mockResolvedValue(json({ data: {
      slug: 'spam', title: '垃圾信息', body_md: '**禁止**广告', version: 2, effective_at: '2027-02-01T00:00:00Z',
      versions: [{ version: 2, effective_at: '2027-02-01T00:00:00Z' }, { version: 1, effective_at: '2027-01-01T00:00:00Z' }],
    } }))
    const { wrapper } = await mountAt(GuidelinesView, '/guidelines/spam?version=2')
    expect(String(fetchMock.mock.calls[0][0])).toContain('/guidelines/spam?version=2')
    const detail = wrapper.get('[data-test="guideline-detail"]')
    expect(detail.text()).toContain('第 2 版')
    expect(detail.html()).toContain('<strong>禁止</strong>')
    expect(wrapper.findAll('.guidelines-page__versions a')).toHaveLength(2)
  })

  it('shows a plain message when the guideline does not exist', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(json({ error: { code: 'guidelines.not_found' } }, 404))
    const { wrapper } = await mountAt(GuidelinesView, '/guidelines/nope')
    expect(wrapper.text()).toContain('内容不存在')
  })
})

describe('ModerationLogView', () => {
  it('shows anonymous records and loads the next page with the cursor', async () => {
    const fetchMock = vi.mocked(globalThis.fetch)
    fetchMock
      .mockResolvedValueOnce(json({ data: { items: [
        { target_type: 'forum', guideline_slug: 'spam', action: 'hide', created_at: '2027-02-01T10:00:00Z' },
      ], next_cursor: 'c1' } }))
      .mockResolvedValueOnce(json({ data: { items: [
        { target_type: 'comment', guideline_slug: '', action: 'restored', created_at: '2027-01-31T10:00:00Z' },
      ] } }))
    const { wrapper } = await mountAt(ModerationLogView, '/moderation-log')
    expect(wrapper.findAll('[data-test="moderation-log-item"]')).toHaveLength(1)
    expect(wrapper.text()).toContain('已隐藏')
    expect(wrapper.text()).toContain('论坛')

    await wrapper.get('[data-test="moderation-log-more"]').trigger('click')
    await flushPromises()
    expect(String(fetchMock.mock.calls[1][0])).toContain('cursor=c1')
    expect(wrapper.findAll('[data-test="moderation-log-item"]')).toHaveLength(2)
    expect(wrapper.text()).toContain('已恢复')
    expect(wrapper.find('[data-test="moderation-log-more"]').exists()).toBe(false)
  })
})
