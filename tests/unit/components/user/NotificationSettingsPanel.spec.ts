import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import NotificationSettingsPanel from '@/components/user/NotificationSettingsPanel.vue'
import { useAuthStore } from '@/stores/auth'

const PButtonStub = defineComponent({
  inheritAttrs: false,
  template: '<button v-bind="$attrs"><slot /></button>',
})

describe('NotificationSettingsPanel', () => {
  beforeEach(() => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const authStore = useAuthStore()
    authStore.token = 'token'
    authStore.isAuthenticated = true
  })

  afterEach(() => vi.restoreAllMocks())

  it('loads notification preferences and saves one category independently', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      if (url.includes('/push/config')) {
        return new Response(JSON.stringify({ data: { enabled: false, subscription_count: 0 } }), { status: 200 })
      }
      if (url.includes('/digest-preference')) {
        return new Response(JSON.stringify({ data: { frequency: 'off', email_configured: true } }), { status: 200 })
      }
      if (init?.method === 'PUT') {
        return new Response(JSON.stringify({ data: [] }), { status: 200 })
      }
      return new Response(JSON.stringify({
        data: [{ category: 'mention', event_type: 'comment_mention', enabled: false }],
      }), { status: 200 })
    })
    const wrapper = mount(NotificationSettingsPanel, { global: { stubs: { PButton: PButtonStub } } })
    await flushPromises()

    expect(wrapper.text()).toContain('控制哪些互动事件会出现在通知中心。')
    expect(wrapper.text()).toContain('有人点赞你的评论或话题时通知你。')
    expect(wrapper.text()).toContain('账号安全和关键权限变化始终通知你，无法关闭。')
    expect(wrapper.get('[data-test="notification-push-state"]').text()).toBe('不可用')
    expect(wrapper.get('[data-test="notification-like-state"]').text()).toBe('开启')
    expect(wrapper.text()).not.toContain('关注、标记和话题状态变化时提醒。')
    expect(wrapper.text()).not.toContain('私信')
    expect(wrapper.find('[data-test="notification-mention"]').element.parentElement?.parentElement?.classList.contains('settings-block__control')).toBe(true)
    const mentionToggle = wrapper.get('[data-test="notification-mention"]')
    expect((mentionToggle.element as HTMLInputElement).checked).toBe(false)
    expect(mentionToggle.attributes('role')).toBe('switch')
    expect(mentionToggle.attributes('aria-checked')).toBe('false')
    expect(wrapper.get('[data-test="notification-mention-state"]').text()).toBe('关闭')

    const likeToggle = wrapper.get('[data-test="notification-like"]')
    await likeToggle.setValue(false)
    await flushPromises()

    expect(likeToggle.attributes('aria-checked')).toBe('false')
    expect(wrapper.get('[data-test="notification-like-state"]').text()).toBe('关闭')
    expect(fetchMock).toHaveBeenLastCalledWith('/api/v1/notifications/preferences', expect.objectContaining({
      method: 'PUT',
      body: expect.stringContaining('comment_like'),
    }))
    expect(wrapper.text()).toContain('点赞提醒已保存')

    const digestSelect = wrapper.get('[data-test="notification-digest-select"]')
    await digestSelect.setValue('weekly')
    await flushPromises()
    expect(fetchMock).toHaveBeenLastCalledWith('/api/v1/notifications/digest-preference', expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ frequency: 'weekly' }),
    }))
    expect(wrapper.text()).toContain('邮件摘要设置已保存')
  })

  it('keeps the preference controls visible when saving fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      if (url.includes('/push/config')) {
        return new Response(JSON.stringify({ data: { enabled: false, subscription_count: 0 } }), { status: 200 })
      }
      if (url.includes('/digest-preference')) {
        return new Response(JSON.stringify({ data: { frequency: 'off', email_configured: false } }), { status: 200 })
      }
      if (init?.method === 'PUT') {
        return new Response(null, { status: 503 })
      }
      return new Response(JSON.stringify({ data: [] }), { status: 200 })
    })
    const wrapper = mount(NotificationSettingsPanel, { global: { stubs: { PButton: PButtonStub } } })
    await flushPromises()

    await wrapper.get('[data-test="notification-like"]').setValue(false)
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain('通知偏好保存失败')
    expect(wrapper.find('[data-test="notification-like"]').exists()).toBe(true)
    expect((wrapper.get('[data-test="notification-like"]').element as HTMLInputElement).checked).toBe(true)
  })
  it('shows a retry action when preferences cannot be loaded', async () => {
    let prefCalls = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes('/push/config')) {
        return new Response(JSON.stringify({ data: { enabled: false, subscription_count: 0 } }), { status: 200 })
      }
      if (url.includes('/digest-preference')) {
        return new Response(JSON.stringify({ data: { frequency: 'off', email_configured: false } }), { status: 200 })
      }
      prefCalls += 1
      if (prefCalls === 1) {
        return new Response(null, { status: 503 })
      }
      return new Response(JSON.stringify({ data: [] }), { status: 200 })
    })
    const wrapper = mount(NotificationSettingsPanel, { global: { stubs: { PButton: PButtonStub } } })
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain('通知偏好加载失败')
    await wrapper.get('[data-test="notification-settings-retry"]').trigger('click')
    await flushPromises()

    expect(prefCalls).toBe(2)
    expect(wrapper.find('[data-test="notification-like"]').exists()).toBe(true)
  })
})
