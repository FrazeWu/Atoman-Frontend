<template>
  <PModal size="lg" :title="event.title" @close="emit('close')">
    <div class="a-modal-body" data-testid="event-detail">
      <div class="tl-detail-meta">
        <span>{{ displayDate }}</span>
        <span v-if="event.end_date || event.end_year"> — {{ displayEndDate }}</span>
        <span v-if="categoryMeta" class="tl-badge" :style="{ borderColor: categoryMeta.color, color: categoryMeta.color }">
          {{ event.category_label || categoryMeta.label }}
        </span>
        <span v-if="event.protection_level === 'protected'" class="tl-badge tl-badge--lock">
          已保护
        </span>
      </div>

      <div v-if="event.location" class="tl-detail-field">
        <span class="tl-field-label">发生地点</span>
        <span>{{ event.location }}</span>
        <RouterLink
          v-if="typeof event.latitude === 'number' && typeof event.longitude === 'number'"
          :to="`/timeline/map?lat=${event.latitude}&lng=${event.longitude}&year=${event.start_year || ''}`"
          class="tl-link"
          @click="emit('close')"
        >
          在地球定位查看 →
        </RouterLink>
      </div>

      <div v-if="sourcesList.length" class="tl-detail-section">
        <div class="tl-detail-section__title">史料出处</div>
        <ul class="tl-sources-list">
          <li v-for="(src, idx) in sourcesList" :key="idx">
            <span>{{ src.title }}</span>
            <span v-if="src.volume" class="tl-muted">（{{ src.volume }}）</span>
            <a v-if="src.url" :href="src.url" target="_blank" rel="noopener noreferrer" class="tl-link">原文链接</a>
          </li>
        </ul>
      </div>

      <div v-if="event.alternative_dates?.length" class="tl-detail-section">
        <div class="tl-detail-section__title">其他纪年说法</div>
        <div class="tl-alt-list">
          <div v-for="(alt, idx) in event.alternative_dates" :key="idx" class="tl-alt-item">
            <span class="tl-alt-label">{{ alt.label }}：</span>
            <span>{{ formatHistoricalYear(alt.start_year, Boolean(alt.start_circa)) }}</span>
            <span v-if="alt.calendar_text" class="tl-muted">（{{ alt.calendar_text }}）</span>
          </div>
        </div>
      </div>

      <p v-if="event.description" class="tl-detail-desc">{{ event.description }}</p>
      <div v-if="renderedContent" class="tl-detail-content" v-html="renderedContent" />

      <div v-if="event.participants?.length" class="tl-detail-section">
        <div class="tl-detail-section__title">关联人物与政权</div>
        <div class="tl-chips">
          <RouterLink
            v-for="pt in event.participants"
            :key="`${pt.participant_kind}-${pt.participant_id}`"
            :to="pt.participant_kind === 'person' ? `/timeline/person/${pt.participant_id}` : `/timeline/gazetteer?polity=${pt.participant_id}`"
            class="tl-chip"
          >
            {{ pt.name || '相关条目' }}<span v-if="pt.role" class="tl-muted"> · {{ pt.role }}</span>
          </RouterLink>
        </div>
      </div>

      <div v-if="event.incoming_links?.length || event.outgoing_links?.length" class="tl-detail-section">
        <div class="tl-detail-section__title">前因与后续事件</div>
        <div class="tl-chips">
          <button
            v-for="rel in event.incoming_links"
            :key="rel.id"
            type="button"
            class="tl-chip"
            @click="emit('jump-event', rel.other_event_id || rel.source_event_id)"
          >
            前因：{{ rel.other_title }}
          </button>
          <button
            v-for="rel in event.outgoing_links"
            :key="rel.id"
            type="button"
            class="tl-chip"
            @click="emit('jump-event', rel.other_event_id || rel.target_event_id)"
          >
            后续：{{ rel.other_title }}
          </button>
        </div>
      </div>

      <div v-if="event.tags?.length" class="tl-tags">
        <span v-for="tag in event.tags" :key="tag" class="a-badge">{{ tag }}</span>
      </div>

      <div class="tl-detail-section tl-backlinks">
        <div class="tl-backlinks__head">
          <span class="tl-detail-section__title">站内引用</span>
          <PButton size="sm" variant="secondary" @click="copyCitation">
            {{ copiedCitation ? '已复制引用标记' : '复制引用标记' }}
          </PButton>
        </div>
        <div v-if="backlinks.length" class="tl-chips">
          <RouterLink v-for="bl in backlinks" :key="bl.source_id" :to="bl.path" class="tl-chip">
            {{ bl.title }}
          </RouterLink>
        </div>
        <span v-else class="tl-muted tl-small">可复制引用标记在文章、讨论或书评中直接关联此事件。</span>
      </div>

      <TimelineRevisionProposal
        :target-id="event.id"
        target-kind="event"
        :target-owner-id="event.user_id"
        :current-coordinates="{ latitude: event.latitude, longitude: event.longitude }"
        @decided="emit('decided')"
      />
    </div>

    <template #footer>
      <div class="a-modal-footer">
        <div class="tl-footer-left">
          <PButton
            v-if="authStore?.isAuthenticated"
            size="sm"
            variant="secondary"
            @click="openDuplicateModal"
          >
            反馈重复词条
          </PButton>
          <PButton
            v-if="isModerator"
            size="sm"
            variant="secondary"
            @click="toggleProtection"
          >
            {{ event.protection_level === 'protected' ? '解除保护' : '开启保护' }}
          </PButton>
        </div>
        <div v-if="canEdit || authStore?.isAuthenticated" class="tl-footer-right">
          <PButton data-test="timeline-detail-edit" variant="secondary" @click="emit('edit')">编辑</PButton>
          <PButton data-test="timeline-detail-history" variant="secondary" @click="emit('history')">历史版本</PButton>
          <PButton v-if="canEdit || isModerator" data-test="timeline-detail-delete" variant="danger" @click="emit('delete')">删除</PButton>
        </div>
      </div>
    </template>
  </PModal>

  <PModal
    v-if="dupModalOpen"
    :show="dupModalOpen"
    size="md"
    title="反馈重复词条"
    @close="dupModalOpen = false"
  >
    <div class="tl-dup-modal">
      <p class="tl-muted tl-small">搜索并选择要合并到的目标事件词条，管理员核实后将保留两边的别名与关联记录。</p>
      <div class="tl-dup-search-row">
        <PInput
          v-model="dupSearch"
          placeholder="输入事件标题搜索目标词条…"
          @keydown.enter.prevent="searchDuplicateCandidates"
        />
        <PButton size="sm" variant="secondary" :disabled="dupSearching" @click="searchDuplicateCandidates">
          搜索
        </PButton>
      </div>

      <div v-if="dupCandidates.length" class="tl-dup-candidates">
        <button
          v-for="cand in dupCandidates"
          :key="cand.id"
          type="button"
          class="tl-dup-candidate"
          :class="{ 'is-selected': dupTargetId === cand.id }"
          @click="selectDuplicateCandidate(cand)"
        >
          <span class="tl-dup-candidate__title">{{ cand.title }}</span>
          <span class="tl-muted tl-small">{{ extractEventDisplayDate(cand) }}</span>
        </button>
      </div>

      <PInput
        v-model="dupTargetId"
        label="目标事件编号 *"
        placeholder="点选上方搜索结果，或直接粘贴目标事件编号"
      />
      <PInput
        v-model="dupReason"
        label="重复原因 *"
        placeholder="如：与现有事件词条记录同一史实"
      />
      <p v-if="dupError" class="tl-dup-error" role="alert">{{ dupError }}</p>
    </div>

    <template #footer>
      <PButton variant="secondary" :disabled="dupSubmitting" @click="dupModalOpen = false">取消</PButton>
      <PButton :disabled="dupSubmitting" @click="submitDuplicateReport">
        {{ dupSubmitting ? '提交中…' : '提交反馈' }}
      </PButton>
    </template>
  </PModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getActivePinia } from 'pinia'
import DOMPurify from 'dompurify'
import { marked } from 'marked'
import type { TimelineBacklinkItem, TimelineEvent, TimelineSourceItem } from '@/types'
import PButton from '@/components/ui/PButton.vue'
import PInput from '@/components/ui/PInput.vue'
import PModal from '@/components/ui/PModal.vue'
import TimelineRevisionProposal from '@/components/timeline/TimelineRevisionProposal.vue'
import { timelineWikiApi } from '@/api/timeline/wiki'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { isModeratorRole } from '@/utils/roles'
import { extractEventDisplayDate, formatHistoricalYear, resolveCategoryMeta } from '@/utils/historicalDate'

const props = defineProps<{
  event: TimelineEvent
  canEdit: boolean
  formatDatetime: (value: string) => string
}>()

const emit = defineEmits<{
  close: []
  edit: []
  history: []
  delete: []
  decided: []
  'jump-event': [eventId: string]
}>()

const authStore = getActivePinia() ? useAuthStore() : null
const toast = useToast()
const isModerator = computed(() => isModeratorRole(authStore?.user?.role))
const backlinks = ref<TimelineBacklinkItem[]>([])
const copiedCitation = ref(false)

const dupModalOpen = ref(false)
const dupSearch = ref('')
const dupSearching = ref(false)
const dupCandidates = ref<TimelineEvent[]>([])
const dupTargetId = ref('')
const dupReason = ref('与现有事件词条重复')
const dupError = ref('')
const dupSubmitting = ref(false)

const displayDate = computed(() =>
  props.event.date_display ||
  (props.event.start_year ? extractEventDisplayDate(props.event) : props.formatDatetime(props.event.event_date)),
)

const displayEndDate = computed(() => {
  if (props.event.end_year) return formatHistoricalYear(props.event.end_year, Boolean(props.event.end_circa))
  return props.event.end_date ? props.formatDatetime(props.event.end_date) : ''
})

const categoryMeta = computed(() => (props.event.category ? resolveCategoryMeta(props.event.category) : null))

const sourcesList = computed<TimelineSourceItem[]>(() => {
  if (props.event.sources && props.event.sources.length) return props.event.sources
  if (props.event.source) return [{ title: props.event.source, source_type: 'classical' }]
  return []
})

const renderedContent = computed(() => {
  if (!props.event.content?.trim()) return ''
  const rawHtml = marked.parse(props.event.content, { async: false }) as string
  return DOMPurify.sanitize(rawHtml)
})

watch(
  () => props.event.id,
  async (id) => {
    backlinks.value = []
    if (!id) return
    try {
      backlinks.value = (await timelineWikiApi.getBacklinks('event', id)) || []
    } catch {
      backlinks.value = []
    }
  },
  { immediate: true },
)

async function copyCitation() {
  const token = `[event:${props.event.id}]`
  try {
    await navigator.clipboard.writeText(token)
    copiedCitation.value = true
    window.setTimeout(() => {
      copiedCitation.value = false
    }, 1800)
  } catch {
    const el = document.createElement('textarea')
    el.value = token
    el.style.position = 'fixed'
    el.style.opacity = '0'
    document.body.appendChild(el)
    el.select()
    document.execCommand('copy')
    document.body.removeChild(el)
    copiedCitation.value = true
    toast.info(`已复制引用标记：${token}`)
  }
}

function openDuplicateModal() {
  dupModalOpen.value = true
  dupSearch.value = props.event.title
  dupTargetId.value = ''
  dupReason.value = '与现有事件词条重复'
  dupError.value = ''
  void searchDuplicateCandidates()
}

async function searchDuplicateCandidates() {
  if (!dupSearch.value.trim()) {
    dupCandidates.value = []
    return
  }
  dupSearching.value = true
  try {
    const res = await timelineWikiApi.listEvents({ search: dupSearch.value.trim(), limit: 8 })
    dupCandidates.value = (res.data || []).filter((item) => item.id !== props.event.id)
  } catch {
    dupCandidates.value = []
  } finally {
    dupSearching.value = false
  }
}

function selectDuplicateCandidate(cand: TimelineEvent) {
  dupTargetId.value = cand.id
}

async function submitDuplicateReport() {
  dupError.value = ''
  if (!dupTargetId.value.trim()) {
    dupError.value = '请选择或输入需要合并到的目标事件编号。'
    return
  }
  if (!dupReason.value.trim()) {
    dupError.value = '请填写重复原因。'
    return
  }
  dupSubmitting.value = true
  try {
    await timelineWikiApi.reportDuplicate({
      target_kind: 'event',
      source_entity_id: props.event.id,
      target_entity_id: dupTargetId.value.trim(),
      reason: dupReason.value.trim(),
    })
    dupModalOpen.value = false
    toast.success('已提交重复词条反馈。')
  } catch (err) {
    dupError.value = err instanceof Error ? err.message : '提交失败，请检查目标编号后重试。'
  } finally {
    dupSubmitting.value = false
  }
}

async function toggleProtection() {
  const next = props.event.protection_level === 'protected' ? 'open' : 'protected'
  try {
    await timelineWikiApi.adminSetProtection('event', props.event.id, next)
    toast.success(next === 'protected' ? '已开启词条保护。' : '已解除词条保护。')
    emit('decided')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '更新保护状态失败。')
  }
}
</script>

<style scoped>
.a-modal-body { padding: 1.5rem; }
.a-modal-footer { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; padding: 1rem 1.5rem; border-top: 1px solid var(--a-color-border-soft); flex-wrap: wrap; }
.tl-footer-left, .tl-footer-right { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; }
.tl-detail-meta { font-size: 0.8rem; font-weight: 500; color: var(--a-color-muted); margin-bottom: 0.75rem; display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
.tl-badge { font-size: 0.7rem; font-weight: 500; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); padding: 2px 6px; color: var(--a-color-fg); }
.tl-badge--lock { border-color: #b4842a; color: #854d0e; background: #fdf8ec; }
.tl-detail-field { display: flex; align-items: baseline; gap: 0.5rem; font-size: 0.85rem; margin-bottom: 0.5rem; }
.tl-field-label { font-size: 0.72rem; font-weight: 500; color: var(--a-color-muted); flex-shrink: 0; }
.tl-detail-section { margin: 0.75rem 0; padding-top: 0.65rem; border-top: 1px solid var(--a-color-border-soft); }
.tl-detail-section__title { font-size: 0.76rem; font-weight: 600; color: var(--a-color-fg); margin-bottom: 0.4rem; }
.tl-sources-list { margin: 0; padding-left: 1.1rem; font-size: 0.82rem; line-height: 1.6; }
.tl-alt-list { display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.82rem; }
.tl-alt-label { font-weight: 500; }
.tl-detail-desc { font-size: 0.9rem; color: var(--a-color-muted); margin-bottom: 0.85rem; line-height: 1.6; }
.tl-detail-content { font-size: 0.875rem; line-height: 1.75; margin-bottom: 1rem; overflow-wrap: anywhere; }
.tl-tags { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem; }
.tl-chips { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.tl-chip { display: inline-flex; align-items: center; gap: 0.25rem; padding: 0.25rem 0.6rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); background: var(--a-color-bg); color: var(--a-color-fg); text-decoration: none; font-size: 0.78rem; cursor: pointer; }
.tl-chip:hover { border-color: var(--a-color-fg); }
.tl-backlinks__head { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; margin-bottom: 0.4rem; }
.tl-link { margin-left: 0.4rem; color: var(--a-color-fg); text-decoration: underline; }
.tl-muted { color: var(--a-color-muted); }
.tl-small { font-size: 0.76rem; }
.tl-dup-modal { display: flex; flex-direction: column; gap: 0.75rem; }
.tl-dup-search-row { display: flex; gap: 0.5rem; align-items: center; }
.tl-dup-candidates { display: flex; flex-direction: column; gap: 0.35rem; max-height: 11rem; overflow-y: auto; }
.tl-dup-candidate { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; padding: 0.5rem 0.65rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); background: var(--a-color-bg); color: var(--a-color-fg); text-align: left; cursor: pointer; }
.tl-dup-candidate.is-selected { border-color: var(--a-color-fg); }
.tl-dup-candidate__title { font-size: 0.82rem; font-weight: 500; }
.tl-dup-error { margin: 0; font-size: 0.8rem; color: var(--a-color-danger); }
</style>
