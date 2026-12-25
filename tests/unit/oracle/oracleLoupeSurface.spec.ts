import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import OracleLoupeSurface from '@/components/oracle/OracleLoupeSurface.vue'

describe('OracleLoupeSurface', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('opens a circular 3x lens with short edge ticks on pointerdown and hides on pointerup', async () => {
    const wrapper = mount(OracleLoupeSurface, {
      attachTo: document.body,
      props: {
        src: 'https://assets.example/rubbing.jpg',
        alt: '日 拓片',
        filterStyle: { filter: 'invert(1)' },
      },
    })

    const img = wrapper.find('.oracle-loupe-surface__img').element as HTMLImageElement
    Object.defineProperty(img, 'naturalWidth', { value: 200, configurable: true })
    Object.defineProperty(img, 'naturalHeight', { value: 200, configurable: true })
    vi.spyOn(img, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      top: 100,
      width: 240,
      height: 240,
      right: 340,
      bottom: 340,
      x: 100,
      y: 100,
      toJSON: () => ({}),
    })

    expect(document.body.querySelector('[data-testid="oracle-loupe-lens"]')).toBeNull()

    const surface = wrapper.find('[data-testid="oracle-loupe-surface"]')
    await surface.trigger('pointerdown', {
      pointerType: 'mouse',
      button: 0,
      pointerId: 1,
      clientX: 160,
      clientY: 180,
    })
    await flushPromises()

    const lens = document.body.querySelector('[data-testid="oracle-loupe-lens"]') as HTMLElement
    expect(lens).not.toBeNull()
    expect(lens.querySelectorAll('.oracle-loupe-tick')).toHaveLength(4)
    expect(lens.querySelector('.oracle-loupe-ring__badge')?.textContent).toBe('3×')
    // Filter applies to the image layer only, never the ring/ticks/badge
    expect(lens.style.filter).toBe('')
    expect((lens.querySelector('.oracle-loupe-ring__img') as HTMLElement).style.filter).toBe('invert(1)')
    // No zoom selector buttons exist
    expect(wrapper.findAll('button')).toHaveLength(0)

    await surface.trigger('pointerup', { pointerId: 1 })
    await flushPromises()
    expect(document.body.querySelector('[data-testid="oracle-loupe-lens"]')).toBeNull()
    wrapper.unmount()
  })

  it('closes on window blur', async () => {
    const wrapper = mount(OracleLoupeSurface, {
      attachTo: document.body,
      props: {
        src: 'https://assets.example/facsimile.jpg',
        alt: '日 摹本',
      },
    })

    const img = wrapper.find('.oracle-loupe-surface__img').element as HTMLImageElement
    Object.defineProperty(img, 'naturalWidth', { value: 200, configurable: true })
    Object.defineProperty(img, 'naturalHeight', { value: 200, configurable: true })
    vi.spyOn(img, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 200,
      right: 200,
      bottom: 200,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })

    await wrapper.find('[data-testid="oracle-loupe-surface"]').trigger('pointerdown', {
      pointerType: 'mouse',
      button: 0,
      pointerId: 1,
      clientX: 100,
      clientY: 100,
    })
    await flushPromises()
    expect(document.body.querySelector('[data-testid="oracle-loupe-lens"]')).not.toBeNull()

    window.dispatchEvent(new Event('blur'))
    await flushPromises()
    expect(document.body.querySelector('[data-testid="oracle-loupe-lens"]')).toBeNull()
    wrapper.unmount()
  })
})
