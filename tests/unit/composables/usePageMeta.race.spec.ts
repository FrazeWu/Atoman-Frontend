import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { clearRouteFallbackTitle, resetRoutePageMeta, usePageMeta } from '@/composables/usePageMeta'

const MetaHost = defineComponent({
  props: {
    title: { type: String, required: true },
    ogType: { type: String, default: undefined },
    schemaType: { type: String, default: undefined },
    image: { type: String, default: undefined },
  },
  setup(props) {
    const { setPageMeta } = usePageMeta()
    setPageMeta({
      title: props.title,
      description: `${props.title} description`,
      canonical: `https://www.atoman.org/test/${encodeURIComponent(props.title)}`,
      ogType: props.ogType,
      schemaType: props.schemaType,
      image: props.image,
    })
    return {}
  },
  template: '<div />',
})

afterEach(() => {
  clearRouteFallbackTitle()
  document.head.innerHTML = ''
  document.title = ''
})

describe('usePageMeta race protection and schema options', () => {
  it('prevents stale unmounting view from clobbering newer view title or route fallback', () => {
    const first = mount(MetaHost, { props: { title: '旧辩题', ogType: 'article', schemaType: 'DiscussionForumPosting' } })
    expect(document.title).toBe('旧辩题 | Atoman')

    const second = mount(MetaHost, { props: { title: '新图书', ogType: 'book', schemaType: 'Book' } })
    expect(document.title).toBe('新图书 | Atoman')
    expect(document.head.querySelector('meta[property="og:type"]')?.getAttribute('content')).toBe('book')
    const jsonLd = JSON.parse(document.head.querySelector('script[type="application/ld+json"]')?.textContent || '{}')
    expect(jsonLd['@type']).toBe('Book')

    // Stale unmount must not wipe second view
    first.unmount()
    expect(document.title).toBe('新图书 | Atoman')

    // Route transition resets fallback without removing <title>
    resetRoutePageMeta('辩论 · Atoman')
    expect(document.title).toBe('辩论 · Atoman')
    expect(document.querySelector('title')).not.toBeNull()
    second.unmount()
    expect(document.title).toBe('辩论 · Atoman')
  })
})
