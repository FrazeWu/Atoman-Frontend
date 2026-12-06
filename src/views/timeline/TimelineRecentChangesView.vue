<template>
  <div class="a-page-xl tl-recent-page">
    <PPageHeader title="协编记录" subtitle="公开呈现历史事件、人物行迹、古今地名与疆域边界的最近修订流，支持版本比对与一键回退。">
      <template #actions>
        <PButton v-if="isModerator" variant="secondary" size="sm" @click="showMergeSheet = true">
          无损合并重复词条
        </PButton>
      </template>
    </PPageHeader>

    <div class="tl-filter-row">
      <button
        v-for="tab in kindTabs"
        :key="tab.value"
        type="button"
        class="tl-tab-btn"
        :class="{ 'is-active': activeKind === tab.value }"
        @click="selectKind(tab.value)"
      >
        {{ tab.label }}
      </button>
    </div>

    <div v-if="loading"><PSkeleton :rows="6" /></div>
    <PEmpty v-else-if="!items.length" title="尚无修订记录" description="公共历史词库的每次修改都会记录在这里，方便大家协同核验。" />
    <div v-else class="tl-changes-list">
      <article v-for="item in items" :key="item.id" class="tl-change-row">
        <div class="tl-change-row__main">
          <div class="tl-change-row__top">
            <span class="tl-badge">{{ item.kind_label }}</span>
            <strong class="tl-change-row__title">{{ item.target_title || '词条记录' }}</strong>
            <span class="tl-badge">v{{ item.version_number }}</span>
            <span v-if="item.has_geo_diff" class="tl-badge tl-badge--geo">含疆域边界变更</span>
            <span class="tl-muted">{{ formatTime(item.created_at) }}</span>
          </div>
          <div class="tl-change-row__reason">
            修改原因：{{ item.change_summary || '常规修订' }}
          </div>
          <div class="tl-change-row__meta">
            <span>编者：{{ item.editor?.display_name || item.editor?.username || '协编用户' }}</span>
            <span v-if="item.sources?.length">
              出处：{{ item.sources.map((s) => s.title).filter(Boolean).join('；') }}
            </span>
          </div>
        </div>
        <div class="tl-change-row__actions">
          <PButton
            v-if="item.has_geo_diff"
            size="sm"
            variant="secondary"
            @click="previewDiffItem = item"
          >
            查看边界对照
          </PButton>
          <PButton
            v-if="authStore.isAuthenticated && revertibleKind(item.target_kind)"
            size="sm"
            variant="secondary"
            :disabled="revertingId === item.id"
            @click="openRevertModal(item)"
          >
            {{ revertingId === item.id ? '回退中…' : '回退到此版本' }}
          </PButton>
        </div>
      </article>
    </div>

    <!-- Geo Diff Preview Sheet -->
    <PSheet
      :show="Boolean(previewDiffItem)"
      mode="partial"
      partial-width="var(--a-comment-sheet-width)"
      close-type="header"
      :title="`边界变更对照 · ${previewDiffItem?.target_title || ''}`"
      @close="previewDiffItem = null"
    >
      <div v-if="previewDiffItem" class="tl-diff-sheet">
        <div class="tl-diff-legend">
          <span class="tl-diff-before">红虚线：修订前</span>
          <span class="tl-diff-after">绿实线：修订后</span>
        </div>
        <div class="tl-diff-map">
          <TimelineMapCanvas
            :show-territories="false"
            :show-places="false"
            :show-events="false"
            :before-geo-json="previewDiffItem.before_geojson || ''"
            :after-geo-json="previewDiffItem.after_geojson || ''"
          />
        </div>
      </div>
    </PSheet>

    <!-- Moderator Lossless Merge Sheet -->
    <PSheet
      :show="showMergeSheet"
      mode="partial"
      partial-width="var(--a-comment-sheet-width)"
      close-type="header"
      title="无损合并重复词条"
      @close="!merging && closeMergeSheet()"
    >
      <div class="tl-merge-form">
        <p class="tl-muted">合并后源词条将自动设置无损跳转至目标词条，关联别名与引用保持完整。</p>
        <PSelect
          v-model="mergeForm.target_kind"
          label="词条类型 *"
          :options="mergeKindOptions"
        />
        <PInput v-model="mergeForm.source_id" label="待合并源词条编号 *" placeholder="源词条编号" />
        <PInput v-model="mergeForm.target_id" label="保留目标词条编号 *" placeholder="目标词条编号" />
        <PInput v-model="mergeForm.reason" label="合并原因 *" placeholder="如：同一人物不同称呼重复创建" />
        <p v-if="mergeError" class="tl-error" role="alert">{{ mergeError }}</p>
        <div class="tl-merge-actions">
          <PButton variant="secondary" :disabled="merging" @click="closeMergeSheet">取消</PButton>
          <PButton :disabled="merging" @click="submitMerge">{{ merging ? '合并中…' : '确认合并' }}</PButton>
        </div>
      </div>
    </PSheet>

    <PModal
      v-if="pendingRevertItem"
      :show="Boolean(pendingRevertItem)"
      size="sm"
      title="回退修订版本"
      @close="closeRevertModal"
    >
      <div class="tl-revert-modal">
        <p class="tl-revert-modal__desc">
          确认将「{{ pendingRevertItem.target_title || '词条记录' }}」回退至版本 <strong>v{{ pendingRevertItem.version_number }}</strong>？
        </p>
        <PInput
          v-model="revertReason"
          label="修改原因 *"
          placeholder="请简要说明回退依据"
        />
        <p v-if="revertError" class="tl-error" role="alert">{{ revertError }}</p>
      </div>
      <template #footer>
        <PButton variant="secondary" :disabled="Boolean(revertingId)" @click="closeRevertModal">取消</PButton>
        <PButton :disabled="Boolean(revertingId)" @click="confirmRevert">
          {{ revertingId ? '回退中…' : '确认回退' }}
        </PButton>
      </template>
    </PModal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import PButton from '@/components/ui/PButton.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PInput from '@/components/ui/PInput.vue'
import PModal from '@/components/ui/PModal.vue'
import PPageHeader from '@/components/ui/PPageHeader.vue'
import PSelect from '@/components/ui/PSelect.vue'
import PSheet from '@/components/ui/PSheet.vue'
import PSkeleton from '@/components/ui/PSkeleton.vue'
import TimelineMapCanvas from '@/components/timeline/TimelineMapCanvas.vue'
import { timelineWikiApi } from '@/api/timeline/wiki'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { isModeratorRole } from '@/utils/roles'
import type { TimelineRecentChangeItem } from '@/types/timeline'

const authStore = useAuthStore()
const toast = useToast()
const isModerator = computed(() => isModeratorRole(authStore.user?.role))

const kindTabs = [
  { value: 'all', label: '全部更改' },
  { value: 'event', label: '历史事件' },
  { value: 'person', label: '历史人物' },
  { value: 'place', label: '古今地名' },
  { value: 'polity', label: '历史政权' },
  { value: 'geo_feature', label: '疆域边界' },
  { value: 'import', label: '批量导入' },
]

const mergeKindOptions = [
  { value: 'person', label: '历史人物' },
  { value: 'event', label: '历史事件' },
  { value: 'place', label: '古今地名' },
  { value: 'polity', label: '历史政权' },
]

const activeKind = ref('all')
const loading = ref(false)
const items = ref<TimelineRecentChangeItem[]>([])
const revertingId = ref('')
const previewDiffItem = ref<TimelineRecentChangeItem | null>(null)

const pendingRevertItem = ref<TimelineRecentChangeItem | null>(null)
const revertReason = ref('')
const revertError = ref('')

const showMergeSheet = ref(false)
const merging = ref(false)
const mergeError = ref('')
const mergeForm = ref({ target_kind: 'person', source_id: '', target_id: '', reason: '' })

function revertibleKind(kind: string) {
  return ['event', 'person', 'place', 'polity', 'geo_feature'].includes(kind)
}

function formatTime(iso: string) {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('zh-CN')
}

async function loadChanges() {
  loading.value = true
  try {
    const res = await timelineWikiApi.listRecentChanges({ kind: activeKind.value, limit: 40 })
    items.value = res.data || []
  } finally {
    loading.value = false
  }
}

function selectKind(kind: string) {
  activeKind.value = kind
  void loadChanges()
}

function openRevertModal(item: TimelineRecentChangeItem) {
  pendingRevertItem.value = item
  revertReason.value = `回退「${item.target_title || '词条记录'}」至 v${item.version_number}`
  revertError.value = ''
}

function closeRevertModal() {
  if (revertingId.value) return
  pendingRevertItem.value = null
  revertError.value = ''
}

async function confirmRevert() {
  if (!pendingRevertItem.value) return
  if (!revertReason.value.trim()) {
    revertError.value = '请填写修改原因。'
    return
  }
  const item = pendingRevertItem.value
  revertingId.value = item.id
  revertError.value = ''
  try {
    await timelineWikiApi.revertEntityRevision(
      item.target_kind,
      item.target_id,
      item.id,
      revertReason.value.trim(),
    )
    pendingRevertItem.value = null
    toast.success(`已回退至版本 v${item.version_number}。`)
    await loadChanges()
  } catch (err) {
    revertError.value = err instanceof Error ? err.message : '回退失败，请稍后重试。'
  } finally {
    revertingId.value = ''
  }
}

function closeMergeSheet() {
  if (merging.value) return
  showMergeSheet.value = false
  mergeError.value = ''
  mergeForm.value = { target_kind: 'person', source_id: '', target_id: '', reason: '' }
}

async function submitMerge() {
  if (merging.value) return
  mergeError.value = ''
  if (!mergeForm.value.source_id.trim() || !mergeForm.value.target_id.trim() || !mergeForm.value.reason.trim()) {
    mergeError.value = '请完整填写源词条编号、目标词条编号与合并原因。'
    return
  }
  merging.value = true
  try {
    await timelineWikiApi.adminMerge({
      target_kind: String(mergeForm.value.target_kind),
      source_id: mergeForm.value.source_id.trim(),
      target_id: mergeForm.value.target_id.trim(),
      reason: mergeForm.value.reason.trim(),
    })
    showMergeSheet.value = false
    mergeForm.value = { target_kind: 'person', source_id: '', target_id: '', reason: '' }
    toast.success('已完成重复词条无损合并。')
    await loadChanges()
  } catch (err) {
    mergeError.value = err instanceof Error ? err.message : '合并失败，请检查编号。'
  } finally {
    merging.value = false
  }
}

onMounted(() => {
  void loadChanges()
})
</script>

<style scoped>
.tl-recent-page { padding-bottom: 4rem; }
.tl-filter-row { display: flex; gap: 0.4rem; flex-wrap: wrap; margin-bottom: 1.25rem; }
.tl-tab-btn { padding: 0.4rem 0.8rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); background: var(--a-color-bg); color: var(--a-color-muted); font-size: 0.8rem; font-weight: 500; cursor: pointer; }
.tl-tab-btn.is-active { background: var(--a-color-fg); color: var(--a-color-bg); border-color: var(--a-color-fg); }
.tl-changes-list { display: flex; flex-direction: column; gap: 0.65rem; }
.tl-change-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; padding: 0.9rem 1.1rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-card); background: var(--a-color-bg); }
.tl-change-row__main { display: flex; flex-direction: column; gap: 0.35rem; flex: 1; }
.tl-change-row__top { display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap; }
.tl-change-row__title { font-size: 0.95rem; font-weight: 500; }
.tl-change-row__reason { font-size: 0.84rem; color: var(--a-color-fg); }
.tl-change-row__meta { display: flex; gap: 0.75rem; flex-wrap: wrap; font-size: 0.76rem; color: var(--a-color-muted); }
.tl-change-row__actions { display: flex; gap: 0.45rem; flex-shrink: 0; }
.tl-badge { font-size: 0.72rem; padding: 1px 6px; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); color: var(--a-color-muted); }
.tl-badge--geo { border-color: #86efac; color: #166534; background: #f0fdf4; }
.tl-muted { font-size: 0.76rem; color: var(--a-color-muted); }
.tl-diff-sheet { padding: 1rem 1.25rem; display: flex; flex-direction: column; gap: 0.75rem; }
.tl-diff-legend { display: flex; gap: 1rem; font-size: 0.8rem; font-weight: 500; }
.tl-diff-before { color: #dc2626; }
.tl-diff-after { color: #16a34a; }
.tl-diff-map { height: 28rem; }
.tl-merge-form { padding: 1.25rem; display: flex; flex-direction: column; gap: 0.85rem; }
.tl-merge-actions { display: flex; justify-content: flex-end; gap: 0.6rem; }
.tl-error { margin: 0; color: var(--a-color-danger); font-size: 0.8rem; }
.tl-revert-modal { display: flex; flex-direction: column; gap: 0.75rem; }
.tl-revert-modal__desc { margin: 0; font-size: 0.85rem; color: var(--a-color-muted); line-height: 1.55; }
@media (max-width: 768px) {
  .tl-change-row { flex-direction: column; }
}
</style>
