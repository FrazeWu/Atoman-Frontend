import { describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent } from 'vue'

import { resolveActiveSectionByScroll, resolveInitialSettingSection } from '@/views/setting/settingAccessSections'
import SettingAccessView from '@/views/setting/SettingAccessView.vue'
import SettingManagementOverview from '@/components/setting/SettingManagementOverview.vue'
import { moduleNavOrder } from '@/config/moduleRooms'

const routerMocks = vi.hoisted(() => ({
  route: { path: '/site/setting', hash: '', query: {} },
  replace: vi.fn(),
  push: vi.fn(),
}))

const siteAccessState = {
  loaded: true,
  loading: false,
  access: {
    version: 1,
    modules: {
      feed: { enabled: true, features: { 'subscription.manage': true } },
      music: { enabled: true, features: { 'music.submit': true, 'music.review': true } },
      blog: { enabled: true, features: { 'post.create': true, 'channel.manage': true } },
      books: { enabled: false, features: {} },
      forum: { enabled: true, features: { 'topic.create': true, 'category.request': true } },
      debate: { enabled: true, features: { 'debate.create': true, 'argument.create': true } },
      timeline: { enabled: true, features: { 'timeline.edit': true } },
      podcast: { enabled: true, features: { 'podcast.publish': true } },
      video: { enabled: true, features: { 'video.publish': true } },
    },
    settings: {
      feed: { full_text_mode: 'per_source', allow_manage_sources: true, allow_add_source: true },
      blog: { comment_mode: 'authenticated' },
      forum: {
        allow_category_request: true,
        moderator_permissions: { review_category_request: true, pin_topic: true, lock_topic: true },
      },
    },
  },
  load: async () => undefined,
  save: async () => undefined,
}

const authState = { token: 'admin-token', user: { role: 'owner' } }

vi.mock('vue-router', () => ({
  useRoute: () => routerMocks.route,
  useRouter: () => routerMocks,
}))

vi.mock('@/stores/siteAccess', () => ({ useSiteAccessStore: () => siteAccessState }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => authState }))

const stubs = {
  PSectionHeader: defineComponent({ template: '<header><slot /></header>' }),
  PButton: defineComponent({
    props: ['to', 'loading'],
    emits: ['click'],
    template: '<button @click="$emit(\'click\')"><slot /></button>',
  }),
  SettingUsersView: defineComponent({ template: '<div data-test="users-management">用户管理</div>' }),
  SettingCommunityView: defineComponent({ template: '<div data-test="community-management">社区管理</div>' }),
  SettingAnnouncementsView: defineComponent({ template: '<div data-test="announcements-management">公告管理</div>' }),
  SettingMailAdminPanel: defineComponent({ template: '<div data-test="mail-management">邮件管理</div>' }),
  SettingObservabilityPanel: defineComponent({ template: '<div data-test="observability-management">运行监控</div>' }),
  SettingFeedSourcePanel: defineComponent({ template: '<div>订阅源面板</div>' }),
  SettingForumModeratorPanel: defineComponent({ template: '<div>版主管理面板</div>' }),
  PaperApplicationReview: defineComponent({ template: '<div data-test="papers-review-panel">论文申请审核</div>' }),
  SettingMusicReviewPanel: defineComponent({ template: '<div data-test="music-review-panel">音乐审核面板</div>' }),
  PSheet: defineComponent({
    props: ['show'],
    template: '<div v-if="show" data-test="detail-sheet"><slot /></div>',
  }),
}

describe('SettingAccessView section sync', () => {
  it('uses the latest section above the viewport anchor as active', () => {
    const positions = [
      { key: 'feed', top: 320 },
      { key: 'music', top: 980 },
      { key: 'blog', top: 1640 },
      { key: 'forum', top: 2300 },
    ] as const

    expect(resolveActiveSectionByScroll(positions, 0, 180)).toBe('feed')
    expect(resolveActiveSectionByScroll(positions, 900, 180)).toBe('music')
    expect(resolveActiveSectionByScroll(positions, 1700, 180)).toBe('blog')
    expect(resolveActiveSectionByScroll(positions, 2500, 180)).toBe('forum')
  })

  it('resolves module hashes from the route', () => {
    expect(resolveInitialSettingSection('#module-music')).toBe('music')
    expect(resolveInitialSettingSection('#detail-feed')).toBe('feed')
    expect(resolveInitialSettingSection('')).toBeNull()
  })

  it('opens module details from the lower management area', async () => {
    const wrapper = mount(SettingAccessView, {
      global: {
        stubs: {
          ...stubs,
        },
      },
    })

    expect(wrapper.findAll('.setting-access__module-card')).toHaveLength(moduleNavOrder.length)
    expect(wrapper.findAll('.setting-access__module-body')).toHaveLength(0)
    await wrapper.get('[data-test="module-manage-music"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-test="detail-sheet"]').text()).toContain('音乐审核面板')
    expect(routerMocks.replace).toHaveBeenCalled()
  })

  it('shows Papers review only inside its admin module detail sheet', async () => {
    routerMocks.route.hash = ''
    const wrapper = mount(SettingAccessView, { global: { stubs } })
    expect(wrapper.find('[data-test="papers-review-panel"]').exists()).toBe(false)
    await wrapper.get('[data-test="module-manage-papers"]').trigger('click')
    expect(wrapper.get('[data-test="detail-sheet"]').find('[data-test="papers-review-panel"]').exists()).toBe(true)
    expect(routerMocks.replace).toHaveBeenCalledWith({ path: '/site/setting', query: {}, hash: '#detail-papers' })
    await wrapper.get('[aria-label="关闭详情"]').trigger('click')
    expect(wrapper.find('[data-test="papers-review-panel"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('opens the Papers admin review deep link', async () => {
    routerMocks.route.hash = '#detail-papers'
    const wrapper = mount(SettingAccessView, { global: { stubs } })
    expect(wrapper.get('[data-test="detail-sheet"]').find('[data-test="papers-review-panel"]').exists()).toBe(true)
    wrapper.unmount()
    routerMocks.route.hash = ''
  })

  it('keeps the top section limited to module switches', () => {
    const wrapper = mount(SettingAccessView, { global: { stubs } })

    expect(wrapper.findComponent(SettingManagementOverview).findAll('.setting-management-overview__quick')).toHaveLength(0)
    expect(wrapper.findComponent(SettingManagementOverview).findAll('[data-test^="module-detail-"]')).toHaveLength(0)
  })

  it('keeps the requested single-page management order', () => {
    const wrapper = mount(SettingAccessView, { global: { stubs } })
    const sections = wrapper.findAll('.setting-access__management-section')
    expect(sections.map((section) => section.attributes('id'))).toEqual([
      'module-access',
      'users',
      'community',
      'announcements',
      'mail',
      'observability',
      'module-management',
    ])
    expect(wrapper.findAll('.setting-access__module-card').map((section) => section.attributes('id'))).toHaveLength(moduleNavOrder.length)
  })

  it('keeps a unified switch for podcast and saves its visibility', async () => {
    const save = vi.fn(async () => undefined)
    siteAccessState.save = save
    const wrapper = mount(SettingAccessView, { global: { stubs } })

    await flushPromises()
    const podcastToggle = wrapper.get('[data-test="module-enabled-podcast"]')
    await podcastToggle.setValue(false)
    const saveButton = wrapper.findAll('.setting-access__actions button').find((b) => b.text().includes('保存设置'))
    expect(saveButton).toBeDefined()
    await saveButton!.trigger('click')

    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0]?.[0]?.modules?.podcast?.enabled).toBe(false)
    expect(save.mock.calls[0]?.[1]).toBe('admin-token')
  })

  it('opens debate detail management panel and saves clamped debate thresholds', async () => {
    const save = vi.fn(async () => undefined)
    siteAccessState.save = save
    const wrapper = mount(SettingAccessView, { global: { stubs } })

    await wrapper.get('[data-test="module-manage-debate"]').trigger('click')
    await wrapper.get('[data-test="debate-setting-conclusion-min-votes"]').setValue('8')
    await wrapper.get('[data-test="debate-setting-conclusion-threshold-percent"]').setValue('80')
    await wrapper.get('[data-test="debate-setting-challenge-min-votes"]').setValue('2')

    const saveButton = wrapper.findAll('.setting-access__actions button').find((b) => b.text().includes('保存设置'))
    expect(saveButton).toBeDefined()
    await saveButton!.trigger('click')

    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0]?.[0]?.settings?.debate).toEqual({
      conclusion_min_votes: 8,
      conclusion_threshold_percent: 80,
      challenge_min_votes: 3,
    })
  })

  it('skips background scrollIntoView when opening a detail sheet from hash', async () => {
    const originalScrollIntoView = HTMLElement.prototype.scrollIntoView
    const scrollIntoView = vi.fn()
    HTMLElement.prototype.scrollIntoView = scrollIntoView
    routerMocks.route.hash = '#detail-debate'
    try {
      const wrapper = mount(SettingAccessView, { global: { stubs } })
      await flushPromises()
      expect(wrapper.find('[data-test="detail-sheet"]').exists()).toBe(true)
      expect(scrollIntoView).not.toHaveBeenCalled()
    } finally {
      routerMocks.route.hash = ''
      if (originalScrollIntoView) {
        HTMLElement.prototype.scrollIntoView = originalScrollIntoView
      } else {
        delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView
      }
    }
  })
})
