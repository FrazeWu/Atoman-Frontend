<template>
  <PSheet
    :show="show"
    mode="partial"
    partial-width="var(--a-comment-sheet-width)"
    close-type="header"
    :above-player="abovePlayer"
    :title="sheetTitle"
    @close="!revertingId && emit('close')"
  >
    <div class="tl-history-sheet">
      <div v-if="loading" class="tl-history-sheet__state">正在加载修订记录…</div>
      <PEmpty
        v-else-if="!revisions.length"
        title="尚无修订记录"
        description="对该词条提交保存后，每次修订都会在这里留痕并支持回退。"
      />
      <div v-else class="tl-history-sheet__list">
        <article
          v-for="rev in revisions"
          :key="rev.id"
          class="tl-history-sheet__card"
        >
          <div class="tl-history-sheet__head">
            <div class="tl-history-sheet__ver">
              <span class="tl-history-sheet__badge">v{{ rev.version_number }}</span>
              <span class="tl-history-sheet__type">{{ editTypeLabel(rev.edit_type) }}</span>
              <span v-if="rev.has_geo_diff" class="tl-history-sheet__geo-badge">含边界变更对照</span>
            </div>
            <span class="tl-history-sheet__time">{{ formatTime(rev.created_at) }}</span>
          </div>

          <div class="tl-history-sheet__reason">
            <strong>修改原因：</strong>{{ rev.change_summary || '常规修订' }}
          </div>

          <div class="tl-history-sheet__meta">
            <span>编者：{{ rev.editor?.display_name || rev.editor?.username || '协编用户' }}</span>
            <span v-if="rev.sources?.length">
              出处：{{ rev.sources.map((s) => s.title).filter(Boolean).join('；') }}
            </span>
          </div>

          <div v-if="rev.has_geo_diff && (rev.before_geojson || rev.after_geojson)" class="tl-history-sheet__diff-bar">
            <span class="tl-history-sheet__legend tl-history-sheet__legend--before">红虚线：修订前</span>
            <span class="tl-history-sheet__legend tl-history-sheet__legend--after">绿实线：修订后</span>
            <PButton
              size="sm"
              variant="secondary"
              @click="emit('preview-geo-diff', { before: rev.before_geojson || '', after: rev.after_geojson || '' })"
            >
              在地图对比边界
            </PButton>
          </div>

          <div v-if="canRevert" class="tl-history-sheet__actions">
            <PButton
              size="sm"
              variant="secondary"
              :disabled="revertingId === rev.id"
              @click="openRevertModal(rev)"
            >
              {{ revertingId === rev.id ? '回退中…' : '回退到此版本' }}
            </PButton>
          </div>
        </article>
      </div>

      <p v-if="errorMessage" class="tl-history-sheet__error" role="alert">{{ errorMessage }}</p>
    </div>
  </PSheet>

  <PModal
    v-if="pendingRevert"
    :show="Boolean(pendingRevert)"
    size="sm"
    title="回退历史版本"
    :above-player="abovePlayer"
    :closable="!revertingId"
    :close-on-backdrop="!revertingId"
    @close="!revertingId && closeRevertModal()"
  >
    <div class="tl-revert-modal">
      <p class="tl-revert-modal__desc">
        确认将当前词条回退至版本 <strong>v{{ pendingRevert.version_number }}</strong>？回退会保留一条新的修订记录。
      </p>
      <PInput
        v-model="revertReason"
        label="修改原因 *"
        placeholder="请简要说明回退依据"
      />
      <p v-if="revertModalError" class="tl-history-sheet__error" role="alert">{{ revertModalError }}</p>
    </div>
    <template #footer>
      <PButton variant="secondary" :disabled="Boolean(revertingId)" @click="closeRevertModal">取消</PButton>
      <PButton :disabled="Boolean(revertingId)" @click="confirmRevert">
        {{ revertingId ? '回退中…' : '确认回退' }}
      </PButton>
    </template>
  </PModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import PButton from '@/components/ui/PButton.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PInput from '@/components/ui/PInput.vue'
import PModal from '@/components/ui/PModal.vue'
import PSheet from '@/components/ui/PSheet.vue'
import { timelineWikiApi } from '@/api/timeline/wiki'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import type { TimelineEntityRevision } from '@/types/timeline'

const props = withDefaults(
  defineProps<{
    show: boolean
    targetKind: 'event' | 'person' | 'place' | 'polity' | 'collection' | 'geo_feature'
    targetId: string
    targetTitle?: string
    abovePlayer?: boolean
  }>(),
  {
    targetTitle: '',
    abovePlayer: false,
  },
)

const emit = defineEmits<{
  close: []
  reverted: []
  'preview-geo-diff': [payload: { before: string; after: string }]
}>()

const authStore = useAuthStore()
const toast = useToast()
const loading = ref(false)
const revisions = ref<TimelineEntityRevision[]>([])
const revertingId = ref('')
const errorMessage = ref('')

const pendingRevert = ref<TimelineEntityRevision | null>(null)
const revertReason = ref('')
const revertModalError = ref('')

const canRevert = computed(() => authStore.isAuthenticated)
const sheetTitle = computed(() =>
  props.targetTitle ? `历史版本 · ${props.targetTitle}` : '历史版本',
)

function editTypeLabel(type: string) {
  switch (type) {
    case 'create':
      return '初建'
    case 'edit':
      return '修订'
    case 'revert':
      return '回退'
    case 'merge':
      return '合并'
    case 'import':
      return '批量导入'
    default:
      return '记录'
  }
}

function formatTime(iso: string) {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('zh-CN')
}

async function loadRevisions() {
  if (!props.show || !props.targetId) return
  loading.value = true
  errorMessage.value = ''
  try {
    revisions.value = (await timelineWikiApi.listEntityRevisions(props.targetKind, props.targetId)) || []
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : '加载版本历史失败，请稍后重试。'
    revisions.value = []
  } finally {
    loading.value = false
  }
}

function openRevertModal(rev: TimelineEntityRevision) {
  pendingRevert.value = rev
  revertReason.value = `回退至 v${rev.version_number}`
  revertModalError.value = ''
}

function closeRevertModal() {
  if (revertingId.value) return
  pendingRevert.value = null
  revertModalError.value = ''
}

async function confirmRevert() {
  if (!pendingRevert.value) return
  if (!revertReason.value.trim()) {
    revertModalError.value = '请填写修改原因。'
    return
  }
  const rev = pendingRevert.value
  revertingId.value = rev.id
  revertModalError.value = ''
  errorMessage.value = ''
  try {
    await timelineWikiApi.revertEntityRevision(
      props.targetKind,
      props.targetId,
      rev.id,
      revertReason.value.trim(),
    )
    pendingRevert.value = null
    toast.success(`已回退至版本 v${rev.version_number}。`)
    await loadRevisions()
    emit('reverted')
  } catch (err) {
    revertModalError.value = err instanceof Error ? err.message : '回退失败，请稍后重试。'
  } finally {
    revertingId.value = ''
  }
}

watch(
  () => [props.show, props.targetKind, props.targetId],
  () => {
    if (props.show) void loadRevisions()
  },
  { immediate: true },
)
</script>

<style scoped>
.tl-history-sheet {
  padding: 1rem 1.25rem 2rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.tl-history-sheet__state {
  padding: 2rem 0;
  text-align: center;
  color: var(--a-color-muted);
  font-size: 0.85rem;
}

.tl-history-sheet__list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.tl-history-sheet__card {
  padding: 0.85rem 1rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.tl-history-sheet__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.tl-history-sheet__ver {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.tl-history-sheet__badge {
  font-size: 0.72rem;
  font-weight: 600;
  padding: 2px 6px;
  border: 1px solid var(--a-color-fg);
  border-radius: var(--a-radius-control);
}

.tl-history-sheet__type,
.tl-history-sheet__geo-badge {
  font-size: 0.72rem;
  padding: 2px 6px;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  color: var(--a-color-muted);
}

.tl-history-sheet__geo-badge {
  color: #166534;
  border-color: #86efac;
  background: #f0fdf4;
}

.tl-history-sheet__time {
  font-size: 0.74rem;
  color: var(--a-color-muted);
}

.tl-history-sheet__reason {
  font-size: 0.84rem;
  color: var(--a-color-fg);
  line-height: 1.5;
}

.tl-history-sheet__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  font-size: 0.76rem;
  color: var(--a-color-muted);
}

.tl-history-sheet__diff-bar {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
  padding-top: 0.25rem;
}

.tl-history-sheet__legend {
  font-size: 0.74rem;
  font-weight: 500;
}

.tl-history-sheet__legend--before {
  color: #dc2626;
}

.tl-history-sheet__legend--after {
  color: #16a34a;
}

.tl-history-sheet__actions {
  display: flex;
  justify-content: flex-end;
  padding-top: 0.25rem;
}

.tl-history-sheet__error {
  margin: 0;
  color: var(--a-color-danger);
  font-size: 0.8rem;
}

.tl-revert-modal {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.tl-revert-modal__desc {
  margin: 0;
  font-size: 0.85rem;
  color: var(--a-color-muted);
  line-height: 1.55;
}
</style>
