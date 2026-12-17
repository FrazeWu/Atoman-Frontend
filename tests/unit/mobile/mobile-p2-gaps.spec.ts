import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent } from 'vue'
import { describe, expect, it, vi } from 'vitest'

const mockRoute = { path: '/dm/conv-1', fullPath: '/dm/conv-1', params: { id: 'conv-1' }, query: {} }
const mockRouter = { push: vi.fn(), replace: vi.fn(), back: vi.fn() }

vi.mock('vue-router', () => ({
  useRoute: () => mockRoute,
  useRouter: () => mockRouter,
  RouterLink: defineComponent({
    props: ['to'],
    template: '<a :href="typeof to === \'string\' ? to : \'\'"><slot /></a>',
  }),
  RouterView: defineComponent({ template: '<div />' }),
}))

import DebateHallView from '@mobile/views/debate/DebateHallView.vue'
import MessageChatMobileView from '@mobile/views/messages/MessageChatMobileView.vue'
import ProfileMobileView from '@mobile/views/me/ProfileMobileView.vue'
import { useAuthStore } from '@/stores/auth'
import { useDMStore } from '@/stores/dm'
import { useUserBlocksStore } from '@/stores/userBlocks'

describe('Mobile P2 gaps coverage', () => {
  it('DebateHallView filters topics by search query and tag chips', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(DebateHallView, {
      props: {
        initialTopics: [
          { id: '1', title: '开源许可争议', description: 'GPL 与 MIT', affirmativeCount: 3, negativeCount: 1, tags: ['开源'] },
          { id: '2', title: '城市交通规划', description: '公交优先', affirmativeCount: 5, negativeCount: 2, tags: ['城市'] },
        ],
      },
      global: {
        plugins: [pinia],
        stubs: {
          'router-link': { props: ['to'], template: '<a><slot /></a>' },
          MIcon: true,
          MButton: { template: '<button @click="$emit(\'click\', $event)"><slot /></button>' },
          MGuestCard: true,
        },
      },
    })

    expect(wrapper.findAll('[data-testid="debate-topic-card"]')).toHaveLength(2)

    await wrapper.get('[data-testid="debate-tag-开源"]').trigger('click')
    expect(wrapper.findAll('[data-testid="debate-topic-card"]')).toHaveLength(1)
    expect(wrapper.text()).toContain('开源许可争议')

    await wrapper.get('[data-testid="debate-tag-all"]').trigger('click')
    await wrapper.get('[data-testid="debate-search-input"]').setValue('城市')
    await wrapper.get('form.debate-hall-search').trigger('submit')
    expect(wrapper.findAll('[data-testid="debate-topic-card"]')).toHaveLength(1)
    expect(wrapper.text()).toContain('城市交通规划')
  })

  it('MessageChatMobileView shows retry banner and preserves draft on send failure', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const dmStore = useDMStore(pinia)
    vi.spyOn(dmStore, 'openConversation').mockResolvedValue(undefined as any)
    const sendSpy = vi.spyOn(dmStore, 'sendActiveMessage')
      .mockRejectedValueOnce(new Error('网络超时'))
      .mockResolvedValueOnce(undefined as any)

    const wrapper = mount(MessageChatMobileView, {
      global: {
        plugins: [pinia],
        stubs: {
          MAvatar: true,
          MIcon: true,
          MButton: {
            props: ['disabled'],
            template: '<button :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>',
          },
          MInput: {
            props: ['modelValue', 'disabled'],
            emits: ['update:modelValue'],
            template: '<input :value="modelValue" :disabled="disabled" @input="$emit(\'update:modelValue\', $event.target.value)" />',
          },
        },
      },
    })
    await flushPromises()

    await wrapper.get('[data-testid="chat-input"] input').setValue('你好世界')
    await wrapper.get('[data-testid="chat-send-btn"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="chat-send-error"]').text()).toContain('网络超时')
    expect((wrapper.get('[data-testid="chat-input"] input').element as HTMLInputElement).value).toBe('你好世界')

    await wrapper.get('.chat-retry-btn').trigger('click')
    await flushPromises()
    expect(sendSpy).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="chat-send-error"]').exists()).toBe(false)
  })

  it('ProfileMobileView links to blocked users settings and hydrates block list', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const authStore = useAuthStore(pinia)
    authStore.isAuthenticated = true
    authStore.token = 'jwt-token'
    authStore.user = { id: 1, uuid: 'u-1', username: 'alice', email: 'a@b.c' } as any
    const userBlocksStore = useUserBlocksStore(pinia)
    const fetchBlocksSpy = vi.spyOn(userBlocksStore, 'fetchBlockedUsers').mockResolvedValue(undefined as any)

    const wrapper = mount(ProfileMobileView, {
      global: {
        plugins: [pinia],
        stubs: {
          MAvatar: true,
          MIcon: true,
          MButton: true,
          MSheet: true,
          MGuestCard: true,
        },
      },
    })
    await flushPromises()

    expect(fetchBlocksSpy).toHaveBeenCalled()
    expect(wrapper.get('[data-testid="settings-blocked-users-link"]').attributes('href')).toBe('/users/alice/settings')
  })
})
