import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import DebateMyView from '@/views/debate/DebateMyView.vue'
import { useAuthStore } from '@/stores/auth'
import { useDebateStore } from '@/stores/debate'

const HubStub = { props: ['links', 'authenticated', 'title'], template: '<div><slot /></div>' }

function mountView() {
  return mount(DebateMyView, {
    global: { stubs: { PModulePersonalHub: HubStub, PEmpty: { props: ['title'], template: '<p data-test="empty">{{ title }}</p>' } } },
  })
}

describe('DebateMyView 关注的辩题', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    const authStore = useAuthStore()
    authStore.isAuthenticated = true
    authStore.user = { uuid: 'user-1', username: 'fafa' } as never
  })

  it('登录后加载并列出关注的辩题，链接到辩题详情', async () => {
    const store = useDebateStore()
    vi.spyOn(store, 'fetchDebates').mockResolvedValue(true)
    const fetchFollowed = vi.spyOn(store, 'fetchFollowedDebates').mockImplementation(async () => {
      store.followedDebates = [{ id: 'd1', title: '关注的辩题一' } as never, { id: 'd2', title: '关注的辩题二' } as never]
      return true
    })

    const wrapper = mountView()
    await flushPromises()

    expect(fetchFollowed).toHaveBeenCalledWith({ page: 1, pageSize: 50 })
    const links = wrapper.get('[data-test="debate-my-followed"]').findAllComponents(RouterLinkStub)
    expect(links.map((link) => link.props('to'))).toEqual(['/debate/d1', '/debate/d2'])
    expect(links.map((link) => link.text())).toEqual(['关注的辩题一', '关注的辩题二'])
  })

  it('没有关注时显示空状态', async () => {
    const store = useDebateStore()
    vi.spyOn(store, 'fetchDebates').mockResolvedValue(true)
    vi.spyOn(store, 'fetchFollowedDebates').mockResolvedValue(true)

    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.get('[data-test="debate-my-followed"] [data-test="empty"]').text()).toBe('暂无关注的辩题')
  })
})
