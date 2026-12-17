import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { describe, expect, it } from 'vitest'
import { useAuthStore } from '@/stores/auth'
import MusicMoreView from '@/views/music/MusicMoreView.vue'

describe('MusicMoreView', () => {
  it('hides guest import CTA and exposes public music pages', () => {
    const wrapper = mount(MusicMoreView, {
      global: {
        stubs: {
          RouterLink: {
            props: ['to'],
            template: '<a :href="String(to)"><slot /></a>',
          },
        },
      },
    })

    expect(wrapper.text()).toContain('更多音乐')
    expect(wrapper.find('a[href="/music/albums"]').text()).toContain('专辑')
    expect(wrapper.find('a[href="/music/artists"]').text()).toContain('艺人')
    expect(wrapper.find('a[href="/music/bookmarks"]').text()).toContain('收藏')
    expect(wrapper.find('a[href="/music/history"]').text()).toContain('历史')
    expect(wrapper.find('a[href="/music/imports"]').exists()).toBe(false)
    expect(wrapper.find('a[href="/music/playlists"]').text()).toContain('歌单')
  })

  it('exposes the import page for authenticated users', () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const authStore = useAuthStore(pinia)
    authStore.isAuthenticated = true

    const wrapper = mount(MusicMoreView, {
      global: {
        plugins: [pinia],
        stubs: {
          RouterLink: {
            props: ['to'],
            template: '<a :href="String(to)"><slot /></a>',
          },
        },
      },
    })

    expect(wrapper.find('a[href="/music/imports"]').text()).toContain('导入')
  })
})
