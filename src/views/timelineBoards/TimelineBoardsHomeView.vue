<template>
  <div class="tbh-page">
    <PPageHeader title="时间线" subtitle="用泳道、表格与脉络图梳理历史、复盘、学习路线与剧情。" mb="1rem">
      <template #action>
        <div class="tbh-head-actions">
          <label v-if="authStore.isAuthenticated" class="tbh-btn tbh-btn--file">
            导入 JSON
            <input type="file" accept="application/json,.json" hidden @change="handleImportFile" />
          </label>
          <button v-if="authStore.isAuthenticated" type="button" class="tbh-btn" @click="openHistoryModal">
            从「纪年」导入
          </button>
          <PButton size="sm" @click="openCreateModal">新建时间线</PButton>
        </div>
      </template>
    </PPageHeader>

    <section class="tbh-toolbar">
      <div class="tbh-seg" role="group" aria-label="列表范围">
        <button
          type="button"
          class="tbh-seg__btn"
          :class="{ 'is-active': scope === 'mine' }"
          @click="switchScope('mine')"
        >
          我的
        </button>
        <button
          type="button"
          class="tbh-seg__btn"
          :class="{ 'is-active': scope === 'public' }"
          @click="switchScope('public')"
        >
          公开
        </button>
      </div>

      <input
        v-model="searchQuery"
        class="tbh-search"
        placeholder="搜索标题或说明…"
        @keyup.enter="loadBoards"
      />

      <select v-model="axisFilter" class="tbh-select" @change="loadBoards">
        <option value="">全部轴类型</option>
        <option v-for="opt in AXIS_MODE_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
      </select>

      <button type="button" class="tbh-btn" @click="loadBoards">查询</button>
    </section>

    <p v-if="errorMessage" class="tbh-error">{{ errorMessage }}</p>

    <div v-if="loading" class="tbh-state">加载中…</div>

    <PEmpty
      v-else-if="scope === 'mine' && !authStore.isAuthenticated"
      title="登录后管理时间线"
      description="你可以浏览公开时间线，或登录后创建并保存自己的梳理板。"
      align="center"
    />

    <PEmpty
      v-else-if="!boards.length"
      :title="scope === 'mine' ? '还没有时间线' : '暂无公开时间线'"
      :description="scope === 'mine' ? '点击右上角「新建时间线」，从模板开始梳理。' : '你可以先创建一个公开时间线。'"
      align="center"
    />

    <div v-else class="tbh-grid">
      <RouterLink
        v-for="board in boards"
        :key="board.id"
        :to="`/timeline/${board.id}`"
        class="tbh-card"
      >
        <div class="tbh-card__top">
          <span class="tbh-chip">{{ axisModeLabel(board.axis_mode) }}</span>
          <span v-if="board.secondary_calendar === 'chinese'" class="tbh-chip tbh-chip--cn">中国纪年</span>
          <span class="tbh-vis">{{ visibilityText(board.visibility) }}</span>
        </div>
        <h3 class="tbh-card__title">{{ board.title }}</h3>
        <p v-if="board.description" class="tbh-card__desc">{{ board.description }}</p>
        <div class="tbh-card__meta">
          <span>{{ board.lane_count }} 轨道</span>
          <span>·</span>
          <span>{{ board.node_count }} 节点</span>
          <template v-if="board.owner_name">
            <span>·</span>
            <span>{{ board.owner_name }}</span>
          </template>
        </div>
      </RouterLink>
    </div>

    <!-- Import from History Chronicle Collection Modal -->
    <div v-if="showHistoryModal" class="tbh-modal-backdrop" @click.self="showHistoryModal = false">
      <div class="tbh-modal" role="dialog" aria-label="从纪年导入专题">
        <header class="tbh-modal__head">
          <h3>从「纪年」导入专题</h3>
          <button type="button" class="tbh-icon-btn" aria-label="关闭" @click="showHistoryModal = false">×</button>
        </header>
        <div class="tbh-modal__body">
          <div v-if="historyLoading" class="tbh-state">加载中…</div>
          <div v-else-if="!historyCollections.length" class="tbh-state">暂无可导入的历史专题</div>
          <div v-else class="tbh-tpl-grid">
            <button
              v-for="col in historyCollections"
              :key="col.id"
              type="button"
              class="tbh-tpl-card"
              :disabled="importingHistory"
              @click="importFromHistory(col.id)"
            >
              <strong>{{ col.title }}</strong>
              <span>{{ col.subtitle || col.summary || '点击克隆为个人双历时间线' }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Create Board Modal with 6 templates -->
    <div v-if="showCreate" class="tbh-modal-backdrop" @click.self="showCreate = false">
      <div class="tbh-modal" role="dialog" aria-label="新建时间线">
        <header class="tbh-modal__head">
          <h3>新建时间线</h3>
          <button type="button" class="tbh-icon-btn" aria-label="关闭" @click="showCreate = false">×</button>
        </header>

        <div class="tbh-modal__body">
          <div class="tbh-subsec">
            <strong>选择模板</strong>
            <div class="tbh-tpl-grid">
              <button
                v-for="tpl in templates"
                :key="tpl.key"
                type="button"
                class="tbh-tpl-card"
                :class="{ 'is-selected': createForm.template_key === tpl.key }"
                @click="selectTemplate(tpl)"
              >
                <strong>{{ tpl.title }}</strong>
                <span>{{ tpl.description }}</span>
              </button>
            </div>
          </div>

          <label class="tbh-field">
            <span>标题 *</span>
            <input v-model="createForm.title" class="tbh-input" placeholder="如：华为争议脉络 / 宋词演进 / 小说第一卷" />
          </label>

          <label class="tbh-field">
            <span>简介（可选）</span>
            <input v-model="createForm.description" class="tbh-input" placeholder="一句话说明整理主题" />
          </label>

          <div class="tbh-grid-3">
            <label class="tbh-field">
              <span>时间轴</span>
              <select v-model="createForm.axis_mode" class="tbh-select-full">
                <option v-for="opt in AXIS_MODE_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
              </select>
            </label>
            <label class="tbh-field">
              <span>对照历法</span>
              <select v-model="createForm.secondary_calendar" class="tbh-select-full">
                <option value="none">不对照</option>
                <option value="chinese">中国纪年</option>
              </select>
            </label>
            <label class="tbh-field">
              <span>可见范围</span>
              <select v-model="createForm.visibility" class="tbh-select-full">
                <option v-for="opt in VISIBILITY_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
              </select>
            </label>
          </div>
        </div>

        <footer class="tbh-modal__foot">
          <button type="button" class="tbh-btn" @click="showCreate = false">取消</button>
          <button
            type="button"
            class="tbh-btn tbh-btn--primary"
            :disabled="creating || !createForm.title.trim()"
            @click="submitCreate"
          >
            {{ creating ? '创建中…' : '创建' }}
          </button>
        </footer>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PPageHeader from '@/components/ui/PPageHeader.vue'
import PButton from '@/components/ui/PButton.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import { useAuthStore } from '@/stores/auth'
import { timelineBoardsApi } from '@/api/timelineBoards'
import type {
  TimelineAxisMode,
  TimelineBoardSummary,
  TimelineBoardTemplate,
  TimelineSecondaryCalendar,
  TimelineVisibility,
} from '@/types/timelineBoard'
import { AXIS_MODE_OPTIONS, VISIBILITY_OPTIONS, axisModeLabel } from '@/utils/timelineCalendar'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const scope = ref<'mine' | 'public'>(route.query.scope === 'public' || !authStore.isAuthenticated ? 'public' : 'mine')
const searchQuery = ref('')
const axisFilter = ref('')
const loading = ref(false)
const errorMessage = ref('')
const boards = ref<TimelineBoardSummary[]>([])
const templates = ref<TimelineBoardTemplate[]>([])

const showCreate = ref(false)
const creating = ref(false)
const showHistoryModal = ref(false)
const historyLoading = ref(false)
const importingHistory = ref(false)
const historyCollections = ref<Array<{ id: string; title: string; subtitle?: string; summary?: string }>>([])
const createForm = reactive({
  template_key: 'blank',
  title: '',
  description: '',
  axis_mode: 'gregorian' as TimelineAxisMode,
  secondary_calendar: 'none' as TimelineSecondaryCalendar,
  visibility: 'private' as TimelineVisibility,
})

function visibilityText(v: TimelineVisibility) {
  return VISIBILITY_OPTIONS.find((o) => o.value === v)?.label ?? v
}

function switchScope(next: 'mine' | 'public') {
  scope.value = next
  router.replace({ path: '/timeline', query: next === 'public' ? { scope: 'public' } : {} })
  void loadBoards()
}

watch(
  () => route.query.scope,
  (val) => {
    const target = val === 'public' ? 'public' : (authStore.isAuthenticated ? 'mine' : 'public')
    if (target !== scope.value) {
      scope.value = target
      void loadBoards()
    }
  },
)

async function loadBoards() {
  if (scope.value === 'mine' && !authStore.isAuthenticated) {
    boards.value = []
    return
  }
  loading.value = true
  errorMessage.value = ''
  try {
    const res = await timelineBoardsApi.listBoards({
      scope: scope.value,
      search: searchQuery.value,
      axis_mode: axisFilter.value,
    })
    boards.value = res.data
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : '加载失败'
  } finally {
    loading.value = false
  }
}

async function loadTemplates() {
  try {
    templates.value = await timelineBoardsApi.listTemplates()
  } catch {
    templates.value = []
  }
}

function openCreateModal() {
  if (!authStore.isAuthenticated) {
    void router.push('/login?redirect=/timeline')
    return
  }
  showCreate.value = true
}

async function openHistoryModal() {
  showHistoryModal.value = true
  historyLoading.value = true
  try {
    historyCollections.value = await timelineBoardsApi.listHistoryCollections()
  } catch {
    historyCollections.value = []
  } finally {
    historyLoading.value = false
  }
}

async function importFromHistory(collectionId: string) {
  importingHistory.value = true
  errorMessage.value = ''
  try {
    const detail = await timelineBoardsApi.createFromHistory(collectionId)
    showHistoryModal.value = false
    void router.push(`/timeline/${detail.board.id}`)
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : '导入专题失败'
  } finally {
    importingHistory.value = false
  }
}

function selectTemplate(tpl: TimelineBoardTemplate) {
  createForm.template_key = tpl.key
  createForm.axis_mode = tpl.axis_mode
  createForm.secondary_calendar = tpl.secondary_calendar
  if (!createForm.title.trim()) {
    createForm.title = tpl.title
  }
}

async function submitCreate() {
  creating.value = true
  errorMessage.value = ''
  try {
    const detail = await timelineBoardsApi.createBoard({
      title: createForm.title.trim(),
      description: createForm.description.trim(),
      template_key: createForm.template_key,
      axis_mode: createForm.axis_mode,
      secondary_calendar: createForm.secondary_calendar,
      visibility: createForm.visibility,
    })
    showCreate.value = false
    void router.push(`/timeline/${detail.board.id}`)
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : '创建失败'
  } finally {
    creating.value = false
  }
}

async function handleImportFile(ev: Event) {
  const file = (ev.target as HTMLInputElement).files?.[0]
  if (!file) return
  try {
    const raw = await file.text()
    const payload = JSON.parse(raw)
    const detail = await timelineBoardsApi.importBoard(payload)
    void router.push(`/timeline/${detail.board.id}`)
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : '导入 JSON 失败'
  } finally {
    ;(ev.target as HTMLInputElement).value = ''
  }
}

onMounted(() => {
  void Promise.all([loadBoards(), loadTemplates()])
})
</script>

<style scoped>
.tbh-page {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.tbh-head-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.tbh-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
}

.tbh-seg {
  display: inline-flex;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  overflow: hidden;
}

.tbh-seg__btn {
  padding: 0.4rem 0.85rem;
  border: 0;
  background: var(--a-color-bg, #fff);
  color: var(--a-color-muted);
  font-size: 0.84rem;
  cursor: pointer;
}

.tbh-seg__btn.is-active {
  background: var(--a-color-fg);
  color: var(--a-color-bg, #fff);
}

.tbh-search {
  width: 240px;
  padding: 0.4rem 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  font-size: 0.84rem;
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
}

.tbh-select,
.tbh-select-full,
.tbh-input {
  padding: 0.4rem 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  font-size: 0.84rem;
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
}

.tbh-select-full,
.tbh-input {
  width: 100%;
}

.tbh-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 0.85rem;
}

.tbh-card {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  padding: 1rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
  text-decoration: none;
  transition: border-color 0.15s ease;
}

.tbh-card:hover {
  border-color: var(--a-color-fg);
}

.tbh-card__top {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.tbh-chip {
  padding: 0.1rem 0.45rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  font-size: 0.72rem;
  color: var(--a-color-muted);
}

.tbh-chip--cn {
  color: #7c3aed;
  border-color: #ddd6fe;
}

.tbh-vis {
  margin-left: auto;
  font-size: 0.72rem;
  color: var(--a-color-muted);
}

.tbh-card__title {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}

.tbh-card__desc {
  margin: 0;
  font-size: 0.83rem;
  color: var(--a-color-muted);
  line-height: 1.5;
}

.tbh-card__meta {
  margin-top: auto;
  display: flex;
  gap: 0.35rem;
  font-size: 0.76rem;
  color: var(--a-color-muted);
}

.tbh-state,
.tbh-error {
  font-size: 0.88rem;
  color: var(--a-color-muted);
}

.tbh-error {
  color: #dc2626;
}

.tbh-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--a-z-modal);
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(15, 23, 42, 0.42);
  padding: 1rem;
}

.tbh-modal {
  width: min(720px, 100%);
  max-height: 88vh;
  display: flex;
  flex-direction: column;
  background: var(--a-color-bg, #fff);
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  overflow: hidden;
}

.tbh-modal__head,
.tbh-modal__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.9rem 1.25rem;
  border-bottom: 1px solid var(--a-color-border-soft);
}

.tbh-modal__foot {
  border-bottom: 0;
  border-top: 1px solid var(--a-color-border-soft);
  justify-content: flex-end;
  gap: 0.5rem;
}

.tbh-modal__head h3 {
  margin: 0;
  font-size: 1rem;
}

.tbh-modal__body {
  padding: 1.1rem 1.25rem;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.tbh-subsec {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.tbh-tpl-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.55rem;
}

.tbh-tpl-card {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
  text-align: left;
  cursor: pointer;
}

.tbh-tpl-card span {
  font-size: 0.75rem;
  color: var(--a-color-muted);
  line-height: 1.4;
}

.tbh-tpl-card.is-selected {
  border-color: var(--a-color-fg);
  background: var(--a-color-surface-muted, #f8fafc);
}

.tbh-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.65rem;
}

.tbh-field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.78rem;
  color: var(--a-color-muted);
}

.tbh-btn {
  padding: 0.4rem 0.85rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
  font-size: 0.82rem;
  cursor: pointer;
}

.tbh-btn--file {
  display: inline-flex;
  align-items: center;
}

.tbh-btn--primary {
  background: var(--a-color-fg);
  color: var(--a-color-bg, #fff);
  border-color: var(--a-color-fg);
}

.tbh-icon-btn {
  border: 0;
  background: transparent;
  font-size: 1.25rem;
  cursor: pointer;
}

@media (max-width: 640px) {
  .tbh-tpl-grid,
  .tbh-grid-3 {
    grid-template-columns: 1fr;
  }
}
</style>
