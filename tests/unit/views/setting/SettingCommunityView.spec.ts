import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import SettingCommunityView from '@/views/setting/SettingCommunityView.vue'

describe('SettingCommunityView', () => {
  it('opens the unified queue first and switches between moderation, users and groups', async () => {
    const wrapper = mount(SettingCommunityView, { global: { stubs: {
      SettingModerationQueuePanel: { template: '<div>统一待处理队列</div>' },
      SettingForumModerationPanel: { template: '<div>举报列表</div>' },
      SettingForumUserModerationPanel: { template: '<div>处罚历史</div>' },
      SettingForumGroupPanel: { template: '<div>用户组设置</div>' },
      SettingBookReportsPanel: { template: '<div>书籍举报队列</div>' },
      SettingBlogReportsPanel: { template: '<div>博客举报队列</div>' },
      SettingContentReportsPanel: { template: '<div>内容举报队列</div>' },
    } } })
    expect(wrapper.text()).toContain('统一待处理队列')
    expect(wrapper.find('[data-test="community-tab-moderation"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="community-tab-book-reports"]').exists()).toBe(false)
    await wrapper.get('[data-test="community-tab-more"]').trigger('click')
    await wrapper.get('[data-test="community-tab-moderation"]').trigger('click')
    expect(wrapper.text()).toContain('举报列表')
    await wrapper.get('[data-test="community-tab-users"]').trigger('click')
    expect(wrapper.text()).toContain('处罚历史')
    await wrapper.get('[data-test="community-tab-groups"]').trigger('click')
    expect(wrapper.text()).toContain('用户组设置')
    await wrapper.get('[data-test="community-tab-book-reports"]').trigger('click')
    expect(wrapper.text()).toContain('书籍举报队列')
    await wrapper.get('[data-test="community-tab-blog-reports"]').trigger('click')
    expect(wrapper.text()).toContain('博客举报队列')
    await wrapper.get('[data-test="community-tab-content-reports"]').trigger('click')
    expect(wrapper.text()).toContain('内容举报队列')
    expect(wrapper.get('[data-test="community-tab-more"]').classes()).toContain('active')
    await wrapper.get('[data-test="community-tab-queue"]').trigger('click')
    expect(wrapper.text()).toContain('统一待处理队列')
  })
})
