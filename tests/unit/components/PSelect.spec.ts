import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { mount } from '@vue/test-utils'

import PSelect from '@/components/ui/PSelect.vue'

describe('PSelect', () => {
  it('renders a standard labeled select and its options', async () => {
    const wrapper = mount(PSelect, {
      props: {
        modelValue: 'album',
        label: '专辑类型',
        options: [
          { label: 'Album', value: 'album' },
          { label: 'EP', value: 'ep' },
        ],
      },
    })

    expect(wrapper.find('.p-field-dot').exists()).toBe(false)
    expect(wrapper.get('label').text()).toBe('专辑类型')

    await wrapper.get('button').trigger('click')
    expect(wrapper.find('.p-select-panel').exists()).toBe(true)
    expect(wrapper.text()).toContain('EP')
  })

  it('renders error state when error prop is provided with accessibility attributes', () => {
    const wrapper = mount(PSelect, {
      props: {
        modelValue: '',
        label: '专辑类型',
        error: '请选择专辑类型',
        options: [
          { label: 'Album', value: 'album' },
          { label: 'EP', value: 'ep' },
        ],
      },
    })

    const trigger = wrapper.get('.p-select-trigger')
    const triggerId = trigger.attributes('id')
    expect(trigger.classes()).toContain('p-select-trigger--error')
    expect(trigger.attributes('aria-invalid')).toBe('true')
    expect(trigger.attributes('aria-describedby')).toBe(`${triggerId?.replace('-trigger', '')}-error`)
    expect(trigger.attributes('aria-errormessage')).toBe(`${triggerId?.replace('-trigger', '')}-error`)

    const errorDiv = wrapper.find('.p-field-error')
    expect(errorDiv.exists()).toBe(true)
    expect(errorDiv.text()).toBe('请选择专辑类型')
    expect(errorDiv.attributes('id')).toBe(trigger.attributes('aria-errormessage'))
    expect(errorDiv.attributes('role')).toBe('alert')
    expect(errorDiv.attributes('aria-live')).toBe('polite')
  })

  it('renders hint state with accessibility attributes when hint prop is provided and no error', () => {
    const wrapper = mount(PSelect, {
      props: {
        modelValue: '',
        label: '专辑类型',
        hint: '请选择符合规则的类型',
        options: [
          { label: 'Album', value: 'album' },
          { label: 'EP', value: 'ep' },
        ],
      },
    })

    const trigger = wrapper.get('.p-select-trigger')
    const triggerId = trigger.attributes('id')
    expect(trigger.attributes('aria-invalid')).toBeUndefined()
    expect(trigger.attributes('aria-errormessage')).toBeUndefined()
    expect(trigger.attributes('aria-describedby')).toBe(`${triggerId?.replace('-trigger', '')}-hint`)

    const hintDiv = wrapper.find('.p-field-hint')
    expect(hintDiv.exists()).toBe(true)
    expect(hintDiv.text()).toBe('请选择符合规则的类型')
    expect(hintDiv.attributes('id')).toBe(trigger.attributes('aria-describedby'))
    expect(wrapper.find('.p-field-error').exists()).toBe(false)
  })

  it('stops Escape propagation only when open and uses --a-z-dropdown token', async () => {
    const source = readFileSync(resolve(process.cwd(), 'src/components/ui/PSelect.vue'), 'utf8')
    expect(source).toContain('z-index: var(--a-z-dropdown);')
    expect(source).not.toContain('z-index: 50;')

    const parentEscaped = vi.fn()
    const host = document.createElement('div')
    host.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') parentEscaped()
    })
    document.body.appendChild(host)

    const wrapper = mount(PSelect, {
      attachTo: host,
      props: {
        modelValue: 'album',
        options: [
          { label: 'Album', value: 'album' },
          { label: 'EP', value: 'ep' },
        ],
      },
    })

    const trigger = wrapper.get('.p-select-trigger')
    // Closed: Escape should bubble to parent dialog
    await trigger.trigger('keydown', { key: 'Escape' })
    expect(parentEscaped).toHaveBeenCalledTimes(1)

    // Open: Escape closes select and does not bubble to parent dialog
    await trigger.trigger('click')
    expect(wrapper.find('.p-select-panel').exists()).toBe(true)
    await trigger.trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('.p-select-panel').exists()).toBe(false)
    expect(parentEscaped).toHaveBeenCalledTimes(1)

    wrapper.unmount()
    host.remove()
  })

  it('prevents option wrapping and right-aligns the panel when overflowing the viewport right edge', async () => {
    const source = readFileSync(resolve(process.cwd(), 'src/components/ui/PSelect.vue'), 'utf8')
    const panelRule = source.match(/\.p-select-panel \{[\s\S]*?\n\}/)?.[0] ?? ''
    const optionRule = source.match(/\.p-select-option \{[\s\S]*?\n\}/)?.[0] ?? ''
    expect(panelRule).toContain('width: max-content;')
    expect(panelRule).toContain('min-width: 100%;')
    expect(panelRule).not.toContain('right: 0;')
    expect(optionRule).toContain('white-space: nowrap;')

    const originalInnerWidth = window.innerWidth
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 400 })

    const wrapper = mount(PSelect, {
      attachTo: document.body,
      props: {
        modelValue: 'all',
        options: [
          { label: '全部语言', value: 'all' },
          { label: 'English', value: 'en' },
        ],
      },
    })

    const triggerEl = wrapper.get('.p-select-trigger').element as HTMLElement
    vi.spyOn(triggerEl, 'getBoundingClientRect').mockReturnValue({
      left: 310,
      right: 390,
      top: 40,
      bottom: 76,
      width: 80,
      height: 36,
      x: 310,
      y: 40,
      toJSON: () => ({}),
    })

    await wrapper.get('.p-select-trigger').trigger('click')
    const panel = wrapper.get('.p-select-panel')
    vi.spyOn(panel.element as HTMLElement, 'offsetWidth', 'get').mockReturnValue(140)
    await wrapper.get('.p-select-trigger').trigger('click')
    await wrapper.get('.p-select-trigger').trigger('click')

    expect(wrapper.get('.p-select-panel').classes()).toContain('p-select-panel--right')

    wrapper.unmount()
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: originalInnerWidth })
  })
})
