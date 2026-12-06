import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h, nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import PSheet from '@/components/ui/PSheet.vue'
import PModal from '@/components/ui/PModal.vue'
import PConfirm from '@/components/ui/PConfirm.vue'
import PShortcutHints from '@/components/ui/PShortcutHints.vue'
import PSearchInput from '@/components/ui/PSearchInput.vue'
import PSelect from '@/components/ui/PSelect.vue'
import { useDetailsMenuAutoClose } from '@/composables/useDetailsMenuAutoClose'

describe('Stage 3 overlay contracts', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  afterEach(() => {
    document.body.replaceChildren()
  })

  it('inherits above-player context from an open PSheet to descendant PModal and PSheet without an audio track', async () => {
    const Host = defineComponent({
      props: { showChildSheet: Boolean, showChildModal: Boolean },
      setup(props) {
        return () =>
          h(
            PSheet,
            { show: true, title: '主抽屉', abovePlayer: true },
            {
              default: () => [
                h(PSheet, { show: props.showChildSheet, title: '子抽屉' }),
                h(PModal, { show: props.showChildModal, title: '子弹窗' }),
              ],
            },
          )
      },
    })

    const wrapper = mount(Host, {
      attachTo: document.body,
      props: { showChildSheet: true, showChildModal: true },
    })
    await nextTick()
    await nextTick()

    const roots = document.querySelectorAll('.p-sheet-root--above-player')
    expect(roots.length).toBe(2)

    const modalBackdrop = document.querySelector('.p-modal-backdrop')
    expect(modalBackdrop?.classList.contains('p-modal-backdrop--above-player')).toBe(true)

    // Parent PSheet gives up top layer when an uncoordinated child PSheet is open
    const panels = Array.from(document.querySelectorAll('.p-sheet-panel'))
    expect(panels[0]?.getAttribute('data-layer-index')).toBe('0')
    expect(panels[1]?.getAttribute('data-layer-index')).toBe('1')
    expect(panels[0]?.querySelector('.sheet-layer-title--action')).not.toBeNull()

    wrapper.unmount()
  })

  it('prevents closing PConfirm while loading and gives right-side dangerous confirm alertdialog semantics', async () => {
    const wrapper = mount(PConfirm, {
      attachTo: document.body,
      props: {
        show: true,
        side: 'right',
        danger: true,
        title: '撤销操作',
        message: '确定继续吗？',
        loading: false,
      },
    })
    await nextTick()
    await nextTick()

    const sheetPanel = document.querySelector('.p-sheet-panel')
    expect(sheetPanel?.getAttribute('role')).toBe('alertdialog')
    const describedBy = sheetPanel?.getAttribute('aria-describedby')
    expect(describedBy).toBeTruthy()
    expect(document.getElementById(describedBy!)?.textContent).toContain('确定继续吗？')

    const cancelBtn = Array.from(document.querySelectorAll<HTMLButtonElement>('.p-confirm__actions button'))
      .find((btn) => btn.textContent?.includes('取消'))
    expect(cancelBtn).toBeDefined()
    expect(document.activeElement).toBe(cancelBtn)

    wrapper.unmount()

    const modalWrapper = mount(PConfirm, {
      attachTo: document.body,
      props: {
        show: true,
        loading: true,
        title: '提交中',
        message: '正在处理',
      },
    })
    await nextTick()
    expect(document.querySelector('.p-modal-close-floating')).toBeNull()
    modalWrapper.unmount()
  })

  it('does not open PShortcutHints on Shift+? when another dialog is active', async () => {
    const modal = mount(PModal, {
      attachTo: document.body,
      props: { show: true, title: '当前弹窗' },
    })
    const hints = mount(PShortcutHints, {
      attachTo: document.body,
      props: { hideTrigger: true, hints: [{ key: 'K', label: '搜索' }] },
    })
    await nextTick()

    document.dispatchEvent(new KeyboardEvent('keydown', { key: '?', shiftKey: true, bubbles: true, cancelable: true }))
    await nextTick()

    expect(document.querySelector('[data-testid="shortcut-hints-panel"]')).toBeNull()

    hints.unmount()
    modal.unmount()
  })

  it('closes PSearchInput scope popover on Escape and restores trigger focus', async () => {
    const wrapper = mount(PSearchInput, {
      attachTo: document.body,
      props: {
        modelValue: '',
        scope: 'all',
        scopes: [
          { value: 'all', label: '全部' },
          { value: 'posts', label: '文章' },
        ],
      },
    })
    await wrapper.get('.p-search-input__scope-trigger').trigger('click')
    expect(wrapper.find('.p-search-input__scope-menu').exists()).toBe(true)

    const escapeEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    window.dispatchEvent(escapeEvent)
    await nextTick()

    expect(escapeEvent.defaultPrevented).toBe(true)
    expect(wrapper.find('.p-search-input__scope-menu').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.get('.p-search-input__scope-trigger').element)
    wrapper.unmount()
  })

  it('closes native <details> menus on outside click and Escape via useDetailsMenuAutoClose', async () => {
    const Host = defineComponent({
      setup() {
        useDetailsMenuAutoClose('.test-details-menu[open]')
        return () =>
          h('div', [
            h('details', { class: 'test-details-menu', open: true }, [
              h('summary', '更多'),
              h('button', { type: 'button' }, '导出'),
            ]),
            h('button', { id: 'outside-btn', type: 'button' }, '外部'),
          ])
      },
    })

    const wrapper = mount(Host, { attachTo: document.body })
    const details = wrapper.get('details').element as HTMLDetailsElement
    expect(details.open).toBe(true)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await flushPromises()
    expect(details.open).toBe(false)

    details.open = true
    const outsideBtn = document.getElementById('outside-btn')!
    outsideBtn.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await flushPromises()
    expect(details.open).toBe(false)

    wrapper.unmount()
  })

  it('closes only an open PSelect on Escape without dismissing its host partial PSheet', async () => {
    const selected = ref('public')
    const sheetClosed = vi.fn()
    const Host = defineComponent({
      setup() {
        return () =>
          h(
            PSheet,
            {
              show: true,
              title: '发布设置',
              mode: 'partial',
              partialWidth: 'var(--a-comment-sheet-width)',
              onClose: sheetClosed,
            },
            {
              default: () =>
                h(PSelect, {
                  modelValue: selected.value,
                  'onUpdate:modelValue': (val: string | number) => { selected.value = String(val) },
                  options: [
                    { label: '公开', value: 'public' },
                    { label: '仅自己可见', value: 'private' },
                  ],
                }),
            },
          )
      },
    })

    const wrapper = mount(Host, { attachTo: document.body })
    await nextTick()
    await nextTick()

    const trigger = document.querySelector<HTMLButtonElement>('.p-select-trigger')!
    expect(trigger).not.toBeNull()
    trigger.click()
    await nextTick()
    expect(document.querySelector('.p-select-panel')).not.toBeNull()

    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await nextTick()

    expect(document.querySelector('.p-select-panel')).toBeNull()
    expect(sheetClosed).not.toHaveBeenCalled()

    wrapper.unmount()
  })
})
