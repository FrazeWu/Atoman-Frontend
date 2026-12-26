import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'

import { ApiErrorResponseError } from '@/api/client'
import ContentReportDialog from '@/components/shared/ContentReportDialog.vue'

const PModalStub = {
  props: ['modelValue', 'title'],
  emits: ['update:modelValue'],
  template: '<div v-if="modelValue" class="modal-stub"><h2>{{ title }}</h2><slot /><slot name="footer" /></div>',
}

describe('ContentReportDialog', () => {
  it('requires note when reason is other and submits selected reason otherwise', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    const wrapper = mount(ContentReportDialog, {
      props: {
        modelValue: true,
        onSubmit,
      },
      global: {
        stubs: { PModal: PModalStub },
      },
    })

    // Select 'other'
    await wrapper.get('.p-select-trigger').trigger('click')
    const options = wrapper.findAll('[role="option"]')
    await options[options.length - 1]!.trigger('click')

    await wrapper.get('[data-testid="content-report-submit"]').trigger('click')
    expect(onSubmit).not.toHaveBeenCalled()
    expect(wrapper.get('[role="alert"]').text()).toContain('具体说明')

    await wrapper.get('textarea').setValue('  存在明显错误与伪造链接  ')
    await wrapper.get('[data-testid="content-report-submit"]').trigger('click')
    await flushPromises()

    expect(onSubmit).toHaveBeenCalledWith({
      reason: 'other',
      note: '存在明显错误与伪造链接',
    })
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([false])
  })

  it('maps 409 duplicate report API errors cleanly', async () => {
    const onSubmit = vi.fn().mockRejectedValue(
      new ApiErrorResponseError(409, 'content.report_exists', 'duplicate'),
    )
    const wrapper = mount(ContentReportDialog, {
      props: {
        modelValue: true,
        onSubmit,
      },
      global: {
        stubs: { PModal: PModalStub },
      },
    })

    await wrapper.get('[data-testid="content-report-submit"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain('已经举报过')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })
})

describe('ContentReportDialog guidelines link', () => {
  it('opens the community guidelines in a new tab', () => {
    const wrapper = mount(ContentReportDialog, {
      props: { modelValue: true, onSubmit: vi.fn() },
      global: { stubs: { PModal: PModalStub } },
    })
    const link = wrapper.get('[data-test="report-guidelines-link"]')
    expect(link.attributes('href')).toBe('/guidelines')
    expect(link.attributes('target')).toBe('_blank')
  })
})
