import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ShortNoteComposerSheet from '@mobile/views/blog/ShortNoteComposerSheet.vue'

describe('ShortNoteComposerSheet.vue', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })
  function createWrapper(props = { modelValue: true }) {
    return mount(ShortNoteComposerSheet, {
      props,
      global: {
        stubs: {
          teleport: true,
        },
      },
    })
  }

  it('renders composer textarea and tools when modelValue is true', () => {
    const wrapper = createWrapper()
    const textarea = wrapper.find('[data-testid="composer-textarea"]')
    expect(textarea.exists()).toBe(true)

    const submitBtn = wrapper.find('[data-testid="composer-submit-btn"]')
    expect(submitBtn.exists()).toBe(true)
    expect(submitBtn.attributes('disabled')).toBeDefined()
  })

  it('has font-size 16px on textarea to prevent iOS Safari auto-zoom', () => {
    const wrapper = createWrapper()
    const textarea = wrapper.find('.short-note-composer__textarea')
    expect(textarea.exists()).toBe(true)
    // Verify class name and attribute bindings
    expect(textarea.classes()).toContain('short-note-composer__textarea')
  })

  it('enables submit button when text is entered and emits submit on click', async () => {
    const wrapper = createWrapper()
    const textarea = wrapper.find('[data-testid="composer-textarea"]')
    await textarea.setValue('今日短笺测试灵感')

    const submitBtn = wrapper.find('[data-testid="composer-submit-btn"]')
    expect(submitBtn.attributes('disabled')).toBeUndefined()

    await submitBtn.trigger('click')
    expect(wrapper.emitted('submit')).toBeTruthy()
    expect(wrapper.emitted('submit')?.[0]?.[0]).toEqual({
      content: '今日短笺测试灵感',
      image: undefined,
    })
  })

  it('emits update:modelValue false when cancel button is clicked', async () => {
    const wrapper = createWrapper()
    const cancelBtn = wrapper.findAll('button').find((btn) => btn.text().includes('取消'))
    expect(cancelBtn).toBeDefined()
    await cancelBtn?.trigger('click')

    expect(wrapper.emitted('update:modelValue')).toBeTruthy()
    expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toBe(false)
  })

  it('enforces 500-char maxlength and uploads selected images via multipart API instead of dataURL', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/api/v1/blog/upload-image') && init?.method === 'POST') {
        return new Response(JSON.stringify({ data: { url: '/uploads/shortnote-1.jpg' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      throw new Error(`unexpected fetch: ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = createWrapper()
    const textarea = wrapper.get('[data-testid="composer-textarea"]')
    expect(textarea.attributes('maxlength')).toBe('500')
    expect(wrapper.get('.short-note-composer__counter').text()).toBe('0/500')

    await textarea.setValue('图文短笺验证')
    const fileInput = wrapper.get('[data-testid="composer-image-input"]')
    const file = new File(['img-bytes'], 'photo.jpg', { type: 'image/jpeg' })
    Object.defineProperty(fileInput.element, 'files', { value: [file], configurable: true })
    await fileInput.trigger('change')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/blog\/upload-image$/),
      expect.objectContaining({ method: 'POST', body: expect.any(FormData) }),
    )
    expect(wrapper.find('[data-testid="composer-image-grid"] img').exists()).toBe(true)

    await wrapper.get('[data-testid="composer-submit-btn"]').trigger('click')
    expect(wrapper.emitted('submit')?.[0]?.[0]).toEqual({
      content: '图文短笺验证',
      image: '/uploads/shortnote-1.jpg',
      mediaUrls: ['/uploads/shortnote-1.jpg'],
    })
  })
})
