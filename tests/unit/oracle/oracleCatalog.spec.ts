import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import OracleCatalogView from '@/views/oracle/OracleCatalogView.vue'
import { useAuthStore } from '@/stores/auth'
import { useOracleStore } from '@/stores/oracle'
import { clearOracleStageCache } from '@/views/oracle/oracleStageCache'

const mockOracleGet = vi.fn()

vi.mock('@/api/oracle', async () => {
  const actual = await vi.importActual<typeof import('@/api/oracle')>('@/api/oracle')
  return {
    ...actual,
    oracleGet: (...args: unknown[]) => mockOracleGet(...args),
  }
})

describe('OracleCatalogView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    clearOracleStageCache()
    mockOracleGet.mockReset()
  })

  it('shows glyphs with gloss text and switches to plates view with inscription gloss', async () => {
    mockOracleGet.mockImplementation((path: string, params: Record<string, unknown>) => {
      if (path === '/entries' && params.stage === 'intro') {
        return Promise.resolve({
          items: [
            {
              id: 'o:ri',
              origin: 'obimd',
              partition: 'main',
              status: 'editorial_reference',
              label: 'ri',
              display: '日',
              references: ['日'],
              image_count: 2,
              occurrence_count: 100,
              document_count: 80,
              note: 'OBIMD 参考释文仅为编辑性映射，未逐字独立考释。',
              course_order: 1,
            },
          ],
          total: 1,
          page: 1,
          limit: 60,
        })
      }
      if (path === '/entries') {
        return Promise.resolve({
          items: [
            {
              id: 'o:ri',
              origin: 'obimd',
              partition: 'main',
              status: 'editorial_reference',
              label: 'ri',
              display: '日',
              references: ['日'],
              image_count: 2,
              occurrence_count: 100,
              document_count: 80,
              note: 'OBIMD 参考释文仅为编辑性映射，未逐字独立考释。',
              course_order: 1,
              gloss: {
                char: '日',
                gloss: '實也。太陽之精不虧。',
                pinyin: 'rì',
                source: 'shuowen',
                license: 'Apache-2.0',
              },
            },
          ],
          total: 1,
          page: 1,
          limit: 24,
        })
      }
      if (path === '/plates') {
        return Promise.resolve({
          items: [
            {
              document_id: 'OBIMD:H2',
              rubbing_name: 'H2',
              has_facsimile: true,
              sentence_count: 1,
              token_count: 2,
              group_category: 'InscriptionSentence2',
              preview_gloss: '？ 日',
              entry_id: 'o:ri',
              sample_ordinal: 0,
            },
          ],
          total: 10077,
          page: 1,
          limit: 24,
        })
      }
      if (path === '/plate') {
        return Promise.resolve({
          document_id: 'OBIMD:H2',
          rubbing_name: 'H2',
          has_facsimile: true,
          document_width: 400,
          document_height: 800,
          entry_id: 'o:ri',
          sample_ordinal: 0,
          sentences: [
            {
              sentence_id: 's1',
              document_id: 'OBIMD:H2',
              rubbing_name: 'H2',
              group_category: 'InscriptionSentence2',
              token_count: 2,
              sample_ordinal: 0,
              tokens: [
                { token_id: 't0', label: '', reference_candidates: [], selected: false },
                { token_id: 't1', label: 'ri', reference_candidates: ['日'], selected: true, entry_id: 'o:ri', sample_ordinal: 0 },
              ],
            },
          ],
        })
      }
      return Promise.resolve({})
    })

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/oracle/catalog', component: OracleCatalogView },
        { path: '/oracle/entry', component: { template: '<div />' } },
        { path: '/login', component: { template: '<div />' } },
      ],
    })
    await router.push('/oracle/catalog')
    await router.isReady()

    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(OracleCatalogView, {
      attachTo: document.body,
      props: { stats: { entries: 37976, samples: 260391, categories: {}, verified_novel_decipherments: 0 } },
      global: { plugins: [router, pinia] },
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="oracle-catalog-export"]').exists()).toBe(true)
    // Guest clicking full-corpus export sees login prompt and NO direct download link
    await wrapper.find('[data-testid="oracle-catalog-export"]').trigger('click')
    await flushPromises()
    expect(document.body.querySelector('[data-testid="oracle-export-login-btn"]')).not.toBeNull()
    expect(document.body.querySelector('[data-testid="oracle-export-download-metadata"]')).toBeNull()

    // Once authenticated, direct export download links appear
    const auth = useAuthStore()
    auth.$patch({ user: { id: 'u1', uuid: 'u1', username: 'alice', role: 'user' } as any, isAuthenticated: true })
    await flushPromises()
    expect(document.body.querySelector('[data-testid="oracle-export-download-metadata"]')).not.toBeNull()
    await wrapper.find('[data-testid="oracle-catalog-export"]').trigger('click')
    await flushPromises()
    wrapper.unmount()
    document.body.innerHTML = ''

    const wrapper2 = mount(OracleCatalogView, {
      props: { stats: { entries: 37976, samples: 260391, categories: {}, verified_novel_decipherments: 0 } },
      global: { plugins: [router, pinia] },
    })
    await flushPromises()

    expect(wrapper2.find('[data-testid="oracle-catalog-tab-glyphs"]').exists()).toBe(true)
    expect(wrapper2.find('[data-testid="oracle-catalog-tab-plates"]').exists()).toBe(true)
    expect(wrapper2.find('.oracle-glyph-card__seq').text()).toBe('#1')
    expect(wrapper2.find('.oracle-glyph-card__gloss').text()).toBe('释：日')
    expect(wrapper2.find('.oracle-glyph-card__dict').text()).toBe('说文：實也。太陽之精不虧。')
    expect(wrapper2.find('[data-testid="oracle-glyph-download"]').exists()).toBe(true)
    expect(wrapper2.find('[data-testid="oracle-glyph-fav"]').exists()).toBe(true)
    const oStore = useOracleStore()
    oStore.ready = true
    await flushPromises()
    await wrapper2.find('[data-testid="oracle-glyph-fav"]').trigger('click')
    expect(oStore.profile.favorites).toContain('o:ri')
    expect(oStore.profile.favorited_at?.['o:ri']).toBeGreaterThan(0)

    await wrapper2.find('[data-testid="oracle-catalog-tab-plates"]').trigger('click')
    await flushPromises()

    expect(wrapper2.find('[data-testid="oracle-plate-grid"]').exists()).toBe(true)
    expect(wrapper2.find('.oracle-plate-card__seq').text()).toBe('#1')
    expect(wrapper2.find('.oracle-plate-card__gloss').text()).toContain('？ 日')
    expect(wrapper2.find('[data-testid="oracle-plate-card-download"]').exists()).toBe(true)
    await wrapper2.find('[data-testid="oracle-plate-card-fav"]').trigger('click')
    expect(oStore.profile.favorite_plates?.some((p) => p.document_id === 'OBIMD:H2')).toBe(true)

    await wrapper2.find('.oracle-plate-card').trigger('click')
    await flushPromises()
    expect(wrapper2.find('[data-testid="oracle-plate-detail"]').exists()).toBe(true)
    expect(wrapper2.find('[data-testid="oracle-plate-detail-fav"]').text()).toContain('已收藏')
    expect(wrapper2.findAll('[data-testid="oracle-loupe-surface"]')).toHaveLength(2)
    expect(wrapper2.find('[data-testid="oracle-plate-download-gloss"]').exists()).toBe(true)
    expect(wrapper2.find('[data-testid="oracle-plate-download-rubbing"]').exists()).toBe(true)
    expect(wrapper2.find('[data-testid="oracle-plate-download-facsimile"]').exists()).toBe(true)
  })
})
