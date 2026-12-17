import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import PortalView from '@/views/portal/PortalView.vue'
import { useAuthStore } from '@/stores/auth'

const { routerReplace } = vi.hoisted(() => ({ routerReplace: vi.fn() }))

type ObserverCallback = (entries: IntersectionObserverEntry[]) => void

let observeImmediately = true
let activeObserver: TestIntersectionObserver | undefined

class TestIntersectionObserver {
  private readonly callback: ObserverCallback
  private readonly targets = new Set<Element>()

  constructor(callback: ObserverCallback) {
    this.callback = callback
    activeObserver = this
  }

  observe(target: Element) {
    this.targets.add(target)
    if (observeImmediately) this.trigger()
  }

  unobserve(target: Element) {
    this.targets.delete(target)
  }

  disconnect() {
    this.targets.clear()
  }

  trigger() {
    this.callback([...this.targets].map((target) => ({
      isIntersecting: true,
      target,
    } as IntersectionObserverEntry)))
  }
}

vi.mock('vue-router', () => ({
  useRouter: () => ({ replace: routerReplace }),
  RouterLink: {
    props: ['to'],
    template: '<a :href="to"><slot /></a>',
  },
}))

vi.mock('@/composables/useApi', () => ({
  useApi: () => ({ url: '/api/v1' }),
  useApiUrl: () => '/api/v1',
}))

vi.mock('@/stores/siteAccess', () => ({
  useSiteAccessStore: () => ({
    isModuleVisible: () => true,
  }),
}))

const featured = [
  {
    id: 'post-1',
    module: 'blog',
    kind: 'post',
    title: '第一篇文章',
    summary: '文章摘要',
    image_url: 'https://example.com/post-1.jpg',
    target_path: '/posts/1',
    score: 10,
    score_label: '热门',
  },
  {
    id: 'post-2',
    module: 'blog',
    kind: 'post',
    title: '第二篇文章',
    summary: '文章摘要',
    image_url: '',
    target_path: '/posts/2',
    score: 9,
    score_label: '热门',
  },
  {
    id: 'post-3',
    module: 'blog',
    kind: 'post',
    title: '第三篇文章',
    summary: '文章摘要',
    image_url: '',
    target_path: '/posts/3',
    score: 8,
    score_label: '热门',
  },
  {
    id: 'album-1',
    module: 'music',
    kind: 'album',
    title: '一张专辑',
    summary: '专辑摘要',
    image_url: 'https://example.com/album-1.jpg',
    target_path: '/albums/1',
    score: 7,
    score_label: '热门',
  },
]

const flushPortal = async () => {
  await vi.advanceTimersByTimeAsync(7000)
  await vi.runOnlyPendingTimersAsync()
  await flushPromises()
  await vi.dynamicImportSettled()
  await flushPromises()
}

describe('PortalView', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    routerReplace.mockReset()
    observeImmediately = true
    activeObserver = undefined
    vi.stubGlobal('IntersectionObserver', TestIntersectionObserver)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          featured,
          sections: [
            { module: 'blog', title: '热门文章', items: featured.slice(0, 3) },
            { module: 'music', title: '热门音乐', items: featured.slice(3) },
          ],
        },
      }),
    }))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it.each([
    { label: 'HTTP 200 空正文', status: 200, body: '' },
    { label: '缺少数据', status: 200, body: '{}' },
    { label: '数据为空', status: 200, body: '{"data":null}' },
    { label: '模块列表无效', status: 200, body: '{"data":{"featured":[],"sections":null}}' },
    { label: '模块内容无效', status: 200, body: '{"data":{"featured":[],"sections":[{"items":null}]}}' },
    { label: 'HTTP 404', status: 404, body: '{}' },
  ])('$label 显示错误，重试成功后恢复内容', async ({ status, body }) => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(body, { status }))
    const wrapper = mount(PortalView, { global: { stubs: { PButton: true } } })
    await flushPortal()

    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('还没有可展示的热点内容')

    await wrapper.get('.p-content-progress__retry-link').trigger('click')
    await flushPortal()

    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('第一篇文章')
    wrapper.unmount()
  })

  it('有效的空列表仍展示正常空状态', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({
      data: { featured: [], sections: [] },
    }), { status: 200 }))
    const wrapper = mount(PortalView, { global: { stubs: { PButton: true } } })
    await flushPortal()

    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('还没有可展示的热点内容')
    wrapper.unmount()
  })

  it('在热门内容加载期间预留每个模块的稳定区块', () => {
    observeImmediately = false

    const wrapper = mount(PortalView, {
      global: {
        stubs: {
          PButton: true,
          RouterLink: {
            props: ['to'],
            template: '<a :href="to"><slot /></a>',
          },
        },
      },
    })

    expect(wrapper.find('.portal-hot__loading-sections').exists()).toBe(true)
    expect(wrapper.findAll('.portal-hot__loading-section')).toHaveLength(5)
    expect(wrapper.find('.portal-hot__loading-section--video').exists()).toBe(true)
    expect(wrapper.find('.portal-hot__section-placeholder--video').exists()).toBe(true)

    wrapper.unmount()
  })

  it('只在模块接近视口时挂载内容卡片', async () => {
    observeImmediately = false

    const wrapper = mount(PortalView, {
      global: {
        stubs: {
          PButton: true,
          RouterLink: {
            props: ['to'],
            template: '<a :href="to"><slot /></a>',
          },
        },
      },
    })

    await flushPortal()

    expect(wrapper.findAll('.portal-hot__section-placeholder')).toHaveLength(2)
    expect(wrapper.find('.portal-hot__section-placeholder--blog').exists()).toBe(true)
    expect(wrapper.findAll('.portal-hot__card-link')).toHaveLength(0)

    activeObserver?.trigger()
    await flushPromises()

    expect(wrapper.findAll('.portal-hot__section-placeholder')).toHaveLength(0)
    expect(wrapper.text()).toContain('第一篇文章')
  })

  it('不渲染焦点精选，并在模块区保留后端返回的内容', async () => {
    const wrapper = mount(PortalView, {
      global: {
        stubs: {
          PButton: true,
          RouterLink: {
            props: ['to'],
            template: '<a :href="to"><slot /></a>',
          },
        },
      },
    })

    await flushPortal()

    expect(wrapper.find('.portal-hot__recommendations').exists()).toBe(false)
    expect(wrapper.findAll('.portal-hot__section')).toHaveLength(2)
    for (const item of featured) {
      expect(wrapper.text()).toContain(item.title)
    }
    expect(wrapper.find('.portal-hot__hero-badge').exists()).toBe(true)
    expect(wrapper.find('.portal-hot__badge-dot').exists()).toBe(true)
    expect(wrapper.find('.portal-hot__hero-title').text()).toContain('阅读、音乐与思辨空间')
    expect(wrapper.find('.portal-hot__hero-actions').exists()).toBe(true)
    expect(wrapper.find('.portal-hot__secondary-btn').attributes('href')).toBe('#sections')
  })

  it('使用后端返回的艺人和真实统计渲染热门音乐', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          featured: featured.slice(0, 3),
          sections: [
            {
              module: 'music',
              title: '热门音乐',
              items: [{
                ...featured[3],
                id: 'album-backend-metadata',
                title: '后端专辑',
                summary: '不应作为艺人名称使用',
                artists: [{ id: 'artist-1', name: '真实艺人' }],
                play_count: 321,
                bookmark_count: 12,
                published_at: '2024-06-01T00:00:00Z',
              }],
            },
          ],
        },
      }),
    } as Response)

    const wrapper = mount(PortalView, {
      global: {
        stubs: {
          PButton: true,
          RouterLink: {
            props: ['to'],
            template: '<a :href="to"><slot /></a>',
          },
        },
      },
    })
    await flushPortal()

    const card = wrapper.get('.portal-hot__music-grid .music-album-card')
    expect(card.get('.artist-link').text()).toBe('真实艺人')
    expect(card.get('.artist-link').attributes('href')).toBe('/music/artist/artist-1')
    expect(card.findAll('.stat-val').map((stat) => stat.text())).toEqual(['321', '12'])
    expect(card.get('.music-summary').text()).toContain('2024')
  })

  it('作者头像缺失时使用频道封面', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          featured,
          sections: [
            {
              module: 'blog',
              title: '热门文章',
              items: [{
                ...featured[0],
                id: 'blog-channel-fallback',
                author_name: '频道作者',
                author_username: 'channel-owner',
                author_avatar_url: '',
                source_image_url: 'https://example.com/channel-owner.png',
              }],
            },
          ],
        },
      }),
    } as Response)

    const wrapper = mount(PortalView, {
      global: {
        stubs: {
          PButton: true,
          RouterLink: {
            props: ['to'],
            template: '<a :href="to"><slot /></a>',
          },
        },
      },
    })
    await flushPortal()

    expect(wrapper.get('img[alt="频道作者 的头像"]').attributes('src')).toContain('/channel-owner.png')
  })

  it('在博客与订阅模块区展示作者和来源头像', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          featured,
          sections: [
            {
              module: 'blog',
              title: '热门文章',
              items: [{
                ...featured[0],
                id: 'blog-with-author',
                author_name: '门户作者',
                author_username: 'portal-author',
                author_avatar_url: 'https://example.com/portal-author.png',
              }],
            },
            {
              module: 'feed',
              title: '订阅热读',
              items: [{
                ...featured[1],
                id: 'feed-with-source',
                module: 'feed',
                source_name: '技术周刊',
                source_image_url: 'https://example.com/weekly.png',
              }],
            },
          ],
        },
      }),
    } as Response)

    const wrapper = mount(PortalView, {
      global: {
        stubs: {
          PButton: true,
          RouterLink: {
            props: ['to'],
            template: '<a :href="to"><slot /></a>',
          },
        },
      },
    })
    await flushPortal()

    expect(wrapper.get('img[alt="门户作者 的头像"]').attributes('src')).toContain('/portal-author.png')
    expect(wrapper.get('img[alt="技术周刊 的网站图标"]').attributes('src')).toContain('/weekly.png')
  })

  it('模块按首页顺序展示，标题简化为模块名并限制四条内容', async () => {
    const blogItems = Array.from({ length: 6 }, (_, index) => ({
      ...featured[0],
      id: `blog-${index + 1}`,
      title: `文章 ${index + 1}`,
      target_path: `/posts/${index + 1}`,
    }))
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          featured: [],
          sections: [
            { module: 'music', title: '热门音乐', items: featured.slice(3) },
            { module: 'blog', title: '热门文章', items: blogItems },
          ],
        },
      }),
    } as Response)

    const wrapper = mount(PortalView, {
      global: {
        stubs: {
          PButton: true,
          RouterLink: {
            props: ['to'],
            template: '<a :href="to"><slot /></a>',
          },
        },
      },
    })
    await flushPortal()

    expect(wrapper.findAll('.portal-hot__card-link')).toHaveLength(4)
    expect(wrapper.findAll('.portal-hot__section-head h2').map((heading) => heading.text())).toEqual(['博客', '音乐'])
  })

  it('登录用户访问首页时不跳转到订阅页', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore(pinia).isAuthenticated = true

    mount(PortalView, {
      global: {
        plugins: [pinia],
        stubs: { PButton: true, RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } },
      },
    })
    await flushPortal()

    expect(routerReplace).not.toHaveBeenCalled()
  })

})
