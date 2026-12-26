import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import TimelineBoardStoryView from '@/components/timelineBoards/TimelineBoardStoryView.vue'
import TimelineBoardGridView from '@/components/timelineBoards/TimelineBoardGridView.vue'
import TimelineBoardMatrixView from '@/components/timelineBoards/TimelineBoardMatrixView.vue'
import type {
  TimelineBoard,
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
})
