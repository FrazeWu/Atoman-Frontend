import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import TimelineBoardAxisView from '@/components/timelineBoards/TimelineBoardAxisView.vue'
import TimelineBoardLanesView from '@/components/timelineBoards/TimelineBoardLanesView.vue'
import TimelineBoardStoryView from '@/components/timelineBoards/TimelineBoardStoryView.vue'
import TimelineBoardGridView from '@/components/timelineBoards/TimelineBoardGridView.vue'
import TimelineBoardMatrixView from '@/components/timelineBoards/TimelineBoardMatrixView.vue'
import type {
  TimelineBoard,
  TimelineBoardEdge,
  TimelineBoardEntity,
  TimelineBoardLane,
  TimelineBoardNode,
  TimelineBoardNodeEntity,
} from '@/types/timelineBoard'

const board: TimelineBoard = {
  id: 'board-1',
  user_id: 'u-1',
  title: 'P1 测试板',
  description: '',
  template_key: 'blank',
  axis_mode: 'sequence',
  secondary_calendar: 'none',
  timezone: 'Asia/Shanghai',
  calendar_config: {},
  visibility: 'private',
  tags: [],
  tag_colors: {},
  created_at: '',
  updated_at: '',
}

const lanes: TimelineBoardLane[] = [
  { id: 'lane-1', board_id: 'board-1', title: '主线', description: '', color: '#2563eb', sort_order: 1, collapsed: false, created_at: '', updated_at: '' },
]

const nodes: TimelineBoardNode[] = [
  {
    id: 'n-1',
    board_id: 'board-1',
    lane_id: 'lane-1',
    node_kind: 'event',
    title: '开篇',
    body: '说明内容',
    cover_url: '',
    scheduled: true,
    start_value: { seq: 1, label: '第一章' },
    start_sort_key: 1,
    sort_order: 1,
    narrative_order: 2,
    color: '',
    tags: ['重点'],
    sources: [],
    start_display: '第一章',
    created_at: '',
    updated_at: '',
  },
]

const entities: TimelineBoardEntity[] = [
  { id: 'e-1', board_id: 'board-1', kind: 'person', name: '张三', description: '', color: '#2563eb', created_at: '', updated_at: '' },
]

const bindings: TimelineBoardNodeEntity[] = [
  { id: 'b-1', board_id: 'board-1', node_id: 'n-1', entity_id: 'e-1', role: '主角', created_at: '' },
]

describe('Timeline Boards P1 views', () => {
  it('renders Story view with jump rail and node details', () => {
    const wrapper = mount(TimelineBoardStoryView, { props: { lanes, nodes, links: [] } })
    expect(wrapper.text()).toContain('第一章')
    expect(wrapper.text()).toContain('开篇')
    expect(wrapper.text()).toContain('说明内容')
  })

  it('renders Grid view with lane row and stage column', () => {
    const wrapper = mount(TimelineBoardGridView, { props: { board, lanes, nodes } })
    expect(wrapper.text()).toContain('主线')
    expect(wrapper.text()).toContain('第一章')
    expect(wrapper.text()).toContain('开篇')
  })

  it('renders Matrix view with entity binding role and emits unbind on click', async () => {
    const wrapper = mount(TimelineBoardMatrixView, {
      props: { entities, nodeEntities: bindings, nodes },
    })
    expect(wrapper.text()).toContain('张三')
    expect(wrapper.text()).toContain('主角')
    await wrapper.get('.tbm-mark').trigger('click')
    expect(wrapper.emitted('unbind-entity')?.[0]).toEqual(['b-1'])
  })

  it('renders Axis view with single/split toggle, era band, elapsed gap, relation chip, and quick-add', async () => {
    const gregorianBoard: TimelineBoard = { ...board, axis_mode: 'gregorian' }
    const twoLanes: TimelineBoardLane[] = [
      lanes[0],
      { id: 'lane-2', board_id: 'board-1', title: '支线', description: '', color: '#059669', sort_order: 2, collapsed: false, created_at: '', updated_at: '' },
    ]
    const axisNodes: TimelineBoardNode[] = [
      {
        ...nodes[0],
        id: 'band-1',
        node_kind: 'era_band',
        title: '第一阶段',
        start_value: { year: 2020 },
        start_sort_key: 2020,
        start_display: '2020年',
        end_display: '2022年',
      },
      {
        ...nodes[0],
        id: 'a-1',
        lane_id: 'lane-1',
        title: '起因事件',
        start_value: { year: 2020 },
        start_sort_key: 2020,
        start_display: '2020年',
      },
      {
        ...nodes[0],
        id: 'a-2',
        lane_id: 'lane-2',
        title: '结果事件',
        start_value: { year: 2023 },
        start_sort_key: 2023,
        start_display: '2023年',
      },
    ]
    const edges: TimelineBoardEdge[] = [
      {
        id: 'edge-1',
        board_id: 'board-1',
        source_node_id: 'a-1',
        target_node_id: 'a-2',
        relation_type: 'causes',
        label: '',
        note: '',
        created_at: '',
        updated_at: '',
      },
    ]
    const wrapper = mount(TimelineBoardAxisView, {
      props: {
        board: gregorianBoard,
        lanes: twoLanes,
        nodes: axisNodes,
        edges,
        links: [],
        tagColors: {},
      },
    })
    expect(wrapper.find('.tba-band').text()).toContain('第一阶段')
    expect(wrapper.find('.tba-rail-legend').text()).toContain('主线')
    expect(wrapper.find('.tba-rail-legend').text()).toContain('支线')
    expect(wrapper.text()).toContain('间隔约 3 年')
    expect(wrapper.text()).toContain('→ 因果「结果事件」')
    expect(wrapper.text()).toContain('← 因果「起因事件」')

    const splitBtn = wrapper.findAll('.tba-seg__btn').find((b) => b.text() === '左右对照')
    expect(splitBtn).toBeDefined()
    await splitBtn!.trigger('click')
    expect(wrapper.find('.tba-axis.is-split').exists()).toBe(true)
    expect(wrapper.find('.tba-row.is-left').exists()).toBe(true)
    expect(wrapper.find('.tba-row.is-right').exists()).toBe(true)

    const input = wrapper.get('.tba-quick-input')
    await input.setValue('补充事件')
    await input.trigger('keyup.enter')
    expect(wrapper.emitted('quick-create')?.[0]).toEqual(['补充事件', 'lane-1'])
  })

  it('aligns nodes from multiple lanes under a shared time column in Lanes view', () => {
    const twoLanes: TimelineBoardLane[] = [
      lanes[0],
      { id: 'lane-2', board_id: 'board-1', title: '支线', description: '', color: '#059669', sort_order: 2, collapsed: false, created_at: '', updated_at: '' },
    ]
    const alignedNodes: TimelineBoardNode[] = [
      {
        ...nodes[0],
        id: 'l-1',
        lane_id: 'lane-1',
        title: '主线事件',
        start_value: { year: 2020 },
        start_sort_key: 2020,
        start_display: '2020年',
      },
      {
        ...nodes[0],
        id: 'l-2',
        lane_id: 'lane-2',
        title: '支线事件',
        start_value: { year: 2020 },
        start_sort_key: 2020,
        start_display: '2020年',
      },
    ]
    const wrapper = mount(TimelineBoardLanesView, {
      props: {
        lanes: twoLanes,
        nodes: alignedNodes,
        edges: [],
        links: [],
        tagColors: {},
      },
    })
    const headers = wrapper.findAll('thead th.tbl-time-col').map((th) => th.text())
    expect(headers).toEqual(['2020年'])
    const rows = wrapper.findAll('tbody tr.tbl-lane-row')
    expect(rows).toHaveLength(2)
    expect(rows[0].findAll('td.tbl-slot')[0].text()).toContain('主线事件')
    expect(rows[1].findAll('td.tbl-slot')[0].text()).toContain('支线事件')
  })
})
