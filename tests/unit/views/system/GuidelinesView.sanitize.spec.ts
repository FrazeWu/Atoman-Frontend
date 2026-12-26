import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import GuidelinesView from '@/views/system/GuidelinesView.vue'

describe('GuidelinesView sanitizing', () => {
  it('strips scripts and event handlers from guideline markdown', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(new Response(JSON.stringify({ data: {
      slug: 'spam', title: '垃圾信息', version: 1, effective_at: '2027-02-01T00:00:00Z',
      body_md: '正文<script>alert(1)</script><img src=x onerror="alert(2)">',
      versions: [{ version: 1, effective_at: '2027-02-01T00:00:00Z' }],
    } }), { status: 200 }))
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/guidelines/:slug', component: GuidelinesView }] })
    await router.push('/guidelines/spam')
    await router.isReady()
    const wrapper = mount(GuidelinesView, { global: { plugins: [router] } })
    await flushPromises()
    const html = wrapper.get('.guidelines-page__body').html()
    expect(html).toContain('正文')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('onerror')
  })
})
