import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import AppSidebar from '@/components/system/AppSidebar.vue'
import OracleLearnView, { clearOracleStageCache } from '@/views/oracle/OracleLearnView.vue'
import { useOracleStore } from '@/stores/oracle'
import type { OracleEntry, OraclePage } from '@/api/oracle'

const mockOracleGet = vi.fn()

vi.mock('@/api/oracle', async () => {
  const actual = await vi.importActual<typeof import('@/api/oracle')>('@/api/oracle')
  return {
    ...actual,
    oracleGet: (...args: unknown[]) => mockOracleGet(...args),
  }
})

function makeEntry(idx: number, prefix = 'o'): OracleEntry {
  return {
    id: `${prefix}:glyph${idx}`,
    origin: 'obimd',
    partition: 'main',
    status: 'editorial_reference',
    label: `g${idx}`,
    display: `字${idx}`,
    references: [`字${idx}`],
    image_count: 1,
    occurrence_count: 100 - idx,
    document_count: 1,
    note: '',
    course_order: idx + 1,
  }
}

function makePage(items: OracleEntry[], total: number, page: number, limit = 60): OraclePage<OracleEntry> {
  return { items, total, page, limit }
}

describe('Oracle 3-item sidebar and learn view', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    clearOracleStageCache()
    mockOracleGet.mockReset()
  })

  it('shows three 4-character sidebar items with route-aware active state', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/oracle', component: { template: '<div />' } },
        { path: '/oracle/practice', component: { template: '<div />' } },
        { path: '/oracle/catalog', component: { template: '<div />' } },
        { path: '/oracle/research', component: { template: '<div />' } },
        { path: '/oracle/profile', component: { template: '<div />' } },
        { path: '/oracle/entry', component: { template: '<div />' } },
      ],
    })
    await router.push('/oracle')
    await router.isReady()

    const wrapper = mount(AppSidebar, {
      props: { module: 'oracle' },
      global: {
        plugins: [router, createPinia()],
      },
    })

    const labels = wrapper.findAll('.p-sidebar-item-label').map((el) => el.text().trim())
    expect(labels).toEqual(['分阶学习', '甲骨字库', '我的收藏'])
    expect(labels.every((l) => l.length === 4)).toBe(true)

    const items = () => wrapper.findAll('.p-sidebar-item')
    expect(items()[0].classes()).toContain('active')

    await router.push('/oracle/practice')
    await flushPromises()
    expect(items()[0].classes()).toContain('active')

    await router.push('/oracle/entry?id=o:abc&from=learn&stage=intro')
    await flushPromises()
    expect(items()[0].classes()).toContain('active')

    await router.push('/oracle/research')
    await flushPromises()
    expect(items()[1].classes()).toContain('active')

    await router.push('/oracle/entry?id=o:abc&from=profile')
    await flushPromises()
    expect(items()[2].classes()).toContain('active')

    await router.push('/oracle/profile')
    await flushPromises()
    expect(items()[2].classes()).toContain('active')
  })

  it('loads stage entries once, tracks progress, filters learned state, and surfaces due review', async () => {
    const intro = Array.from({ length: 13 }, (_, i) => makeEntry(i))
    const essential = Array.from({ length: 120 }, (_, i) => makeEntry(i, 'h'))

    mockOracleGet.mockImplementation((path: string, params: Record<string, unknown>) => {
      if (path !== '/entries') return Promise.resolve({ items: [], total: 0, page: 1, limit: 60 })
      const stage = String(params.stage)
      const p = Number(params.page || 1)
      const limit = Number(params.limit || 60)
      const src = stage === 'essential' ? essential : intro
      return Promise.resolve(makePage(src.slice((p - 1) * limit, p * limit), src.length, p, limit))
    })

    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useOracleStore()
    store.ready = true
    store.profile.learned = [intro[0].id, intro[1].id]
    store.profile.reviews = {
      [intro[0].id]: {
        question: { id: intro[0].id, reference: '字0', options: ['字0', '字1', '字2', '字3'], origin: 'obimd' },
        attempts: 1,
        errors: 1,
        streak: 0,
        last: Date.now() - 1000,
        due: Date.now() - 500,
      },
    }

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/oracle', component: OracleLearnView },
        { path: '/oracle/practice', component: { template: '<div />' } },
        { path: '/oracle/entry', component: { template: '<div />' } },
      ],
    })
    await router.push('/oracle')
    await router.isReady()

    const wrapper = mount(OracleLearnView, {
      global: {
        plugins: [router, pinia],
      },
    })
    await flushPromises()

    expect(wrapper.findAll('.oracle-glyph')).toHaveLength(13)
    expect(wrapper.find('[data-testid="oracle-learn-progress-text"]').text().trim()).toBe('已学 2 / 13')
    expect(wrapper.find('[data-testid="oracle-stage-crack"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="oracle-stage-crack"]').text().trim()).toBe('待释破解')
    expect(wrapper.find('[data-testid="oracle-learn-practice"]').text().trim()).toBe('开始学习')
    expect(wrapper.findAll('.oracle-learn-card__badge')).toHaveLength(2)
    expect(wrapper.text()).not.toContain('OBIMD 参考释文')
    expect(wrapper.find('input[type="search"]').exists()).toBe(false)

    // Filter to unlearned without extra network requests
    const callsBeforeFilter = mockOracleGet.mock.calls.length
    await wrapper.find('[data-testid="oracle-learn-filter-unlearned"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('.oracle-glyph')).toHaveLength(11)
    expect(mockOracleGet.mock.calls.length).toBe(callsBeforeFilter)

    // Switch to essential (120 items -> 2 parallel pages of 60)
    await wrapper.find('[data-testid="oracle-stage-essential"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('.oracle-glyph')).toHaveLength(24)
    expect(mockOracleGet).toHaveBeenCalledWith('/entries', { stage: 'essential', page: 1, limit: 60 }, expect.any(AbortSignal))
    expect(mockOracleGet).toHaveBeenCalledWith('/entries', { stage: 'essential', page: 2, limit: 60 }, expect.any(AbortSignal))

    // Switching back to intro hits cache (no extra API request)
    const callsAfterEssential = mockOracleGet.mock.calls.length
    await wrapper.find('[data-testid="oracle-stage-intro"]').trigger('click')
    await flushPromises()
    expect(mockOracleGet.mock.calls.length).toBe(callsAfterEssential)

    // Switch to crack stage after 常用
    mockOracleGet.mockImplementationOnce(() =>
      Promise.resolve([
        {
          id: 'u:cand1',
          label: '未释1',
          rank: 1,
          occurrences: 12,
          documents: 8,
          sentences: 5,
          comparison_count: 1,
          sampled: 10,
          in_bounds: 10,
          pairs: [
            {
              comparison_id: 'o:other',
              references: ['日'],
              patterns: 2,
              target_token: 't1',
              target_ordinal: 0,
              comparison_token: 't2',
              comparison_ordinal: 1,
            },
          ],
          identity_verified: false,
          decipherment_verified: false,
          snapshot_date: '2026-12-01',
        },
      ]),
    )
    await wrapper.find('[data-testid="oracle-stage-crack"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="oracle-crack-tab-candidates"]').exists()).toBe(true)
    expect(wrapper.find('.oracle-crack-card').exists()).toBe(true)
    expect(wrapper.find('[data-testid="oracle-learn-practice"]').exists()).toBe(false)
  })
})
