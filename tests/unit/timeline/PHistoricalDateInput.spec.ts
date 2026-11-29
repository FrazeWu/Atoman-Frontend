import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import PHistoricalDateInput from '@/components/timeline/PHistoricalDateInput.vue'

describe('PHistoricalDateInput', () => {
  it('emits structured BCE historical date with -- unknown day slot', async () => {
    const wrapper = mount(PHistoricalDateInput, {
      props: {
        modelValue: null,
        label: '发生时间',
        required: true,
      },
      global: {
        stubs: { PButton: { template: '<button><slot /></button>' } },
      },
    })

    const input = wrapper.get('[data-testid="historical-date-input"]')
    await input.setValue('0632/04/--')

    const emitted = wrapper.emitted('update:modelValue')
    expect(emitted).toBeTruthy()
    const last = emitted![emitted!.length - 1][0] as { year: number; month: number | null; day: number | null }
    expect(last.year).toBe(-632)
    expect(last.month).toBe(4)
    expect(last.day).toBeNull()
    expect(wrapper.text()).toContain('公元前 632 年4月')
  })

  it('rejects year 0000 with explicit non-zero calendar error', async () => {
    const wrapper = mount(PHistoricalDateInput, {
      props: { modelValue: null },
      global: {
        stubs: { PButton: { template: '<button><slot /></button>' } },
      },
    })

    const input = wrapper.get('[data-testid="historical-date-input"]')
    await input.setValue('0000/01/01')
    expect(wrapper.get('[role="alert"]').text()).toContain('公元 0 年')
  })
})
