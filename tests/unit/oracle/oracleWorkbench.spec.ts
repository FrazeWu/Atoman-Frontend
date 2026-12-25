import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { createPinia } from 'pinia'
import OracleRubbingWorkbench from '@/components/oracle/OracleRubbingWorkbench.vue'
import OracleEvolutionStrip from '@/components/oracle/OracleEvolutionStrip.vue'
import OraclePlateViewer from '@/components/oracle/OraclePlateViewer.vue'
import { clearEvolutionCache } from '@/utils/oracleEvolution'
import type { OracleEntry, OracleInscription } from '@/api/oracle'

describe('Oracle workbench components', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    clearEvolutionCache()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    vi.restoreAllMocks()
  })

  it('activates fixed 3x circular loupe on pointerdown, keeps mode on sample change, and scopes filters', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/oracle/entry', component: { template: '<div />' } },
        { path: '/login', component: { template: '<div />' } },
      ],
    })
    await router.push('/oracle/entry?id=o:47ioadp9wd&n=0')
    await router.isReady()
    const wrapper = mount(OracleRubbingWorkbench, {
      attachTo: document.body,
      global: { plugins: [router, createPinia()] },
      props: {
        entryId: 'o:47ioadp9wd',
        origin: 'obimd',
        sampleIndex: 0,
        rubbingName: 'H20332',
        title: '目',
      },
    })

    const imgEl = wrapper.find('.oracle-loupe-surface__img').element as HTMLImageElement
    Object.defineProperty(imgEl, 'naturalWidth', { value: 200, configurable: true })
    Object.defineProperty(imgEl, 'naturalHeight', { value: 200, configurable: true })
    vi.spyOn(imgEl, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 200,
      bottom: 200,
      width: 200,
      height: 200,
      toJSON: () => ({}),
    })

    expect(document.body.querySelector('[data-testid="oracle-loupe-lens"]')).toBeNull()

    const surface = wrapper.find('[data-testid="oracle-loupe-surface"]')
    await surface.trigger('pointerdown', {
      pointerType: 'mouse',
      button: 0,
      pointerId: 1,
      clientX: 100,
      clientY: 100,
    })
    await flushPromises()

    const lens = document.body.querySelector('[data-testid="oracle-loupe-lens"]') as HTMLElement
    expect(lens).not.toBeNull()
    expect(lens.querySelector('.oracle-loupe-ring__badge')?.textContent).toBe('3×')
    expect(lens.querySelectorAll('.oracle-loupe-tick')).toHaveLength(4)

    await surface.trigger('pointerup', { pointerId: 1 })
    await flushPromises()
    expect(document.body.querySelector('[data-testid="oracle-loupe-lens"]')).toBeNull()

    // Compare mode shows overlay opacity slider with accurate percentage label
    const compareTab = wrapper.findAll('button').find((b) => b.text().trim() === '对比')
    expect(compareTab).toBeTruthy()
    await compareTab!.trigger('click')
    expect(wrapper.find('#oracle-facsimile-opacity').exists()).toBe(true)
    expect(wrapper.find('.oracle-compare-label').text().trim()).toBe('摹本叠印 50%')

    // Stepping sampleIndex preserves compare mode!
    await wrapper.setProps({ sampleIndex: 1 })
    await flushPromises()
    expect(wrapper.find('#oracle-facsimile-opacity').exists()).toBe(true)

    // Facsimile mode updates main image alt text
    const facsimileTab = wrapper.findAll('button').find((b) => b.text().trim() === '摹本')
    expect(facsimileTab).toBeTruthy()
    await facsimileTab!.trigger('click')
    expect(wrapper.find('.oracle-loupe-surface__img').attributes('alt')).toBe('目 摹本字例')

    // Invert and contrast toggles update image filter only
    await wrapper.find('[data-testid="oracle-invert-toggle"]').trigger('click')
    await wrapper.find('[data-testid="oracle-contrast-toggle"]').trigger('click')
    expect((wrapper.find('.oracle-loupe-surface__img').element as HTMLElement).style.filter).toContain('invert(1)')
    expect(wrapper.find('[data-testid="oracle-workbench-download"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('renders 6 evolution stages and cycles period specimens on click', async () => {
    const mockShard = {
      目: {
        oracle: [{ v: '0 0 400 400', d: 'M10 10H90', src: '合20173' }],
        bronze: [
          { v: '0 0 400 400', d: ['M20 20H80', 'm238.65 187.84z'], p: '西周早期', src: '目爵' },
          { v: '0 0 400 400', d: 'M30 30H70', p: '春秋', src: '鼎' },
        ],
        seal: [{ v: '0 0 400 400', d: 'M40 40H60', src: '說文‧目部' }],
        clerical: [{ v: '0 0 400 400', d: 'M50 50H70', p: '秦', src: '睡虎地' }],
        kaishu: [{ v: '0 0 1000 1000', d: 'M0 0', src: 'Ma Shan Zheng' }],
        xingshu: [{ v: '0 0 1000 1000', d: 'M0 0', src: 'Zhi Mang Xing' }],
      },
    }
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(mockShard), { status: 200 }),
    ) as unknown as typeof fetch

    const entry: OracleEntry = {
      id: 'o:47ioadp9wd',
      origin: 'obimd',
      partition: 'ref',
      status: 'editorial_reference',
      label: '目',
      display: '目',
      references: ['目'],
      image_count: 1,
      occurrence_count: 15,
      document_count: 11,
      note: '',
      course_order: 4,
    }

    const wrapper = mount(OracleEvolutionStrip, {
      props: { entry },
    })
    await flushPromises()

    const cards = wrapper.findAll('.oracle-evo__card')
    expect(cards).toHaveLength(6)
    expect(wrapper.text()).toContain('甲骨文')
    expect(wrapper.text()).toContain('金文')
    expect(wrapper.text()).toContain('小篆')
    expect(wrapper.text()).toContain('隶书')
    expect(wrapper.text()).toContain('正楷')
    expect(wrapper.text()).toContain('行书')

    // Click 金文 card once to focus, twice to cycle to 春秋
    const bronzeBtn = cards[1].find('button')
    await bronzeBtn.trigger('click')
    expect(wrapper.find('.oracle-evo__detail').text()).toContain('西周早期')
    await bronzeBtn.trigger('click')
    expect(wrapper.find('.oracle-evo__detail').text()).toContain('春秋')
  })

  it('gracefully shows notice for undeciphered entries without fetching shards', async () => {
    const fetchSpy = vi.fn()
    globalThis.fetch = fetchSpy as unknown as typeof fetch

    const entry: OracleEntry = {
      id: 'h:undec',
      origin: 'hust',
      partition: 'undeciphered',
      status: 'dataset_undeciphered',
      label: 'U123',
      display: 'U123',
      references: [],
      image_count: 1,
      occurrence_count: 1,
      document_count: 1,
      note: '',
      course_order: 0,
    }

    const wrapper = mount(OracleEvolutionStrip, {
      props: { entry },
    })
    await flushPromises()

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(wrapper.find('.oracle-evo__empty').exists()).toBe(true)
  })

  it('renders interactive plate bbox overlay and navigates when linked token box is clicked', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/oracle/entry', component: { template: '<div />' } },
      ],
    })
    await router.push('/oracle/entry?id=o:47ioadp9wd&n=0')
    await router.isReady()
    const pushSpy = vi.spyOn(router, 'push')

    const inscription: OracleInscription = {
      sentence_id: 's1',
      document_id: 'd1',
      document_width: 2000,
      document_height: 2600,
      group_category: '賓組',
      token_count: 2,
      tokens: [
        {
          token_id: 't1',
          label: '目',
          bbox: '300,400,120,88',
          reference_candidates: ['目'],
          selected: true,
          entry_id: 'o:47ioadp9wd',
          sample_ordinal: 0,
        },
        {
          token_id: 't2',
          label: '日',
          bbox: '500,400,100,90',
          reference_candidates: ['日'],
          selected: false,
          entry_id: 'o:p8w7ujqanz',
          sample_ordinal: 2,
        },
      ],
    }

    const wrapper = mount(OraclePlateViewer, {
      props: {
        entryId: 'o:47ioadp9wd',
        sampleOrdinal: 0,
        rubbingName: 'H20332',
        inscription,
      },
      global: { plugins: [router, createPinia()] },
    })

    const svg = wrapper.find('.oracle-plate__overlay')
    expect(svg.exists()).toBe(true)
    expect(svg.attributes('viewBox')).toBe('0 0 2000 2600')

    const rects = wrapper.findAll('.oracle-plate__box')
    expect(rects).toHaveLength(2)
    expect(rects[0].classes()).toContain('is-selected')
    expect(rects[1].classes()).toContain('is-linked')

    const chips = wrapper.findAll('.oracle-token-chip')
    expect(chips[0].attributes('aria-current')).toBe('true')
    expect(chips[1].attributes('aria-current')).toBeUndefined()

    // Hovering chip highlights corresponding bbox rect
    await chips[1].trigger('mouseenter')
    expect(rects[1].classes()).toContain('is-hovered')
    await chips[1].trigger('mouseleave')
    expect(rects[1].classes()).not.toContain('is-hovered')

    // Invert/contrast toggles apply to plate image only
    await wrapper.find('[data-testid="oracle-plate-invert"]').trigger('click')
    expect((wrapper.find('.oracle-context').element as HTMLElement).style.filter).toContain('invert(1)')
    expect(wrapper.find('[data-testid="oracle-plate-download-gloss"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="oracle-plate-download-img"]').exists()).toBe(true)

    await rects[1].trigger('click')
    expect(pushSpy).toHaveBeenCalledWith({
      path: '/oracle/entry',
      query: { id: 'o:p8w7ujqanz', n: '2' },
    })
  })
})
