<template>
  <PSheet
    :show="show"
    mode="full"
    close-type="header"
    :title="isEditing ? `编辑人物 · ${editingPerson?.name || ''}` : '新增历史人物'"
    @close="!submitting && emit('close')"
  >
    <div class="tl-person-editor">
      <div class="tl-person-editor__grid">
        <div class="tl-person-editor__col">
          <div class="tl-field">
            <label class="tl-field__label">常用历史称呼 <span class="tl-req">*</span></label>
            <PInput v-model="draft.name" placeholder="按史学习惯填写，如：晋文公、孔子、商鞅" />
          </div>

          <div class="tl-field">
            <div class="tl-field__head">
              <label class="tl-field__label">别名、名、字、谥号（支持联合检索）</label>
              <PButton size="sm" variant="secondary" @click="addAlias">添加别名</PButton>
            </div>
            <div v-if="!draft.aliases.length" class="tl-hint">
              例如为“晋文公”添加“重耳（本名）”“姬重耳”，检索任意别称皆可直达此人。
            </div>
            <div v-for="(al, idx) in draft.aliases" :key="idx" class="tl-alias-row">
              <PSelect
                :model-value="al.alias_type"
                :options="aliasTypeOptions"
                @update:model-value="(val) => (al.alias_type = String(val) as TimelinePersonAlias['alias_type'])"
              />
              <input v-model="al.alias" type="text" class="tl-inline-input" placeholder="如：重耳、仲尼" />
              <button type="button" class="tl-remove-btn" @click="draft.aliases.splice(idx, 1)">移除</button>
            </div>
          </div>

          <div class="tl-field">
            <label class="tl-field__label">所属政权（选填）</label>
            <PSelect
              :model-value="draft.polity_id"
              :options="polityOptions"
              placeholder="不指定政权"
              @update:model-value="(val) => (draft.polity_id = String(val || ''))"
            />
          </div>

          <div class="tl-field">
            <label class="tl-field__label">人物生平简介</label>
            <PTextarea v-model="draft.bio" :rows="5" placeholder="简要记述生平事迹与历史地位" />
          </div>

          <div class="tl-field">
            <label class="tl-field__label">标签（逗号分隔）</label>
            <PInput v-model="tagsText" placeholder="如：霸主, 思想家, 改革家" />
          </div>
        </div>

        <div class="tl-person-editor__col">
          <PHistoricalDateInput
            v-model="draft.birth_historical"
            label="出生时间（选填）"
            test-id="person-birth-date-input"
          />
          <PHistoricalDateInput
            v-model="draft.death_historical"
            label="卒年时间（选填）"
            test-id="person-death-date-input"
          />

          <TimelineSourcesEditor v-model="draft.sources" required />

          <div v-if="isEditing" class="tl-field">
            <label class="tl-field__label">修改原因 <span class="tl-req">*</span></label>
            <PInput v-model="draft.change_summary" placeholder="请简要说明本次修订内容与核实依据" />
          </div>

          <p v-if="submitError" class="tl-editor-error" role="alert">{{ submitError }}</p>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="tl-editor-footer">
        <PButton variant="secondary" @click="emit('close')">取消</PButton>
        <PButton :disabled="submitting" @click="handleSubmit">
          {{ submitting ? '保存中…' : isEditing ? '保存修订' : '创建人物' }}
        </PButton>
      </div>
    </template>
  </PSheet>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import PButton from '@/components/ui/PButton.vue'
import PInput from '@/components/ui/PInput.vue'
import PSelect from '@/components/ui/PSelect.vue'
import PSheet from '@/components/ui/PSheet.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import PHistoricalDateInput from '@/components/timeline/PHistoricalDateInput.vue'
import TimelineSourcesEditor from '@/components/timeline/TimelineSourcesEditor.vue'
import { timelineWikiApi, type PersonMutationPayload } from '@/api/timeline/wiki'
import type {
  TimelineHistoricalDateInput,
  TimelinePerson,
  TimelinePersonAlias,
  TimelinePolity,
  TimelineSourceItem,
} from '@/types/timeline'
import { historicalDateToLegacyISO, parseLegacyISOToHistorical } from '@/utils/historicalDate'

const props = withDefaults(
  defineProps<{
    show: boolean
    editingPerson?: TimelinePerson | null
  }>(),
  {
    editingPerson: null,
  },
)

const emit = defineEmits<{
  close: []
  saved: [person: TimelinePerson]
}>()

const isEditing = computed(() => Boolean(props.editingPerson))
const polities = ref<TimelinePolity[]>([])
const submitting = ref(false)
const submitError = ref('')
const tagsText = ref('')

const draft = ref({
  name: '',
  bio: '',
  polity_id: '',
  birth_historical: null as TimelineHistoricalDateInput | null,
  death_historical: null as TimelineHistoricalDateInput | null,
  aliases: [] as TimelinePersonAlias[],
  sources: [{ title: '', source_type: 'classical', volume: '', quote: '', url: '' }] as TimelineSourceItem[],
  change_summary: '',
})

function resetDraft() {
  submitError.value = ''
  if (props.editingPerson) {
    const p = props.editingPerson
    draft.value = {
      name: p.name,
      bio: p.bio || '',
      polity_id: p.polity_id || '',
      birth_historical: p.birth_year
        ? {
            year: p.birth_year,
            month: p.birth_month ?? null,
            day: p.birth_day ?? null,
            precision: p.birth_precision || 'year',
            circa: Boolean(p.birth_circa),
            calendar_text: p.birth_calendar_text || '',
          }
        : parseLegacyISOToHistorical(p.birth_date),
      death_historical: p.death_year
        ? {
            year: p.death_year,
            month: p.death_month ?? null,
            day: p.death_day ?? null,
            precision: p.death_precision || 'year',
            circa: Boolean(p.death_circa),
            calendar_text: p.death_calendar_text || '',
          }
        : parseLegacyISOToHistorical(p.death_date),
      aliases: (p.aliases || []).map((a) => ({ alias: a.alias, alias_type: a.alias_type || 'other' })),
      sources:
        p.sources && p.sources.length
          ? p.sources.map((s) => ({ ...s }))
          : [{ title: '', source_type: 'classical', volume: '', quote: '', url: '' }],
      change_summary: '',
    }
    tagsText.value = (p.tags || []).join(', ')
    return
  }

  draft.value = {
    name: '',
    bio: '',
    polity_id: '',
    birth_historical: null,
    death_historical: null,
    aliases: [],
    sources: [{ title: '', source_type: 'classical', volume: '', quote: '', url: '' }],
    change_summary: '',
  }
  tagsText.value = ''
}

watch(
  () => [props.show, props.editingPerson?.id],
  () => {
    if (props.show) resetDraft()
  },
  { immediate: true },
)

onMounted(async () => {
  try {
    const res = await timelineWikiApi.listPolities({ limit: 100 })
    polities.value = res.data || []
  } catch {
    // non-fatal
  }
})

const aliasTypeOptions = [
  { value: 'given', label: '本名' },
  { value: 'courtesy', label: '字' },
  { value: 'posthumous', label: '谥号' },
  { value: 'title', label: '封号/尊称' },
  { value: 'other', label: '其他别称' },
]

const polityOptions = computed(() => [
  { label: '不指定政权', value: '' },
  ...polities.value.map((pol) => ({ label: pol.name, value: pol.id })),
])

function addAlias() {
  draft.value.aliases.push({ alias: '', alias_type: 'given' })
}

async function handleSubmit() {
  submitError.value = ''
  if (!draft.value.name.trim()) {
    submitError.value = '请填写人物常用历史称呼。'
    return
  }
  const validSources = draft.value.sources.filter((s) => s.title.trim() !== '')
  if (!validSources.length) {
    submitError.value = '请至少填写一条史料出处。'
    return
  }
  if (isEditing.value && !draft.value.change_summary.trim()) {
    submitError.value = '修订已有词条时请填写修改原因。'
    return
  }

  const payload: PersonMutationPayload = {
    name: draft.value.name.trim(),
    bio: draft.value.bio.trim(),
    polity_id: draft.value.polity_id || null,
    birth_date: draft.value.birth_historical ? historicalDateToLegacyISO(draft.value.birth_historical) : '',
    death_date: draft.value.death_historical ? historicalDateToLegacyISO(draft.value.death_historical) : '',
    birth_historical: draft.value.birth_historical,
    death_historical: draft.value.death_historical,
    aliases: draft.value.aliases.filter((a) => a.alias.trim() !== ''),
    sources: validSources,
    source: validSources[0].title.trim(),
    tags: tagsText.value
      .split(/[,，]/)
      .map((t) => t.trim())
      .filter(Boolean),
    change_summary: draft.value.change_summary.trim(),
    is_public: true,
  }

  submitting.value = true
  try {
    const saved =
      isEditing.value && props.editingPerson
        ? await timelineWikiApi.updatePerson(props.editingPerson.id, payload)
        : await timelineWikiApi.createPerson(payload)
    emit('saved', saved)
    emit('close')
  } catch (err) {
    submitError.value = err instanceof Error ? err.message : '保存失败，请稍后重试。'
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.tl-person-editor {
  padding: 1.25rem 1.5rem 2rem;
  background: #ffffff;
}

.tl-person-editor__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.5rem;
}

.tl-person-editor__col {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.tl-field {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.tl-field__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.tl-field__label {
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--a-color-fg);
}

.tl-req {
  color: var(--a-color-danger);
}

.tl-hint {
  font-size: 0.74rem;
  color: var(--a-color-muted);
}

.tl-alias-row {
  display: grid;
  grid-template-columns: 7.5rem 1fr auto;
  gap: 0.45rem;
  align-items: center;
}

.tl-select,
.tl-inline-input {
  height: var(--a-control-height-sm, 2.25rem);
  padding: 0 0.7rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  font-size: 0.82rem;
}

.tl-remove-btn {
  border: none;
  background: transparent;
  color: var(--a-color-danger);
  font-size: 0.76rem;
  cursor: pointer;
}

.tl-editor-error {
  margin: 0;
  font-size: 0.8rem;
  color: var(--a-color-danger);
}

.tl-editor-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 0.85rem 1.5rem;
  border-top: 1px solid var(--a-color-border-soft);
  background: #ffffff;
}

@media (max-width: 960px) {
  .tl-person-editor__grid {
    grid-template-columns: 1fr;
  }
}
</style>
