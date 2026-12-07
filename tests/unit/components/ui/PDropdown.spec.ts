import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import PDropdown from '@/components/ui/PDropdown.vue'

describe('PDropdown', () => {
  it('closes on Escape and stops propagation only when open', async () => {
    const parentEscaped = vi.fn()
    const host = document.createElement('div')
    host.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') parentEscaped()
    })
    document.body.appendChild(host)

    const wrapper = mount(PDropdown, {
      attachTo: host,
      props: { label: '操作' },
      slots: { default: '<button type="button">条目</button>' },
    })

    const trigger = wrapper.get('.p-dropdown-trigger')
    await trigger.trigger('keydown', { key: 'Escape' })
    expect(parentEscaped).toHaveBeenCalledTimes(1)

    await trigger.trigger('click')
    expect(wrapper.find('.p-dropdown-panel').exists()).toBe(true)

    await wrapper.get('.p-dropdown-root').trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('.p-dropdown-panel').exists()).toBe(false)
    expect(parentEscaped).toHaveBeenCalledTimes(1)

    wrapper.unmount()
    host.remove()
  })
})
