<template>
  <PSheet
    :show="show"
    mode="partial"
    partial-width="var(--a-comment-sheet-width)"
    close-type="header"
    title="批量导入与数据导出"
    @close="emit('close')"
  >
    <div class="tl-ie-sheet" data-testid="timeline-import-export-sheet">
      <section class="tl-card">
        <div class="tl-card__head">
          <h2 class="tl-card__title">公开数据导出</h2>
          <PButton variant="secondary" size="sm" @click="downloadTemplate">下载导入模板</PButton>
        </div>
        <p class="tl-card__desc">按年份或全库导出公共事件、人物行迹与古今地名空间坐标，便于离线梳理与归档。</p>
        <div class="tl-field">
          <label class="tl-label">限定年份（选填，留空导出全库）</label>
          <PInput v-model="exportYear" type="number" placeholder="如 -632" />
        </div>
        <div class="tl-actions">
          <a :href="exportHref('json')" target="_blank" rel="noopener noreferrer" class="tl-export-btn">导出 JSON</a>
          <a :href="exportHref('csv')" target="_blank" rel="noopener noreferrer" class="tl-export-btn">导出表格（CSV）</a>
          <a :href="exportHref('geojson')" target="_blank" rel="noopener noreferrer" class="tl-export-btn">导出地理坐标包</a>
        </div>
      </section>

      <section class="tl-card">
        <h2 class="tl-card__title">批量导入公共史料（单批上限 200 条）</h2>
        <p class="tl-card__desc">
          先点击「预校验」检查公元前/后纪年合法性（不含公元 0 年）、出处完整性与重名冲突，确认无误再入库。
        </p>

        <div class="tl-field">
          <label class="tl-label">批次标题</label>
          <PInput v-model="batchTitle" placeholder="如：春秋晚期吴越史料整理包" />
        </div>

        <div class="tl-field">
          <label class="tl-label">导入格式</label>
          <div class="tl-seg">
            <button type="button" class="tl-seg__btn" :class="{ 'is-active': format === 'json' }" @click="format = 'json'">
              结构化数据包
            </button>
            <button type="button" class="tl-seg__btn" :class="{ 'is-active': format === 'csv' }" @click="format = 'csv'">
              表格文本（CSV）
            </button>
          </div>
        </div>

        <div class="tl-field">
          <label class="tl-label">资料内容</label>
          <PTextarea
            v-model="rawInput"
            :rows="8"
            :placeholder="format === 'json' ? jsonPlaceholder : csvPlaceholder"
          />
        </div>

        <div class="tl-actions">
          <PButton variant="secondary" :disabled="validating || !authStore.isAuthenticated" @click="runValidate">
            {{ validating ? '校验中…' : '预校验' }}
          </PButton>
          <PButton
            :disabled="committing || !validation?.valid || !authStore.isAuthenticated"
            @click="runCommit"
          >
            {{ committing ? '导入中…' : '确认导入史料库' }}
          </PButton>
        </div>

        <p v-if="!authStore.isAuthenticated" class="tl-hint">请先登录后执行批量导入。</p>
        <p v-if="statusMessage" class="tl-status">{{ statusMessage }}</p>
        <p v-if="errorMessage" class="tl-error" role="alert">{{ errorMessage }}</p>

        <div v-if="validation" class="tl-preview-box">
          <div class="tl-preview-box__head">
            <strong>预校验结果：{{ validation.valid ? '通过，可以导入' : '存在需修正项' }}</strong>
            <span>
              地名 {{ validation.counts.places }} · 政权 {{ validation.counts.polities }} · 人物 {{ validation.counts.persons }} · 事件 {{ validation.counts.events }}
            </span>
          </div>
          <ul v-if="validation.errors.length" class="tl-error-list">
            <li v-for="(err, idx) in validation.errors" :key="idx">{{ err }}</li>
          </ul>
          <ul v-if="validation.warnings.length" class="tl-warn-list">
            <li v-for="(w, idx) in validation.warnings" :key="idx">{{ w.message }}</li>
          </ul>
        </div>
      </section>

      <section class="tl-card">
        <h2 class="tl-card__title">近期导入批次与整批撤销</h2>
        <PEmpty
          v-if="!batches.length"
          compact
          title="尚无导入批次"
          description="提交批量导入后，可在此查看批次状态并支持一键整批撤销。"
        />
        <div v-else class="tl-batch-list">
          <article v-for="b in batches" :key="b.id" class="tl-batch-item">
            <div class="tl-batch-item__top">
              <strong>{{ b.title }}</strong>
              <span class="tl-badge">{{ b.status === 'rolled_back' ? '已撤销' : '已提交' }}</span>
            </div>
            <div class="tl-muted">{{ new Date(b.created_at).toLocaleString('zh-CN') }}</div>
            <div v-if="b.status === 'committed' && authStore.isAuthenticated" class="tl-batch-item__act">
              <PButton size="sm" variant="secondary" :disabled="rollingBackId === b.id" @click="requestRollbackBatch(b)">
                {{ rollingBackId === b.id ? '撤销中…' : '整批撤销' }}
              </PButton>
            </div>
          </article>
        </div>
      </section>
    </div>

    <PConfirm
      :show="Boolean(pendingRollbackBatch)"
      title="整批撤销导入记录"
      :message="pendingRollbackBatch ? `确认撤销批次「${pendingRollbackBatch.title}」导入的所有词条吗？` : ''"
      confirm-text="确认撤销"
      danger
      :loading="Boolean(rollingBackId)"
      loading-text="撤销中…"
      :error="rollbackError"
      @confirm="confirmRollbackBatch"
      @cancel="cancelRollbackBatch"
    />
  </PSheet>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import PButton from '@/components/ui/PButton.vue'
import PConfirm from '@/components/ui/PConfirm.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PInput from '@/components/ui/PInput.vue'
import PSheet from '@/components/ui/PSheet.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import { timelineWikiApi } from '@/api/timeline/wiki'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import type { TimelineImportBatch, TimelineImportValidation } from '@/types/timeline'

const props = defineProps<{ show: boolean }>()
const emit = defineEmits<{ close: []; imported: [] }>()

const authStore = useAuthStore()
const toast = useToast()
const batchTitle = ref('')
const format = ref<'json' | 'csv'>('json')
const rawInput = ref('')
const exportYear = ref('')

const validating = ref(false)
const committing = ref(false)
const validation = ref<TimelineImportValidation | null>(null)
const statusMessage = ref('')
const errorMessage = ref('')
const batches = ref<TimelineImportBatch[]>([])
const rollingBackId = ref('')
const pendingRollbackBatch = ref<TimelineImportBatch | null>(null)
const rollbackError = ref('')

const jsonPlaceholder = `{
  "events": [
    {
      "key": "ev1",
      "title": "葵丘之盟",
      "start_year": -651,
      "category": "diplomacy",
      "location": "葵丘 · 今河南兰考东",
      "sources": [{ "title": "《春秋左氏传·僖公九年》", "source_type": "classical" }]
    }
  ]
}`

const csvPlaceholder = `title,start_year,category,location,source,description
葵丘之盟,-651,diplomacy,葵丘 · 今河南兰考东,《春秋左氏传·僖公九年》,齐桓公大会诸侯于葵丘`

function buildPayload(): Record<string, unknown> {
  if (format.value === 'csv') {
    return {
      title: batchTitle.value.trim() || '表格批量导入',
      format: 'csv',
      csv_text: rawInput.value,
    }
  }
  const parsed = JSON.parse(rawInput.value || '{}')
  return {
    ...parsed,
    title: batchTitle.value.trim() || parsed.title || '资料包批量导入',
    format: 'json',
  }
}

async function loadBatches() {
  if (!authStore.isAuthenticated) return
  try {
    batches.value = (await timelineWikiApi.listImportBatches()) || []
  } catch {
    batches.value = []
  }
}

watch(
  () => props.show,
  (open) => {
    if (open) void loadBatches()
  },
  { immediate: true },
)

async function runValidate() {
  errorMessage.value = ''
  statusMessage.value = ''
  validation.value = null
  validating.value = true
  try {
    validation.value = await timelineWikiApi.validateImport(buildPayload())
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : '内容解析失败，请检查格式。'
  } finally {
    validating.value = false
  }
}

async function runCommit() {
  errorMessage.value = ''
  statusMessage.value = ''
  committing.value = true
  try {
    const res = await timelineWikiApi.commitImport(buildPayload())
    statusMessage.value = `导入完成（批次号 ${res.batch_id.slice(0, 8)}），已写入史料库。`
    validation.value = null
    await loadBatches()
    emit('imported')
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : '导入失败，请先执行预校验。'
  } finally {
    committing.value = false
  }
}

function requestRollbackBatch(batch: TimelineImportBatch) {
  pendingRollbackBatch.value = batch
  rollbackError.value = ''
}

function cancelRollbackBatch() {
  if (rollingBackId.value) return
  pendingRollbackBatch.value = null
  rollbackError.value = ''
}

async function confirmRollbackBatch() {
  if (!pendingRollbackBatch.value) return
  const id = pendingRollbackBatch.value.id
  rollingBackId.value = id
  rollbackError.value = ''
  try {
    await timelineWikiApi.rollbackImportBatch(id)
    pendingRollbackBatch.value = null
    toast.success('已撤销该导入批次。')
    await loadBatches()
    emit('imported')
  } catch (err) {
    rollbackError.value = err instanceof Error ? err.message : '撤销失败，请稍后重试。'
  } finally {
    rollingBackId.value = ''
  }
}

function downloadTemplate() {
  const content = format.value === 'json' ? jsonPlaceholder : csvPlaceholder
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = format.value === 'json' ? 'timeline-import-template.json' : 'timeline-import-template.csv'
  a.click()
  URL.revokeObjectURL(url)
}

function exportHref(fmt: 'json' | 'csv' | 'geojson') {
  const y = exportYear.value ? Number(exportYear.value) : null
  return timelineWikiApi.exportUrl(fmt, Number.isFinite(y) && y !== 0 ? y : null)
}
</script>

<style scoped>
.tl-ie-sheet {
  padding: 1rem 1.25rem 2rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.tl-card {
  padding: 1rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}

.tl-card__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
}

.tl-card__title { margin: 0; font-size: 0.96rem; font-weight: 600; }
.tl-card__desc { margin: 0; font-size: 0.8rem; color: var(--a-color-muted); line-height: 1.5; }
.tl-field { display: flex; flex-direction: column; gap: 0.35rem; }
.tl-label { font-size: 0.78rem; font-weight: 500; }
.tl-seg { display: inline-flex; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); overflow: hidden; width: fit-content; }
.tl-seg__btn { border: none; background: var(--a-color-bg); color: var(--a-color-muted); padding: 0.4rem 0.75rem; font-size: 0.78rem; font-weight: 500; cursor: pointer; }
.tl-seg__btn.is-active { background: var(--a-color-fg); color: var(--a-color-bg); }
.tl-actions { display: flex; gap: 0.5rem; flex-wrap: wrap; }
.tl-export-btn { display: inline-flex; align-items: center; padding: 0.42rem 0.8rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); color: var(--a-color-fg); text-decoration: none; font-size: 0.8rem; font-weight: 500; }
.tl-export-btn:hover { border-color: var(--a-color-fg); }
.tl-preview-box { padding: 0.85rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); background: var(--a-color-surface); display: flex; flex-direction: column; gap: 0.45rem; font-size: 0.8rem; }
.tl-preview-box__head { display: flex; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap; }
.tl-error-list { margin: 0; padding-left: 1.1rem; color: var(--a-color-danger); }
.tl-warn-list { margin: 0; padding-left: 1.1rem; color: #854d0e; }
.tl-batch-list { display: flex; flex-direction: column; gap: 0.5rem; }
.tl-batch-item { padding: 0.7rem 0.85rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); display: flex; flex-direction: column; gap: 0.3rem; }
.tl-batch-item__top { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; font-size: 0.84rem; }
.tl-badge { font-size: 0.72rem; padding: 1px 6px; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); }
.tl-batch-item__act { display: flex; justify-content: flex-end; }
.tl-hint, .tl-muted { margin: 0; font-size: 0.76rem; color: var(--a-color-muted); }
.tl-status { margin: 0; font-size: 0.8rem; color: #166534; }
.tl-error { margin: 0; font-size: 0.8rem; color: var(--a-color-danger); }
</style>
