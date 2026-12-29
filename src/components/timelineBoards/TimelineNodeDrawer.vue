<template>
  <div v-if="open" class="tb-drawer-backdrop" @click.self="emit('close')">
    <aside class="tb-drawer" role="dialog" :aria-label="node ? '编辑节点' : '新建节点'">
      <header class="tb-drawer__head">
        <h3>{{ node ? '编辑节点' : '新建节点' }}</h3>
        <button type="button" class="tb-icon-btn" aria-label="关闭" @click="emit('close')">×</button>
      </header>

      <div class="tb-drawer__body">
        <label class="tb-field">
          <span>标题 *</span>
          <input v-model="form.title" class="tb-input" placeholder="输入节点标题" :disabled="readonly" />
        </label>

        <div class="tb-grid-2">
          <label class="tb-field">
            <span>形态</span>
            <select v-model="form.node_kind" class="tb-select" :disabled="readonly">
              <option v-for="opt in NODE_KIND_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
            </select>
          </label>
          <label class="tb-field">
            <span>轨道</span>
            <select v-model="form.lane_id" class="tb-select" :disabled="readonly">
              <option value="">暂存 / 跨轨</option>
              <option v-for="lane in lanes" :key="lane.id" :value="lane.id">{{ lane.title }}</option>
            </select>
          </label>
        </div>

        <div class="tb-grid-2">
          <label class="tb-field">
            <span>父节点（层级嵌套，可选）</span>
            <select v-model="form.parent_node_id" class="tb-select" :disabled="readonly">
              <option value="">无父节点</option>
              <option v-for="n in otherNodes" :key="`p-${n.id}`" :value="n.id">{{ n.title }}</option>
            </select>
          </label>
          <label class="tb-field">
            <span>讲述顺序</span>
            <input v-model="narrativeOrderInput" type="number" class="tb-input" placeholder="1" :disabled="readonly" />
          </label>
        </div>

        <section v-if="otherNodes.length" class="tb-subsec">
          <strong>相对时间锚点（可选）</strong>
          <div class="tb-grid-2">
            <select v-model="form.anchor_node_id" class="tb-select" :disabled="readonly">
              <option value="">不绑定锚点</option>
              <option v-for="n in otherNodes" :key="`a-${n.id}`" :value="n.id">相对：{{ n.title }}</option>
            </select>
            <input
              v-model="anchorOffsetInput"
              type="number"
              class="tb-input"
              placeholder="偏移天数（如 3 或 -5）"
              :disabled="readonly || !form.anchor_node_id"
            />
          </div>
        </section>

        <label class="tb-check">
          <input v-model="form.scheduled" type="checkbox" :disabled="readonly" />
          <span>已排期（取消勾选则放入暂存箱）</span>
        </label>

        <section class="tb-subsec">
          <strong>{{ form.node_kind === 'span' || form.node_kind === 'era_band' ? '开始时间' : '时间' }}</strong>
          <template v-if="board.axis_mode === 'sequence'">
            <div class="tb-grid-2">
              <label class="tb-field">
                <span>顺序号</span>
                <input v-model="startSeq" type="number" step="0.5" class="tb-input" placeholder="1" :disabled="readonly" />
              </label>
              <label class="tb-field">
                <span>阶段标签</span>
                <input v-model="form.start_value.label" class="tb-input" placeholder="第一阶段 / 第 1 章" :disabled="readonly" />
              </label>
            </div>
          </template>
          <template v-else>
            <div class="tb-grid-3">
              <label class="tb-field">
                <span>年份（前为负）</span>
                <input v-model="startYear" type="number" class="tb-input" placeholder="2024" :disabled="readonly" />
              </label>
              <label class="tb-field">
                <span>月</span>
                <input v-model="startMonth" type="number" min="1" max="64" class="tb-input" placeholder="1" :disabled="readonly" />
              </label>
              <label class="tb-field">
                <span>日</span>
                <input v-model="startDay" type="number" min="1" max="1000" class="tb-input" placeholder="1" :disabled="readonly" />
              </label>
            </div>
            <div v-if="board.axis_mode === 'datetime' || board.axis_mode === 'custom'" class="tb-grid-3">
              <label class="tb-field">
                <span>时</span>
                <input v-model="startHour" type="number" min="0" max="99" class="tb-input" placeholder="0" :disabled="readonly" />
              </label>
              <label class="tb-field">
                <span>分</span>
                <input v-model="startMinute" type="number" min="0" max="239" class="tb-input" placeholder="0" :disabled="readonly" />
              </label>
              <label class="tb-check tb-check--bottom">
                <input v-model="form.start_value.circa" type="checkbox" :disabled="readonly" />
                <span>约数</span>
              </label>
            </div>
            <div v-else class="tb-grid-2">
              <label class="tb-field">
                <span>季候（可选）</span>
                <select v-model="form.start_value.season" class="tb-select" :disabled="readonly">
                  <option value="">不填</option>
                  <option value="spring">春</option>
                  <option value="summer">夏</option>
                  <option value="autumn">秋</option>
                  <option value="winter">冬</option>
                </select>
              </label>
              <label class="tb-check tb-check--bottom">
                <input v-model="form.start_value.circa" type="checkbox" :disabled="readonly" />
                <span>约数</span>
              </label>
            </div>
            <p v-if="chineseEraPreview" class="tb-hint">中国纪年：{{ chineseEraPreview }}</p>
            <p v-if="customDatePreview" class="tb-hint">历法显示：{{ customDatePreview }}</p>
          </template>
        </section>

        <section v-if="form.node_kind === 'span' || form.node_kind === 'era_band'" class="tb-subsec">
          <strong>结束时间</strong>
          <template v-if="board.axis_mode === 'sequence'">
            <div class="tb-grid-2">
              <label class="tb-field">
                <span>结束顺序号</span>
                <input v-model="endSeq" type="number" step="0.5" class="tb-input" placeholder="3" :disabled="readonly" />
              </label>
              <label class="tb-field">
                <span>结束标签</span>
                <input v-model="endLabel" class="tb-input" placeholder="第三阶段" :disabled="readonly" />
              </label>
            </div>
          </template>
          <div v-else class="tb-grid-3">
            <label class="tb-field">
              <span>结束年</span>
              <input v-model="endYear" type="number" class="tb-input" placeholder="2025" :disabled="readonly" />
            </label>
            <label class="tb-field">
              <span>月</span>
              <input v-model="endMonth" type="number" min="1" max="64" class="tb-input" placeholder="12" :disabled="readonly" />
            </label>
            <label class="tb-field">
              <span>日</span>
              <input v-model="endDay" type="number" min="1" max="1000" class="tb-input" placeholder="31" :disabled="readonly" />
            </label>
          </div>
        </section>

        <section class="tb-subsec">
          <div class="tb-subsec__head">
            <strong>正文（Markdown / 清单）</strong>
            <button type="button" class="tb-btn-sm" @click="previewMd = !previewMd">
              {{ previewMd ? '编辑' : '预览' }}
            </button>
          </div>
          <textarea
            v-if="!previewMd"
            v-model="form.body"
            rows="5"
            class="tb-textarea"
            placeholder="记录要点、摘录或 - [ ] 待办项"
            :disabled="readonly"
          />
          <div v-else class="tb-md-preview" v-html="renderedMarkdown" />
        </section>

        <div class="tb-grid-2">
          <label class="tb-field">
            <span>标签（逗号分隔）</span>
            <input v-model="tagsInput" class="tb-input" placeholder="转折, 核心, 待核" :disabled="readonly" />
          </label>
          <label class="tb-field">
            <span>卡片色（可选）</span>
            <input v-model="form.color" type="text" class="tb-input" placeholder="#2563eb" :disabled="readonly" />
          </label>
        </div>

        <label class="tb-field">
          <span>封面图 URL（可选）</span>
          <input v-model="form.cover_url" class="tb-input" placeholder="https://..." :disabled="readonly" />
        </label>

        <!-- Lightweight Sources (NO evidence grading) -->
        <section class="tb-subsec">
          <div class="tb-subsec__head">
            <strong>来源（{{ form.sources.length }}）</strong>
            <button v-if="!readonly" type="button" class="tb-btn-sm" @click="form.sources.push({ title: '', url: '', excerpt: '' })">
              + 添加来源
            </button>
          </div>
          <div v-for="(src, idx) in form.sources" :key="`src-${idx}`" class="tb-card-item">
            <div class="tb-grid-2">
              <input v-model="src.title" class="tb-input" placeholder="来源标题或书名" :disabled="readonly" />
              <input v-model="src.url" class="tb-input" placeholder="https://...（可选）" :disabled="readonly" />
            </div>
            <div class="tb-inline-row">
              <input v-model="src.excerpt" class="tb-input" placeholder="页码或摘录（可选）" :disabled="readonly" />
              <button v-if="!readonly" type="button" class="tb-btn-del" @click="form.sources.splice(idx, 1)">删</button>
            </div>
          </div>
        </section>

        <!-- Cross-module Links (only after node is saved) -->
        <section v-if="node" class="tb-subsec">
          <strong>跨模块关联（{{ nodeLinks.length }}）</strong>
          <div v-for="lk in nodeLinks" :key="lk.id" class="tb-link-row">
            <span class="tb-chip">{{ linkKindLabel(lk.target_kind) }}</span>
            <a v-if="safeHref(lk.url)" :href="safeHref(lk.url)" target="_blank" rel="noopener noreferrer" class="tb-link-title">
              {{ lk.title }}
            </a>
            <span v-else class="tb-link-title">{{ lk.title }}</span>
            <button v-if="!readonly" type="button" class="tb-btn-del" @click="emit('delete-link', lk.id)">移除</button>
          </div>

          <div v-if="!readonly" class="tb-link-adder">
            <div class="tb-grid-2">
              <select v-model="linkKind" class="tb-select">
                <option v-for="opt in LINK_KIND_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
              </select>
              <template v-if="linkKind === 'url'">
                <input v-model="extLinkTitle" class="tb-input" placeholder="链接标题" />
              </template>
              <template v-else>
                <div class="tb-inline-row">
                  <input v-model="linkQuery" class="tb-input" placeholder="搜索标题…" @keyup.enter="runLinkSearch" />
                  <button type="button" class="tb-btn-sm" @click="runLinkSearch">搜</button>
                </div>
              </template>
            </div>
            <div v-if="linkKind === 'url'" class="tb-inline-row">
              <input v-model="extLinkUrl" class="tb-input" placeholder="https://..." />
              <button type="button" class="tb-btn-sm" @click="addExternalLink">添加</button>
            </div>
            <div v-if="linkKind !== 'url' && linkResults.length" class="tb-search-results">
              <button
                v-for="item in linkResults"
                :key="`${item.target_kind}-${item.target_id}`"
                type="button"
                class="tb-search-item"
                @click="attachSearchLink(item)"
              >
                <span>{{ item.title }}</span>
                <small v-if="item.subtitle">{{ item.subtitle }}</small>
              </button>
            </div>
          </div>
        </section>

        <!-- Entity Bindings -->
        <section v-if="node && entities.length" class="tb-subsec">
          <strong>实体与角色（{{ currentNodeEntities.length }}）</strong>
          <div v-for="b in currentNodeEntities" :key="b.id" class="tb-link-row">
            <span class="tb-chip">{{ entityName(b.entity_id) }}</span>
            <span class="tb-link-title">{{ b.role || '参与' }}</span>
            <button v-if="!readonly" type="button" class="tb-btn-del" @click="emit('unbind-entity', b.id)">移除</button>
          </div>
          <div v-if="!readonly" class="tb-grid-3">
            <select v-model="newEntityId" class="tb-select">
              <option value="">选择实体</option>
              <option v-for="e in entities" :key="e.id" :value="e.id">{{ e.name }}</option>
            </select>
            <input v-model="newEntityRole" class="tb-input" placeholder="角色（可选）" />
            <button type="button" class="tb-btn-sm" :disabled="!newEntityId" @click="submitEntityBinding">绑定</button>
          </div>
        </section>

        <!-- Relations (Edges) -->
        <section v-if="node" class="tb-subsec">
          <strong>节点关系（{{ nodeEdges.length }}）</strong>
          <div v-for="edge in nodeEdges" :key="edge.id" class="tb-link-row">
            <span class="tb-chip" :style="{ borderColor: RELATION_META[edge.relation_type]?.color, color: RELATION_META[edge.relation_type]?.color }">
              {{ RELATION_META[edge.relation_type]?.label || edge.relation_type }}
            </span>
            <span class="tb-link-title">{{ describeEdge(edge) }}</span>
            <button v-if="!readonly" type="button" class="tb-btn-del" @click="emit('delete-edge', edge.id)">移除</button>
          </div>
          <div v-if="!readonly && otherNodes.length" class="tb-grid-3">
            <select v-model="newEdgeRel" class="tb-select">
              <option v-for="opt in RELATION_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
            </select>
            <select v-model="newEdgeTarget" class="tb-select">
              <option value="">选择目标节点</option>
              <option v-for="n in otherNodes" :key="n.id" :value="n.id">{{ n.title }}</option>
            </select>
            <button type="button" class="tb-btn-sm" :disabled="!newEdgeTarget" @click="submitEdge">连线</button>
          </div>
        </section>
      </div>

      <footer class="tb-drawer__foot">
        <button v-if="node && !readonly" type="button" class="tb-btn tb-btn--danger" @click="emit('delete', node.id)">
          删除节点
        </button>
        <div class="tb-foot-right">
          <button type="button" class="tb-btn" @click="emit('close')">关闭</button>
          <button v-if="!readonly" type="button" class="tb-btn tb-btn--primary" :disabled="saving || !form.title.trim()" @click="handleSave">
            {{ saving ? '保存中…' : '保存' }}
          </button>
        </div>
      </footer>
    </aside>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { timelineBoardsApi, type NodeMutationPayload } from '@/api/timelineBoards'
import type {
  TimePoint,
  TimelineBoard,
  TimelineBoardEdge,
  TimelineBoardEntity,
  TimelineBoardLane,
  TimelineBoardLink,
  TimelineBoardNode,
  TimelineBoardNodeEntity,
  TimelineLinkKind,
  TimelineLinkSearchItem,
  TimelineNodeKind,
  TimelineRelationType,
  TimelineSourceItem,
} from '@/types/timelineBoard'
import {
  LINK_KIND_OPTIONS,
  NODE_KIND_OPTIONS,
  RELATION_META,
  RELATION_OPTIONS,
  linkKindLabel,
  previewCustomDate,
  safeHref,
} from '@/utils/timelineCalendar'

const props = defineProps<{
  open: boolean
  board: TimelineBoard
  lanes: TimelineBoardLane[]
  allNodes: TimelineBoardNode[]
  edges: TimelineBoardEdge[]
  links: TimelineBoardLink[]
  entities?: TimelineBoardEntity[]
  nodeEntities?: TimelineBoardNodeEntity[]
  node: TimelineBoardNode | null
  defaultLaneId?: string
  defaultScheduled?: boolean
  readonly?: boolean
  saving?: boolean
}>()

const emit = defineEmits<{
  close: []
  save: [payload: NodeMutationPayload, nodeId: string | null]
  delete: [nodeId: string]
  'create-link': [nodeId: string, payload: { target_kind: TimelineLinkKind; target_id?: string; title: string; subtitle?: string; url?: string }]
  'delete-link': [linkId: string]
  'create-edge': [payload: { source_node_id: string; target_node_id: string; relation_type: TimelineRelationType }]
  'delete-edge': [edgeId: string]
  'bind-entity': [nodeId: string, payload: { entity_id: string; role: string }]
  'unbind-entity': [bindingId: string]
}>()

const form = reactive({
  title: '',
  node_kind: 'event' as TimelineNodeKind,
  lane_id: '',
  parent_node_id: '',
  anchor_node_id: '',
  scheduled: true,
  body: '',
  cover_url: '',
  color: '',
  start_value: { season: '', circa: false, label: '' } as TimePoint,
  sources: [] as TimelineSourceItem[],
})

const tagsInput = ref('')
const narrativeOrderInput = ref('')
const anchorOffsetInput = ref('0')
const newEntityId = ref('')
const newEntityRole = ref('')
const startYear = ref('')
const startMonth = ref('')
const startDay = ref('')
const startHour = ref('')
const startMinute = ref('')
const startSeq = ref('')
const endYear = ref('')
const endMonth = ref('')
const endDay = ref('')
const endSeq = ref('')
const endLabel = ref('')
const previewMd = ref(false)
const chineseEraPreview = ref('')

const linkKind = ref<TimelineLinkKind>('blog_post')
const linkQuery = ref('')
const linkResults = ref<TimelineLinkSearchItem[]>([])
const extLinkTitle = ref('')
const extLinkUrl = ref('')

const newEdgeRel = ref<TimelineRelationType>('causes')
const newEdgeTarget = ref('')

let eraLookupTimer: ReturnType<typeof setTimeout> | null = null

watch(
  () => [props.open, props.node?.id],
  () => {
    if (!props.open) return
    previewMd.value = false
    linkResults.value = []
    linkQuery.value = ''
    newEdgeTarget.value = ''
    const n = props.node
    if (n) {
      form.title = n.title
      form.node_kind = n.node_kind
      form.lane_id = n.lane_id ?? ''
      form.parent_node_id = n.parent_node_id ?? ''
      form.anchor_node_id = n.anchor_node_id ?? ''
      narrativeOrderInput.value = String(n.narrative_order ?? n.sort_order ?? 0)
      anchorOffsetInput.value = String(n.anchor_offset_days ?? 0)
      form.scheduled = n.scheduled
      form.body = n.body || ''
      form.cover_url = n.cover_url || ''
      form.color = n.color || ''
      form.start_value = { ...(n.start_value || {}), season: n.start_value?.season || '', circa: Boolean(n.start_value?.circa), label: n.start_value?.label || '' }
      form.sources = (n.sources || []).map((s) => ({ ...s }))
      tagsInput.value = (n.tags || []).join(', ')
      startYear.value = n.start_value?.year != null ? String(n.start_value.year) : ''
      startMonth.value = n.start_value?.month != null ? String(n.start_value.month) : ''
      startDay.value = n.start_value?.day != null ? String(n.start_value.day) : ''
      startHour.value = n.start_value?.hour != null ? String(n.start_value.hour) : ''
      startMinute.value = n.start_value?.minute != null ? String(n.start_value.minute) : ''
      startSeq.value = n.start_value?.seq != null ? String(n.start_value.seq) : ''
      endYear.value = n.end_value?.year != null ? String(n.end_value.year) : ''
      endMonth.value = n.end_value?.month != null ? String(n.end_value.month) : ''
      endDay.value = n.end_value?.day != null ? String(n.end_value.day) : ''
      endSeq.value = n.end_value?.seq != null ? String(n.end_value.seq) : ''
      endLabel.value = n.end_value?.label || ''
      chineseEraPreview.value = n.chinese_label || ''
    } else {
      form.title = ''
      form.node_kind = 'event'
      form.lane_id = props.defaultLaneId || ''
      form.parent_node_id = ''
      form.anchor_node_id = ''
      narrativeOrderInput.value = ''
      anchorOffsetInput.value = '0'
      form.scheduled = props.defaultScheduled ?? (props.board.axis_mode === 'sequence')
      form.body = ''
      form.cover_url = ''
      form.color = ''
      form.start_value = { season: '', circa: false, label: '' }
      form.sources = []
      tagsInput.value = ''
      startYear.value = ''
      startMonth.value = ''
      startDay.value = ''
      startHour.value = ''
      startMinute.value = ''
      startSeq.value = ''
      endYear.value = ''
      endMonth.value = ''
      endDay.value = ''
      endSeq.value = ''
      endLabel.value = ''
      chineseEraPreview.value = ''
    }
  },
  { immediate: true },
)

watch(startYear, (val) => {
  if (props.board.secondary_calendar !== 'chinese' || props.board.axis_mode === 'sequence') {
    chineseEraPreview.value = ''
    return
  }
  const y = Number(val)
  if (!val.trim() || !Number.isFinite(y) || Math.trunc(y) === 0) {
    chineseEraPreview.value = ''
    return
  }
  if (eraLookupTimer) clearTimeout(eraLookupTimer)
  eraLookupTimer = setTimeout(async () => {
    try {
      const targetYear = props.board.axis_mode === 'custom' && props.board.calendar_config?.epoch_gregorian_year != null
        ? props.board.calendar_config.epoch_gregorian_year + Math.trunc(y)
        : Math.trunc(y)
      if (!targetYear) return
      const res = await timelineBoardsApi.lookupChineseEra(targetYear)
      const parts: string[] = []
      if (res.matches?.length) parts.push(res.matches[0].label)
      if (res.ganzhi) parts.push(`${res.ganzhi}年`)
      chineseEraPreview.value = parts.join(' · ')
    } catch {
      chineseEraPreview.value = ''
    }
  }, 260)
})

const customDatePreview = computed(() => {
  if (props.board.axis_mode !== 'custom') return ''
  const y = toInt(startYear.value)
  if (y == null) return ''
  return previewCustomDate(props.board.calendar_config || {}, {
    year: y,
    month: toInt(startMonth.value),
    day: toInt(startDay.value),
    hour: toInt(startHour.value),
    minute: toInt(startMinute.value),
  })
})

const nodeLinks = computed(() => (props.node ? props.links.filter((l) => l.node_id === props.node!.id) : []))
const nodeEdges = computed(() => (props.node ? props.edges.filter((e) => e.source_node_id === props.node!.id || e.target_node_id === props.node!.id) : []))
const otherNodes = computed(() => (props.node ? props.allNodes.filter((n) => n.id !== props.node!.id) : []))
const nodeById = computed(() => new Map(props.allNodes.map((n) => [n.id, n])))

function describeEdge(edge: TimelineBoardEdge) {
  if (!props.node) return ''
  if (edge.source_node_id === props.node.id) {
    return `→ ${nodeById.value.get(edge.target_node_id)?.title ?? '未知节点'}`
  }
  return `← ${nodeById.value.get(edge.source_node_id)?.title ?? '未知节点'}`
}

function escapeHtml(s: string) {
  return s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

const renderedMarkdown = computed(() => {
  const lines = (form.body || '').split('\n')
  return lines.map((line) => {
    const t = escapeHtml(line)
    if (/^- \[x\]\s+/i.test(t)) return `<div class="tb-md-check">☑ ${t.replace(/^- \[x\]\s+/i, '')}</div>`
    if (/^- \[ \]\s+/.test(t)) return `<div class="tb-md-check">☐ ${t.replace(/^- \[ \]\s+/, '')}</div>`
    if (/^###\s+/.test(t)) return `<h4>${t.slice(4)}</h4>`
    if (/^##\s+/.test(t)) return `<h3>${t.slice(3)}</h3>`
    if (/^-\s+/.test(t)) return `<div>• ${t.slice(2)}</div>`
    return t ? `<p>${t}</p>` : '<br>'
  }).join('')
})

function toInt(s: string): number | null {
  if (!s.trim()) return null
  const n = Number(s)
  return Number.isFinite(n) ? Math.trunc(n) : null
}

function toNum(s: string): number | null {
  if (!s.trim()) return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

function buildStartValue(): TimePoint {
  if (props.board.axis_mode === 'sequence') {
    return { seq: toNum(startSeq.value), label: form.start_value.label?.trim() || '' }
  }
  return {
    year: toInt(startYear.value),
    month: toInt(startMonth.value),
    day: toInt(startDay.value),
    hour: toInt(startHour.value),
    minute: toInt(startMinute.value),
    season: form.start_value.season || '',
    circa: Boolean(form.start_value.circa),
  }
}

function buildEndValue(): TimePoint | null {
  if (form.node_kind !== 'span' && form.node_kind !== 'era_band') return null
  if (props.board.axis_mode === 'sequence') {
    const seq = toNum(endSeq.value)
    if (seq == null && !endLabel.value.trim()) return null
    return { seq, label: endLabel.value.trim() }
  }
  const y = toInt(endYear.value)
  if (y == null) return null
  return {
    year: y,
    month: toInt(endMonth.value),
    day: toInt(endDay.value),
  }
}

const entities = computed(() => props.entities ?? [])
const currentNodeEntities = computed(() => (props.node ? (props.nodeEntities ?? []).filter((b) => b.node_id === props.node!.id) : []))
const entityMap = computed(() => new Map(entities.value.map((e) => [e.id, e])))

function entityName(id: string) {
  return entityMap.value.get(id)?.name ?? '未知实体'
}

function submitEntityBinding() {
  if (!props.node || !newEntityId.value) return
  emit('bind-entity', props.node.id, { entity_id: newEntityId.value, role: newEntityRole.value.trim() })
  newEntityId.value = ''
  newEntityRole.value = ''
}

function handleSave() {
  const tags = tagsInput.value.split(/[,，]/).map((s) => s.trim()).filter(Boolean)
  const payload: NodeMutationPayload = {
    title: form.title.trim(),
    node_kind: form.node_kind,
    lane_id: form.lane_id || null,
    clear_lane: !form.lane_id,
    parent_node_id: form.parent_node_id || null,
    clear_parent: !form.parent_node_id,
    anchor_node_id: form.anchor_node_id || null,
    clear_anchor: !form.anchor_node_id,
    anchor_offset_days: toInt(anchorOffsetInput.value) ?? 0,
    narrative_order: toInt(narrativeOrderInput.value) ?? undefined,
    scheduled: form.scheduled,
    body: form.body,
    cover_url: form.cover_url.trim(),
    color: form.color.trim(),
    start_value: buildStartValue(),
    end_value: buildEndValue(),
    tags,
    sources: form.sources.filter((s) => s.title.trim() || s.url?.trim() || s.excerpt?.trim()),
  }
  emit('save', payload, props.node?.id ?? null)
}

async function runLinkSearch() {
  if (!linkQuery.value.trim()) return
  linkResults.value = await timelineBoardsApi.searchLinks(linkKind.value, linkQuery.value.trim())
}

function attachSearchLink(item: TimelineLinkSearchItem) {
  if (!props.node) return
  emit('create-link', props.node.id, {
    target_kind: item.target_kind,
    target_id: item.target_id,
    title: item.title,
    subtitle: item.subtitle,
    url: item.url,
  })
  linkResults.value = []
  linkQuery.value = ''
}

function addExternalLink() {
  if (!props.node || (!extLinkUrl.value.trim() && !extLinkTitle.value.trim())) return
  emit('create-link', props.node.id, {
    target_kind: 'url',
    title: extLinkTitle.value.trim() || extLinkUrl.value.trim(),
    url: extLinkUrl.value.trim(),
  })
  extLinkTitle.value = ''
  extLinkUrl.value = ''
}

function submitEdge() {
  if (!props.node || !newEdgeTarget.value) return
  emit('create-edge', {
    source_node_id: props.node.id,
    target_node_id: newEdgeTarget.value,
    relation_type: newEdgeRel.value,
  })
  newEdgeTarget.value = ''
}
</script>

<style scoped>
.tb-drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--a-z-sheet);
  display: flex;
  justify-content: flex-end;
  background: rgba(15, 23, 42, 0.35);
}

.tb-drawer {
  width: min(520px, 100%);
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--a-color-bg, #fff);
  border-left: 1px solid var(--a-color-border-soft);
}

.tb-drawer__head,
.tb-drawer__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.9rem 1.15rem;
  border-bottom: 1px solid var(--a-color-border-soft);
}

.tb-drawer__foot {
  border-bottom: 0;
  border-top: 1px solid var(--a-color-border-soft);
}

.tb-foot-right {
  display: flex;
  gap: 0.5rem;
  margin-left: auto;
}

.tb-drawer__head h3 {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}

.tb-drawer__body {
  flex: 1;
  overflow-y: auto;
  padding: 1rem 1.15rem;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.tb-subsec {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--a-color-border-soft);
}

.tb-subsec__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.tb-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.6rem;
}

.tb-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.6rem;
}

.tb-field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.78rem;
  color: var(--a-color-muted);
}

.tb-input,
.tb-select,
.tb-textarea {
  width: 100%;
  padding: 0.42rem 0.6rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
  font-size: 0.85rem;
}

.tb-inline-row {
  display: flex;
  gap: 0.4rem;
  align-items: center;
}

.tb-check {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.82rem;
}

.tb-check--bottom {
  align-self: flex-end;
  padding-bottom: 0.45rem;
}

.tb-hint {
  margin: 0;
  font-size: 0.78rem;
  color: var(--a-color-muted);
}

.tb-card-item {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding: 0.6rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
}

.tb-link-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.83rem;
}

.tb-link-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tb-chip {
  flex: 0 0 auto;
  padding: 0.1rem 0.45rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  font-size: 0.72rem;
  color: var(--a-color-muted);
}

.tb-search-results {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  max-height: 180px;
  overflow-y: auto;
}

.tb-search-item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 0.45rem 0.65rem;
  border: 0;
  border-bottom: 1px solid var(--a-color-border-soft);
  background: transparent;
  cursor: pointer;
  text-align: left;
  font-size: 0.82rem;
}

.tb-search-item:last-child {
  border-bottom: 0;
}

.tb-search-item small {
  color: var(--a-color-muted);
}

.tb-md-preview {
  padding: 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  font-size: 0.85rem;
  line-height: 1.6;
}

.tb-btn,
.tb-btn-sm,
.tb-btn-del,
.tb-icon-btn {
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
  cursor: pointer;
  font-size: 0.82rem;
  padding: 0.4rem 0.85rem;
}

.tb-btn--primary {
  background: var(--a-color-fg);
  color: var(--a-color-bg, #fff);
  border-color: var(--a-color-fg);
}

.tb-btn--danger {
  color: #dc2626;
  border-color: #fecaca;
}

.tb-btn-sm {
  padding: 0.25rem 0.55rem;
  font-size: 0.78rem;
  white-space: nowrap;
}

.tb-btn-del {
  padding: 0.25rem 0.5rem;
  color: #dc2626;
  white-space: nowrap;
}

.tb-icon-btn {
  border: 0;
  font-size: 1.25rem;
  padding: 0.1rem 0.45rem;
}
</style>
