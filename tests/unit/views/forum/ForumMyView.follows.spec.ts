import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { describe, expect, it, vi } from 'vitest'

import ForumMyView from '@/views/forum/ForumMyView.vue'
import { useAuthStore } from '@/stores/auth'
import { useForumStore } from '@/stores/forum'

const HubStub = {
  props: ['links', 'columns', 'unauthDescription'],
  template: '<div><slot /></div>',
}

describe('ForumMyView 关注列表', () => {
  it('话题关注链接到话题详情，分类与标签保持列表筛选', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const authStore = useAuthStore()
    authStore.isAuthenticated = true
    authStore.user = { uuid: 'user-2', username: 'reader', email: 'r@example.com' }
    const forumStore = useForumStore()
    vi.spyOn(forumStore, 'fetchFollows').mockResolvedValue(undefined)
    forumStore.follows = [
      { id: 'f1', user_id: 'user-2', target_type: 'topic', target_key: 'topic-1', created_at: '', updated_at: '' },
      { id: 'f2', user_id: 'user-2', target_type: 'category', target_key: 'cat 1', created_at: '', updated_at: '' },
      { id: 'f3', user_id: 'user-2', target_type: 'tag', target_key: 'go', created_at: '', updated_at: '' },
    ]

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<div />' } }],
    })
    await router.push('/')
    await router.isReady()

    const wrapper = mount(ForumMyView, {
      global: { plugins: [pinia, router], stubs: { PModulePersonalHub: HubStub } },
    })
    await flushPromises()

    const links = wrapper.findAllComponents(RouterLinkStub)
    expect(links.map((link) => link.props('to'))).toEqual([
      '/forum/topic/topic-1',
      '/forum?category=cat%201',
      '/forum?tag=go',
    ])
    expect(links[0].text()).toBe('已关注的话题')
    expect(links[1].text()).toBe('分类 · cat 1')
  })
})
