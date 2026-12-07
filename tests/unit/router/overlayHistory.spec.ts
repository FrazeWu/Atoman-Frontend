import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  canBackOutOfOverlay,
  closeOverlayWithHistoryFallback,
  STUDIO_EDITOR_OVERLAY_PATTERNS,
} from '@/router/overlayHistory'
import BookCatalogRouteSheet from '@/views/books/BookCatalogRouteSheet.vue'
import StudioRouteSheet from '@/components/studio/StudioRouteSheet.vue'
import StudioManagementLayout from '@/views/studio/StudioManagementLayout.vue'

describe('overlay history guards', () => {
  afterEach(() => {
    window.history.replaceState({}, '', '/')
  })

  it('allows router.back() only when history.state.back is outside blocked patterns', () => {
    window.history.pushState({}, '', '/forum')
    window.history.replaceState({ back: '/forum?sort=latest' }, '', '/forum/topic/1')
    expect(canBackOutOfOverlay([/^\/forum\/topic\//, /^\/forum\/new(?:$|\/)/])).toBe(true)

    window.history.replaceState({ back: '/forum/topic/0?comment=2' }, '', '/forum/topic/1')
    expect(canBackOutOfOverlay([/^\/forum\/topic\//, /^\/forum\/new(?:$|\/)/])).toBe(false)

    window.history.replaceState({ back: '/studio/manage/blog/new' }, '', '/studio/manage/blog/edit/1')
    expect(canBackOutOfOverlay(STUDIO_EDITOR_OVERLAY_PATTERNS)).toBe(false)
  })

  it('calls router.replace(fallback) when back history points into a blocked overlay', () => {
    window.history.replaceState({ back: '/videos/watch/v-1' }, '', '/videos/watch/v-2')
    const back = vi.fn()
    const replace = vi.fn()

    closeOverlayWithHistoryFallback({ back, replace }, '/videos', [/^\/videos\/watch\//])

    expect(back).not.toHaveBeenCalled()
    expect(replace).toHaveBeenCalledWith('/videos')
  })

  it('blocks unsafe cross-module from query in BookCatalogRouteSheet and replaces safely on close', async () => {
    window.history.replaceState({ back: '/books/work/w-1' }, '', '/books/work/w-2?from=//evil.example')
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/books', component: { template: '<div />' } },
        { path: '/books/work/:workId', component: BookCatalogRouteSheet, props: { view: 'work' } },
      ],
    })
    await router.push('/books/work/w-2?from=/forum/topic/9')
    await router.isReady()

    const wrapper = mount(BookCatalogRouteSheet, {
      props: { view: 'work' },
      global: {
        plugins: [router],
        stubs: {
          CatalogRouteSheet: {
            template: '<div data-testid="sheet"><button data-testid="close-btn" @click="$emit(\'close\')" /></div>',
          },
        },
      },
    })
    await flushPromises()

    await wrapper.get('[data-testid="close-btn"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/books')
    wrapper.unmount()
  })

  it('updates StudioManagementLayout overlay title on @title-change and falls back from editor-to-editor history', async () => {
    window.history.replaceState({ back: '/studio/manage/blog/new' }, '', '/studio/manage/blog/edit/12')
    const EditorStub = { template: '<div data-testid="manage-editor-stub" />' }
    const BaseStub = { template: '<div data-testid="manage-base-stub" />' }
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/studio/manage',
          component: StudioManagementLayout,
          children: [
            { path: 'calendar', component: BaseStub },
            {
              path: ':module/edit/:id',
              components: { default: BaseStub, overlay: EditorStub },
              meta: { studioOverlay: true, studioOverlayMode: 'edit' },
            },
          ],
        },
      ],
    })
    await router.push('/studio/manage/blog/edit/12')
    await router.isReady()

    const wrapper = mount(StudioManagementLayout, {
      global: {
        plugins: [createPinia(), router],
        stubs: {
          StudioChannelSelector: { template: '<div />' },
        },
      },
    })
    await flushPromises()

    expect(wrapper.findComponent(StudioRouteSheet).props('title')).toBe('编辑-文章')

    wrapper.findComponent(EditorStub).vm.$emit('title-change', '修订标题')
    await wrapper.vm.$nextTick()
    expect(wrapper.findComponent(StudioRouteSheet).props('title')).toBe('编辑-修订标题')

    wrapper.findComponent(StudioRouteSheet).vm.$emit('close')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/studio/manage/calendar')
    wrapper.unmount()
  })
})
