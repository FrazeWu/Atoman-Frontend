import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import SearchSurface from '@/components/search/SearchSurface.vue'

describe('SearchSurface.vue', () => {
  it('renders header, input, actions and dropdown states', async () => {
    const wrapper = mount(SearchSurface, {
      props: {
        query: 'ye',
        open: true,
        eyebrow: 'Artist Search',
        status: '结果 1',
        placeholder: '搜索艺术家...',
        inputTestId: 'search-input',
        loading: false,
      },
      slots: {
        results: '<button data-testid="result-item">Ye</button>',
        actions: '<button data-testid="action-item">添加</button>',
      },
    })

    expect(wrapper.text()).toContain('Artist Search')
    expect(wrapper.text()).toContain('结果 1')
    expect(wrapper.find('[data-testid="search-input"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="result-item"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="action-item"]').exists()).toBe(true)
  })

  it('shows hint and loading states in dropdown', async () => {
    const wrapper = mount(SearchSurface, {
      props: {
        query: '',
        open: true,
        eyebrow: 'Explore Search',
        status: '搜索专辑或艺术家',
        placeholder: '搜索...',
        hint: '输入名称开始搜索',
        loading: true,
      },
    })

    expect(wrapper.text()).toContain('搜索中...')
    await wrapper.setProps({ loading: false })
    expect(wrapper.text()).toContain('输入名称开始搜索')
  })

  it('does not render empty dropdown shell by default', async () => {
    const wrapper = mount(SearchSurface, {
      props: {
        query: '',
        open: true,
        eyebrow: 'Artist Search',
        status: '浏览全部',
        placeholder: '搜索艺术家...',
      },
    })

    expect(wrapper.find('[data-testid="search-surface-dropdown"]').exists()).toBe(false)
  })

  it('uses compact state before opening', async () => {
    const wrapper = mount(SearchSurface, {
      props: {
        query: '',
        open: false,
        compact: true,
        eyebrow: 'Artist Search',
        status: '浏览全部',
      },
    })

    expect(wrapper.find('.search-frame').classes()).toContain('is-compact')
    await wrapper.setProps({ open: true, hint: '输入名称开始搜索' })
    expect(wrapper.find('.search-frame').classes()).not.toContain('is-compact')
  })

  it('gates update:query during IME composition', async () => {
    const wrapper = mount(SearchSurface, {
      props: {
        query: '',
        open: false,
        eyebrow: 'Search',
        inputTestId: 'test-search-input',
      },
    })

    const input = wrapper.find<HTMLInputElement>('[data-testid="test-search-input"]')

    // Simulate compositionstart
    await input.trigger('compositionstart')

    // Simulate typing while composing
    input.element.value = 'wang'
    await input.trigger('input')
    expect(wrapper.emitted('update:query')).toBeUndefined()

    // Simulate compositionend
    await input.trigger('compositionend')
    expect(wrapper.emitted('update:query')).toEqual([['wang']])
  })

  it('sets min-width: 0 on flex search input containers to prevent overflow', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/components/search/SearchSurface.vue'), 'utf8')
    expect(source).toMatch(/\.search-main\s*\{[^}]*min-width:\s*0;/s)
    expect(source).toMatch(/\.search-input-wrapper\s*\{[^}]*min-width:\s*0;/s)
    expect(source).toMatch(/\.search-input\s*\{[^}]*min-width:\s*0;/s)
  })

  it('keeps status inline when eyebrow is empty so fixed-height inputs never shift vertically', async () => {
    const wrapper = mount(SearchSurface, {
      props: {
        query: '测试',
        open: true,
        compact: true,
        eyebrow: '',
        status: '搜索中...',
        loading: true,
      },
    })

    expect(wrapper.find('.search-frame__head').exists()).toBe(false)
    expect(wrapper.get('.search-input-wrapper .search-inline-status').text()).toBe('搜索中...')

    const source = readFileSync(resolve(process.cwd(), 'src/components/search/SearchSurface.vue'), 'utf8')
    expect(source).not.toMatch(/\.search-frame\.is-compact\s+\.search-input-wrapper/)
  })
})
