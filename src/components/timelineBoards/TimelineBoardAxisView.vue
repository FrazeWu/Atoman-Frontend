<template>
  <div class="tba-wrap">
    <!-- Compact mode bar -->
    <div class="tba-bar">
      <div class="tba-seg" role="group" aria-label="时间轴排版">
        <button
          type="button"
          class="tba-seg__btn"
          :class="{ 'is-active': layoutMode === 'single' }"
          @click="layoutMode = 'single'"
        >
          单列
        </button>
        <button
          type="button"
          class="tba-seg__btn"
          :class="{ 'is-active': layoutMode === 'split' }"
          @click="layoutMode = 'split'"
        >
          左右对照
        </button>
      </div>

      <div v-if="lanes.length && displayItems.length <= 2" class="tba-legend" aria-label="轨道图例">
        <span v-for="(lane, idx) in lanes" :key="lane.id" class="tba-legend__item">
          <i class="tba-dot" :style="{ background: lane.color }" />
          <span>{{ lane.title }}</span>
          <small v-if="layoutMode === 'split'" class="tba-side-tag">{{ idx === 0 ? '左' : '右' }}</small>
        </span>
      </div>
    </div>

    <div class="tba-body" :class="{ 'has-rail': displayItems.length > 2 }">
      <!-- Compact Jump Rail -->
      <nav v-if="displayItems.length > 2" class="tba-rail" aria-label="快速跳转">
        <span class="tba-rail__heading">纪年跳转</span>
        <button
          v-for="item in displayItems"
          :key="`rail-${item.node.id}`"
          type="button"
          class="tba-rail__item"
          :class="{
            'is-active': activeId === item.node.id,
            'is-band': item.node.node_kind === 'era_band',
          }"
          @click="jumpTo(item.node.id)"
        >
          <span class="tba-rail__date">{{ item.node.start_display || '未排期' }}</span>
          <span class="tba-rail__title">{{ item.node.title }}</span>
        </button>

        <div v-if="lanes.length" class="tba-rail-legend" aria-label="轨道图例">
          <span class="tba-rail__heading">轨道图例</span>
          <span v-for="(lane, idx) in lanes" :key="`rail-lane-${lane.id}`" class="tba-legend__item">
            <i class="tba-dot" :style="{ background: lane.color }" />
            <span>{{ lane.title }}</span>
            <small v-if="layoutMode === 'split'" class="tba-side-tag">{{ idx === 0 ? '左' : '右' }}</small>
          </span>
        </div>
      </nav>

      <!-- Main Vertical Axis -->
      <div class="tba-axis" :class="{ 'is-split': layoutMode === 'split' }">
        <div class="tba-spine" aria-hidden="true" />

        <div v-if="!displayItems.length" class="tba-empty">
          暂无已排期节点，在下方输入标题即可开始梳理。
        </div>

        <template v-for="(item, idx) in displayItems" :key="item.node.id">
          <!-- Elapsed gap marker between consecutive scheduled events -->
          <div
            v-if="item.gapLabel"
            class="tba-gap"
            :class="{ 'tba-gap--split': layoutMode === 'split' }"
          >
            <span class="tba-gap__pill">{{ item.gapLabel }}</span>
          </div>

          <!-- Inline Era Band section divider -->
          <button
            v-if="item.node.node_kind === 'era_band'"
            :id="`axis-node-${item.node.id}`"
            type="button"
            class="tba-band"
            :style="{
              borderLeftColor: item.node.color || '#7c3aed',
              background: bandBg(item.node.color),
            }"
            @click="emit('edit-node', item.node)"
          >
            <span class="tba-band__title">{{ item.node.title }}</span>
            <span class="tba-band__range">
              {{ item.node.start_display || '—' }}<template v-if="item.node.end_display"> – {{ item.node.end_display }}</template>
            </span>
          </button>

          <!-- Regular Event / Milestone / Span row -->
          <div
            v-else
            :id="`axis-node-${item.node.id}`"
            class="tba-row"
            :class="[
              layoutMode === 'split' ? (item.side === 'left' ? 'is-left' : 'is-right') : 'is-single',
              {
                'is-child': Boolean(item.node.parent_node_id),
                'is-pulsing': pulsedId === item.node.id,
                'is-milestone': item.node.node_kind === 'milestone',
              },
            ]"
          >
            <!-- Single-column date gutter -->
            <div v-if="layoutMode === 'single'" class="tba-date-col">
              <div class="tba-date-main">
                {{ item.node.start_display || '未定时间' }}
              </div>
              <div v-if="item.node.end_display" class="tba-date-end">
                至 {{ item.node.end_display }}
              </div>
              <div v-if="item.node.chinese_label" class="tba-date-cn">
                {{ item.node.chinese_label }}
              </div>
            </div>

            <!-- Spine marker dot -->
            <div class="tba-marker-col" aria-hidden="true">
              <span
                class="tba-marker"
                :class="{ 'is-milestone': item.node.node_kind === 'milestone' }"
                :style="{ background: item.accentColor }"
              />
            </div>

            <!-- Node Card -->
            <article
              class="tba-card"
              @click="emit('edit-node', item.node)"
            >
              <div v-if="layoutMode === 'split'" class="tba-card__split-date">
                <strong>{{ item.node.start_display || '未定时间' }}</strong>
                <span v-if="item.node.end_display">– {{ item.node.end_display }}</span>
                <span v-if="item.node.chinese_label" class="tba-date-cn">{{ item.node.chinese_label }}</span>
              </div>

              <div class="tba-card__head">
                <span v-if="item.laneTitle" class="tba-lane-badge">
                  <i class="tba-dot" :style="{ background: item.accentColor }" />
                  {{ item.laneTitle }}
                </span>
                <span v-if="item.node.node_kind === 'milestone'" class="tba-kind-badge">里程碑</span>
                <span v-if="item.node.node_kind === 'span'" class="tba-kind-badge">阶段</span>
                <span v-if="item.node.parent_node_id" class="tba-kind-badge">子节点</span>
                <span v-if="item.node.weekday_label" class="tba-weekday">{{ item.node.weekday_label }}</span>
              </div>

              <h3 class="tba-card__title">{{ item.node.title }}</h3>
              <img
                v-if="safeHref(item.node.cover_url)"
                :src="safeHref(item.node.cover_url)"
                :alt="item.node.title"
                class="tba-cover"
                loading="lazy"
              />
              <p v-if="item.node.body" class="tba-card__body">{{ item.node.body }}</p>

              <!-- Inline relation jump chips -->
              <div v-if="item.relations.length" class="tba-rels">
                <button
                  v-for="rel in item.relations"
                  :key="rel.id"
                  type="button"
                  class="tba-rel-chip"
                  :style="{ borderColor: rel.color, color: rel.color }"
                  @click.stop="jumpTo(rel.targetId)"
                >
                  {{ rel.arrow }} {{ rel.relLabel }}「{{ rel.targetTitle }}」
                </button>
              </div>

              <!-- Tags, Entities, Sources, Cross-module Links -->
              <div
                v-if="item.node.tags?.length || item.entities.length || item.node.sources?.length || item.links.length"
                class="tba-foot"
              >
                <span
                  v-for="tag in item.node.tags || []"
                  :key="tag"
                  class="tba-chip"
                  :style="tagStyle(tag)"
                >
                  {{ tag }}
                </span>
                <span
                  v-for="ent in item.entities"
                  :key="ent.bindingId"
                  class="tba-chip tba-chip--entity"
                >
                  {{ ent.name }}<template v-if="ent.role">·{{ ent.role }}</template>
                </span>
                <a
                  v-for="(src, sIdx) in item.node.sources || []"
                  :key="`src-${sIdx}`"
                  :href="safeHref(src.url) || undefined"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="tba-link"
                  @click.stop
                >
                  {{ src.title }}
                </a>
                <a
                  v-for="lk in item.links"
                  :key="lk.id"
                  :href="safeHref(lk.url) || undefined"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="tba-link tba-link--mod"
                  @click.stop
                >
                  {{ linkKindLabel(lk.target_kind) }} · {{ lk.title }}
                </a>
              </div>
            </article>
          </div>

          <!-- Hover inline insert trigger between nodes -->
          <div
            v-if="!readonly && idx < displayItems.length - 1"
            class="tba-insert-slot"
            :class="{ 'is-split': layoutMode === 'split' }"
          >
            <button
              type="button"
              class="tba-insert-btn"
              @click="emit('add-node', item.node.lane_id || '')"
            >
              + 在此插入
            </button>
          </div>
        </template>

        <!-- Bottom quick-add bar -->
        <div v-if="!readonly" class="tba-quick-add" :class="{ 'is-split': layoutMode === 'split' }">
          <input
            v-model="quickTitle"
            class="tba-quick-input"
            placeholder="+ 新增节点标题，回车保存…"
            @keyup.enter="submitQuickAdd"
          />
          <select v-if="lanes.length" v-model="quickLaneId" class="tba-quick-lane" aria-label="选择轨道">
            <option v-for="l in lanes" :key="l.id" :value="l.id">{{ l.title }}</option>
            <option value="">跨轨 / 未分组</option>
          </select>
          <button
            type="button"
            class="tba-quick-btn"
            :disabled="!quickTitle.trim()"
            @click="submitQuickAdd"
          >
            添加
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type {
  TimelineBoard,
  TimelineBoardEdge,
  TimelineBoardEntity,
  TimelineBoardLane,
  TimelineBoardLink,
  TimelineBoardNode,
  TimelineBoardNodeEntity,
} from '@/types/timelineBoard'
import { RELATION_META, linkKindLabel, safeHref } from '@/utils/timelineCalendar'

const props = defineProps<{
  board: TimelineBoard
  lanes: TimelineBoardLane[]
  nodes: TimelineBoardNode[]
  edges: TimelineBoardEdge[]
  links: TimelineBoardLink[]
  entities?: TimelineBoardEntity[]
  nodeEntities?: TimelineBoardNodeEntity[]
  tagColors: Record<string, string>
  orderMode?: 'chronological' | 'narrative'
  readonly?: boolean
}>()

const emit = defineEmits<{
  'edit-node': [node: TimelineBoardNode]
  'add-node': [laneId: string]
  'quick-create': [title: string, laneId: string]
}>()

const layoutMode = ref<'single' | 'split'>('single')
const activeId = ref('')
const pulsedId = ref('')
const quickTitle = ref('')
const quickLaneId = ref(props.lanes[0]?.id || '')

watch(
  () => props.lanes,
  (list) => {
    if (!quickLaneId.value && list.length) {
      quickLaneId.value = list[0].id
    }
  },
)

const laneMap = computed(() => new Map(props.lanes.map((l) => [l.id, l])))
const nodeMap = computed(() => new Map(props.nodes.map((n) => [n.id, n])))
const entityMap = computed(() => new Map((props.entities ?? []).map((e) => [e.id, e])))
const primaryLaneId = computed(() => props.lanes[0]?.id || '')

const scheduledNodes = computed(() => props.nodes.filter((n) => n.scheduled))

function computeGapLabel(prev: TimelineBoardNode, cur: TimelineBoardNode): string {
  if (props.orderMode === 'narrative' || props.board.axis_mode === 'sequence') return ''
  if (prev.node_kind === 'era_band' || cur.node_kind === 'era_band') return ''
  if (prev.start_sort_key == null || cur.start_sort_key == null) return ''
  const diffYears = cur.start_sort_key - prev.start_sort_key
  if (diffYears < -0.001) return ''
  if (Math.abs(diffYears) < 0.0005) return '同期'
  const approxDays = Math.round(diffYears * 365.25)
  if (diffYears >= 1.5) {
    const rounded = Math.round(diffYears)
    return `间隔约 ${rounded} 年`
  }
  if (approxDays >= 45) {
    return `间隔约 ${Math.round(approxDays / 30)} 个月`
  }
  if (approxDays >= 1) {
    return `间隔 ${approxDays} 天`
  }
  if (props.board.axis_mode === 'datetime') {
    const approxHours = Math.max(1, Math.round(diffYears * 365.25 * 24))
    return `间隔约 ${approxHours} 小时`
  }
  return '同日'
}

const displayItems = computed(() => {
  const list = scheduledNodes.value
  return list.map((node, index) => {
    const lane = node.lane_id ? laneMap.value.get(node.lane_id) : undefined
    const accentColor = node.color || lane?.color || '#2563eb'
    const side: 'left' | 'right' =
      !primaryLaneId.value || !node.lane_id || node.lane_id === primaryLaneId.value ? 'left' : 'right'
    const prev = index > 0 ? list[index - 1] : null
    const gapLabel = prev ? computeGapLabel(prev, node) : ''

    const relations = props.edges
      .filter((e) => e.source_node_id === node.id || e.target_node_id === node.id)
      .map((e) => {
        const isOut = e.source_node_id === node.id
        const otherId = isOut ? e.target_node_id : e.source_node_id
        const other = nodeMap.value.get(otherId)
        if (!other) return null
        const meta = RELATION_META[e.relation_type] || RELATION_META.relates_to
        return {
          id: e.id,
          targetId: otherId,
          targetTitle: other.title,
          relLabel: e.label || meta.label,
          arrow: isOut ? '→' : '←',
          color: meta.color,
        }
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))

    const entities = (props.nodeEntities ?? [])
      .filter((b) => b.node_id === node.id)
      .map((b) => {
        const ent = entityMap.value.get(b.entity_id)
        if (!ent) return null
        return { bindingId: b.id, name: ent.name, role: b.role }
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))

    return {
      node,
      laneTitle: lane?.title || '',
      accentColor,
      side,
      gapLabel,
      relations,
      entities,
      links: props.links.filter((l) => l.node_id === node.id),
    }
  })
})

function tagStyle(tag: string) {
  const color = props.tagColors?.[tag]
  if (!color) return {}
  return { borderColor: color, color }
}

function bandBg(color?: string) {
  const c = color || '#7c3aed'
  return `color-mix(in srgb, ${c} 8%, var(--a-color-bg, #fff))`
}

let pulseTimer: ReturnType<typeof setTimeout> | null = null

function jumpTo(id: string) {
  activeId.value = id
  pulsedId.value = id
  const el = document.getElementById(`axis-node-${id}`)
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  if (pulseTimer) clearTimeout(pulseTimer)
  pulseTimer = setTimeout(() => {
    if (pulsedId.value === id) pulsedId.value = ''
  }, 1800)
}

function submitQuickAdd() {
  const title = quickTitle.value.trim()
  if (!title) return
  emit('quick-create', title, quickLaneId.value)
  quickTitle.value = ''
}
</script>

<style scoped>
.tba-wrap {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.tba-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}

.tba-seg {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  padding: 0.2rem;
  background: var(--a-color-surface-muted);
  border-radius: var(--a-radius-control, 4px);
}

.tba-seg__btn {
  padding: 0.26rem 0.68rem;
  border: 1px solid transparent;
  border-radius: var(--a-radius-control, 4px);
  background: transparent;
  color: var(--a-color-muted-soft);
  font-size: 0.78rem;
  font-weight: 500;
  cursor: pointer;
}

.tba-seg__btn:hover:not(.is-active) {
  color: var(--a-color-fg);
}

.tba-seg__btn.is-active {
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  border-color: var(--a-color-border-soft);
}

.tba-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
  font-size: 0.76rem;
  color: var(--a-color-muted);
}

.tba-legend__item {
  display: inline-flex;
  align-items: center;
  gap: 0.32rem;
}

.tba-side-tag {
  font-size: 0.68rem;
  padding: 0 0.25rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 4px;
}

.tba-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: 0 0 auto;
}

.tba-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.25rem;
  align-items: start;
}

.tba-body.has-rail {
  grid-template-columns: 196px minmax(0, 1fr);
}

.tba-rail {
  position: sticky;
  top: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  max-height: calc(100vh - 8rem);
  overflow-y: auto;
  padding-right: 0.3rem;
}

.tba-rail__heading {
  padding: 0.2rem 0.55rem 0.1rem;
  font-size: 0.72rem;
  font-weight: 500;
  color: var(--a-color-muted);
}

.tba-rail-legend {
  display: flex;
  flex-direction: column;
  gap: 0.38rem;
  margin-top: 0.65rem;
  padding: 0.65rem 0.55rem 0;
  border-top: 1px solid var(--a-color-border-soft);
  font-size: 0.76rem;
  color: var(--a-color-text-secondary);
}

.tba-rail__item {
  display: flex;
  flex-direction: column;
  gap: 0.08rem;
  padding: 0.36rem 0.55rem;
  border: 1px solid transparent;
  border-radius: var(--a-radius-control, 4px);
  background: transparent;
  color: var(--a-color-muted);
  text-align: left;
  cursor: pointer;
}

.tba-rail__item:hover,
.tba-rail__item.is-active {
  background: var(--a-color-surface-muted, #f1f5f9);
  border-color: var(--a-color-border-soft);
  color: var(--a-color-fg);
}

.tba-rail__item.is-band .tba-rail__title {
  font-weight: 500;
  color: #7c3aed;
}

.tba-rail__date {
  font-size: 0.7rem;
}

.tba-rail__title {
  font-size: 0.78rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tba-axis {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  padding-bottom: 1rem;
}

.tba-spine {
  position: absolute;
  top: 0.5rem;
  bottom: 3.5rem;
  left: 146px;
  width: 2px;
  background: var(--a-color-border-soft);
  pointer-events: none;
}

.tba-axis.is-split .tba-spine {
  left: 50%;
  transform: translateX(-50%);
}

.tba-gap {
  position: relative;
  z-index: 1;
  padding-left: 120px;
  margin: 0.15rem 0;
}

.tba-gap--split {
  padding-left: 0;
  display: flex;
  justify-content: center;
}

.tba-gap__pill {
  display: inline-block;
  padding: 0.08rem 0.5rem;
  border-radius: var(--a-radius-control, 4px);
  border: 1px solid var(--a-color-border-soft);
  background: var(--a-color-bg, #fff);
  font-size: 0.7rem;
  color: var(--a-color-muted);
}

.tba-band {
  position: relative;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
  margin: 0.5rem 0;
  padding: 0.55rem 0.9rem;
  border: 1px solid var(--a-color-border-soft);
  border-left: 4px solid #7c3aed;
  border-radius: var(--a-radius-control, 4px);
  text-align: left;
  cursor: pointer;
  color: var(--a-color-fg);
}

.tba-band__title {
  font-size: 0.92rem;
  font-weight: 500;
}

.tba-band__range {
  font-size: 0.76rem;
  color: var(--a-color-muted);
}

.tba-row {
  position: relative;
  z-index: 1;
  display: grid;
  gap: 0.8rem;
  align-items: start;
}

.tba-row.is-single {
  grid-template-columns: 132px 16px minmax(0, 1fr);
}

.tba-row.is-child .tba-card {
  margin-left: 1.5rem;
}

.tba-row.is-left {
  grid-template-columns: minmax(0, 1fr) 16px minmax(0, 1fr);
}

.tba-row.is-left .tba-marker-col {
  grid-column: 2;
  grid-row: 1;
}

.tba-row.is-left .tba-card {
  grid-column: 1;
  grid-row: 1;
}

.tba-row.is-right {
  grid-template-columns: minmax(0, 1fr) 16px minmax(0, 1fr);
}

.tba-row.is-right .tba-marker-col {
  grid-column: 2;
  grid-row: 1;
}

.tba-row.is-right .tba-card {
  grid-column: 3;
  grid-row: 1;
}

.tba-date-col {
  padding-top: 0.55rem;
  text-align: right;
  font-size: 0.78rem;
  line-height: 1.45;
}

.tba-date-main {
  font-weight: 500;
  color: var(--a-color-fg);
}

.tba-date-end {
  font-size: 0.72rem;
  color: var(--a-color-muted);
}

.tba-date-cn {
  font-size: 0.71rem;
  color: #7c3aed;
}

.tba-marker-col {
  display: flex;
  justify-content: center;
  padding-top: 0.72rem;
}

.tba-marker {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 2px solid var(--a-color-bg, #fff);
  box-shadow: 0 0 0 1px var(--a-color-border-soft);
}

.tba-marker.is-milestone {
  border-radius: 2px;
  transform: rotate(45deg);
}

.tba-card {
  padding: 0.85rem 1rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card, 4px);
  background: var(--a-color-bg, #fff);
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.tba-card:hover {
  background: var(--a-color-surface, #f8fafc);
  border-color: var(--a-color-text-secondary);
}

.tba-row.is-pulsing .tba-card {
  border-color: #2563eb;
  background: color-mix(in srgb, #2563eb 7%, var(--a-color-bg, #fff));
}

.tba-card__split-date {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  align-items: baseline;
  margin-bottom: 0.25rem;
  font-size: 0.76rem;
  color: var(--a-color-muted);
}

.tba-card__head {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  align-items: center;
  margin-bottom: 0.2rem;
}

.tba-lane-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  font-size: 0.73rem;
  color: var(--a-color-muted);
}

.tba-kind-badge,
.tba-weekday {
  padding: 0.02rem 0.38rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  font-size: 0.68rem;
  color: var(--a-color-muted);
}

.tba-card__title {
  margin: 0;
  font-size: 0.96rem;
  font-weight: 500;
  line-height: 1.45;
  color: var(--a-color-fg);
}

.tba-cover {
  margin-top: 0.5rem;
  max-height: 220px;
  border-radius: var(--a-radius-control, 4px);
  object-fit: cover;
}

.tba-card__body {
  margin: 0.4rem 0 0;
  font-size: 0.85rem;
  line-height: 1.6;
  color: var(--a-color-text-secondary, #334155);
  white-space: pre-wrap;
}

.tba-rels {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin-top: 0.5rem;
}

.tba-rel-chip {
  padding: 0.1rem 0.45rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: transparent;
  font-size: 0.72rem;
  cursor: pointer;
}

.tba-rel-chip:hover {
  background: var(--a-color-surface-muted, #f8fafc);
}

.tba-foot {
  margin-top: 0.55rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.tba-chip,
.tba-link {
  padding: 0.06rem 0.42rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  font-size: 0.71rem;
  color: var(--a-color-muted);
  text-decoration: none;
}

.tba-chip--entity {
  color: var(--a-color-fg);
}

.tba-link--mod {
  color: #2563eb;
  border-color: #bfdbfe;
}

.tba-insert-slot {
  position: relative;
  z-index: 1;
  height: 16px;
  padding-left: 160px;
  display: flex;
  align-items: center;
}

.tba-insert-slot.is-split {
  padding-left: 0;
  justify-content: center;
}

.tba-insert-btn {
  opacity: 0;
  padding: 0.05rem 0.45rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  color: var(--a-color-muted);
  font-size: 0.68rem;
  cursor: pointer;
  transition: opacity 0.14s ease;
}

.tba-insert-slot:hover .tba-insert-btn,
.tba-insert-btn:focus {
  opacity: 1;
  color: var(--a-color-fg);
  border-color: var(--a-color-fg);
}

.tba-quick-add {
  position: relative;
  z-index: 1;
  margin-top: 0.75rem;
  padding-left: 160px;
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  align-items: center;
}

.tba-quick-add.is-split {
  padding-left: 0;
  justify-content: center;
}

.tba-quick-input {
  flex: 1 1 220px;
  padding: 0.45rem 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
  font-size: 0.84rem;
}

.tba-quick-lane,
.tba-quick-btn {
  padding: 0.43rem 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
  font-size: 0.8rem;
  cursor: pointer;
}

.tba-empty {
  padding: 2rem 1rem 2rem 160px;
  font-size: 0.86rem;
  color: var(--a-color-muted);
}

@media (max-width: 1020px) {
  .tba-body.has-rail {
    grid-template-columns: 1fr;
  }
  .tba-rail {
    display: none;
  }
}

@media (max-width: 780px) {
  .tba-spine,
  .tba-axis.is-split .tba-spine {
    left: 10px;
    transform: none;
  }
  .tba-row.is-single,
  .tba-row.is-left,
  .tba-row.is-right {
    grid-template-columns: 20px minmax(0, 1fr);
  }
  .tba-date-col {
    display: none;
  }
  .tba-row.is-left .tba-marker-col,
  .tba-row.is-right .tba-marker-col {
    grid-column: 1;
  }
  .tba-row.is-left .tba-card,
  .tba-row.is-right .tba-card {
    grid-column: 2;
  }
  .tba-gap,
  .tba-insert-slot,
  .tba-quick-add,
  .tba-empty {
    padding-left: 28px;
  }
}
</style>
