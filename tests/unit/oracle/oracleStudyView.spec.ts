import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import OracleStudyView from '@/views/oracle/OracleStudyView.vue'
import { clearOracleStageCache } from '@/views/oracle/oracleStageCache'
import { useOracleStore } from '@/stores/oracle'
import type { OracleEntry } from '@/api/oracle'

const mockOracleGet = vi.fn()

vi.mock('@/api/oracle', async () => {
  const actual = await vi.importActual<typeof import('@/api/oracle')>('@/api/oracle')
  return {
    ...actual,
    oracleGet: (...args: unknown[]) => mockOracleGet(...args),
  }
})

vi.mock('@/utils/oracleEvolution', async () => {
  const actual = await vi.importActual<typeof import('@/utils/oracleEvolution')>('@/utils/oracleEvolution')
  return {
    ...actual,
    loadCharacterEvolution: vi.fn().mockResolvedValue({
      oracle: [{ v: '0 0 100 100', d: 'M10 10 L90 90', p: '商代' }],
      bronze: [{ v: '0 0 100 100', d: 'M20 20 L80 80', p: '西周' }],
    }),
  }
})

const obimdEntry: OracleEntry = {
  id: 'o:ri',
  origin: 'obimd',
  partition: 'main',
  status: 'editorial_reference',
  label: '日',
  display: '日',
  references: ['日'],
  image_count: 3,
  occurrence_count: 100,
  document_count: 10,
  note: '象太阳轮廓',
  course_order: 1,
}

const hustEntry: OracleEntry = {
  id: 'h:shan',
  origin: 'hust',
  partition: 'main',
  status: 'dataset_reference',
  label: '山',
  display: '山',
  references: ['山'],
  image_count: 1,
  occurrence_count: 80,
  document_count: 5,
  note: '',
  course_order: 2,
}

describe('OracleStudyView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    clearOracleStageCache()
    mockOracleGet.mockReset()
  })

  it('shows rubbing and facsimile side-by-side with evolution strip and no quiz options', async () => {
    mockOracleGet.mockImplementation((path: string) => {
      if (path === '/entries') {
        return Promise.resolve({ items: [obimdEntry, hustEntry], total: 2, page: 1, limit: 60 })
      }
      if (path === '/samples') {
        return Promise.resolve({
          items: [{ entry_id: 'o:ri', ordinal: 0, member: '', token_id: 't1', document_id: 'd1', bbox: '', rubbing_name: 'H00124', sentence_id: '', source_prefix: '' }],
          total: 3,
          page: 1,
          limit: 12,
        })
      }
      return Promise.resolve({})
    })

    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useOracleStore()
    store.ready = true

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/oracle', component: { template: '<div />' } },
        { path: '/oracle/practice', component: OracleStudyView },
        { path: '/oracle/entry', component: { template: '<div />' } },
      ],
    })
    await router.push('/oracle/practice?stage=intro')
    await router.isReady()

    const wrapper = mount(OracleStudyView, {
      global: { plugins: [router, pinia] },
    })
    await flushPromises()

    // Dual rubbing + facsimile panels on the same page
    expect(wrapper.find('[data-testid="oracle-study-rubbing"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="oracle-study-facsimile"]').exists()).toBe(true)
    // Evolution strip immediately visible
    expect(wrapper.find('[data-testid="oracle-evolution-grid"]').exists()).toBe(true)
    // Zero quiz options & zero zoom selectors
    expect(wrapper.find('.oracle-options').exists()).toBe(false)
    expect(wrapper.find('.oracle-zoom-group').exists()).toBe(false)
    expect(wrapper.text()).toContain('按住拓片或摹本即可 3× 放大检视，松开关闭')

    // Swap sample advances ordinal
    await wrapper.find('[data-testid="oracle-study-swap-sample"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="oracle-study-swap-sample"]').text()).toContain('2/3')

    // Mark learned & advance to HUST entry (single panel)
    await wrapper.find('[data-testid="oracle-study-next"]').trigger('click')
    await flushPromises()
    expect(store.profile.learned).toContain('o:ri')
    expect(wrapper.find('[data-testid="oracle-study-rubbing"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="oracle-study-facsimile"]').exists()).toBe(false)

    // Complete stage
    await wrapper.find('[data-testid="oracle-study-next"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('本阶浏览完成')
    expect(wrapper.text()).toContain('当前阶段字形已全部认识')
  })
})
