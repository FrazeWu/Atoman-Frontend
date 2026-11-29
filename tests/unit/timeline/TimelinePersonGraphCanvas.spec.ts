import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import TimelinePersonGraphCanvas from '@/components/timeline/TimelinePersonGraphCanvas.vue'

describe('TimelinePersonGraphCanvas', () => {
  const sampleGraph = {
    nodes: [
      { id: 'p-1', name: '晋文公', birth_year: -697, death_year: -628, polity_id: 'pol-jin' },
      { id: 'p-2', name: '秦穆公', birth_year: -682, death_year: -621, polity_id: 'pol-qin' },
    ],
    edges: [
      {
        id: 'e-1',
        source: 'p-1',
        target: 'p-2',
        label: '秦晋之好 · 城濮前盟',
        relation_by: 'event',
      },
    ],
  }

  it('renders VueFlow person nodes with polity names, BCE lifespans, and center highlight', () => {
    const wrapper = mount(TimelinePersonGraphCanvas, {
      props: {
        graph: sampleGraph,
        centerPersonId: 'p-1',
        polities: [
          {
            id: 'pol-jin',
            slug: 'jin',
            name: '晋国',
            start_year: -770,
            end_year: -376,
            color_hex: '#7a3e65',
          },
        ],
      },
      global: {
        stubs: {
          RouterLink: {
            props: ['to'],
            template: '<a :href="to"><slot /></a>',
          },
          Background: true,
          Controls: true,
          VueFlow: {
            props: ['nodes', 'edges'],
            emits: ['node-click'],
            template: `
              <div class="stub-flow">
                <div
                  v-for="node in nodes"
                  :key="node.id"
                  class="stub-node"
                  :data-node-id="node.id"
                  @click="$emit('node-click', { node })"
                >
                  <slot name="node-default" :data="node.data" />
                </div>
              </div>
            `,
          },
        },
      },
    })

    expect(wrapper.text()).toContain('晋文公')
    expect(wrapper.text()).toContain('晋国')
    expect(wrapper.text()).toContain('公元前 697 年 — 公元前 628 年')
    expect(wrapper.text()).toContain('当前聚焦')
    expect(wrapper.text()).toContain('秦穆公')
  })

  it('emits focus-person when a person node is clicked', async () => {
    const wrapper = mount(TimelinePersonGraphCanvas, {
      props: {
        graph: sampleGraph,
        centerPersonId: '',
      },
      global: {
        stubs: {
          RouterLink: { template: '<a><slot /></a>' },
          Background: true,
          Controls: true,
          VueFlow: {
            props: ['nodes'],
            emits: ['node-click'],
            template: `
              <div>
                <button
                  v-for="node in nodes"
                  :key="node.id"
                  type="button"
                  :data-test-node="node.id"
                  @click="$emit('node-click', { node })"
                >
                  {{ node.data.name }}
                </button>
              </div>
            `,
          },
        },
      },
    })

    await wrapper.get('[data-test-node="p-2"]').trigger('click')
    expect(wrapper.emitted('focus-person')).toEqual([['p-2']])
  })
})
