<template>
  <div class="tl-hist-date">
    <div class="tl-hist-date__head">
      <label v-if="label" class="tl-hist-date__label">
        {{ label }}<span v-if="required" class="tl-hist-date__req">*</span>
      </label>
      <div class="tl-hist-date__head-actions">
        <button
          type="button"
          class="tl-hist-date__link-btn"
          @click="showEraConverter = !showEraConverter"
        >
          {{ showEraConverter ? '收起纪年换算' : '王公纪年换算' }}
        </button>
        <button
          v-if="allowAlternatives"
          type="button"
          class="tl-hist-date__link-btn"
          @click="showAlternatives = !showAlternatives"
        >
          其他纪年说法{{ alternativeDates.length ? `（${alternativeDates.length}）` : '' }}
        </button>
      </div>
    </div>

    <div class="tl-hist-date__row">
      <div class="tl-era-switch" role="group" aria-label="纪元选择">
        <button
          type="button"
          class="tl-era-switch__btn"
          :class="{ 'is-active': era === 'BCE' }"
          @click="setEra('BCE')"
        >
          公元前
        </button>
        <button
          type="button"
          class="tl-era-switch__btn"
          :class="{ 'is-active': era === 'CE' }"
          @click="setEra('CE')"
        >
          公元
        </button>
      </div>

      <input
        :value="maskText"
        type="text"
        class="tl-hist-date__input"
        :data-testid="testId || 'historical-date-input'"
        placeholder="YYYY/MM/DD（如 0632/04/--）"
        inputmode="numeric"
        @input="onMaskInput"
        @blur="onMaskBlur"
      />

      <select
        v-model="season"
        class="tl-hist-date__select"
        aria-label="季候"
        @change="emitParsed"
      >
        <option v-for="opt in SEASON_OPTIONS" :key="opt.value" :value="opt.value">
          {{ opt.label }}
        </option>
      </select>

      <label class="tl-hist-date__circa">
        <input v-model="circa" type="checkbox" @change="emitParsed" />
        <span>约</span>
      </label>
    </div>

    <div class="tl-hist-date__meta-row">
      <input
        v-model="calendarText"
        type="text"
        class="tl-hist-date__cal-input"
        placeholder="古籍纪年原文（选填，如：鲁僖公二十八年夏四月）"
        @input="emitParsed"
      />
      <span v-if="previewText" class="tl-hist-date__preview">{{ previewText }}</span>
    </div>

    <p v-if="validationError" class="tl-hist-date__error" role="alert">
      {{ validationError }}
    </p>
    <p v-else class="tl-hist-date__hint">
      月或日不详可填 --（如 0632/--/--）；历史纪年无公元 0 年。
    </p>

    <!-- Regnal Era Quick Converter -->
    <div v-if="showEraConverter" class="tl-hist-date__popover">
      <div class="tl-hist-date__popover-row">
        <input
          v-model="eraQuery"
          type="text"
          class="tl-hist-date__cal-input"
          placeholder="输入诸侯纪年或年份，如：鲁僖公二十八年"
          @keydown.enter.prevent="runEraLookup"
        />
        <PButton size="sm" variant="secondary" :disabled="eraLoading" @click="runEraLookup">
          {{ eraLoading ? '换算中…' : '换算并填入' }}
        </PButton>
      </div>
      <p v-if="eraError" class="tl-hist-date__error">{{ eraError }}</p>
      <div v-if="eraResults.length" class="tl-hist-date__era-list">
        <button
          v-for="item in eraResults"
          :key="item.input_year"
          type="button"
          class="tl-hist-date__era-item"
          @click="applyEraResult(item)"
        >
          <span>{{ item.year_label }} · {{ item.ganzhi }}年</span>
          <span class="tl-hist-date__era-sub">{{ item.matches.slice(0, 2).join(' / ') }}</span>
        </button>
      </div>
    </div>

    <!-- Alternative / Disputed Chronology Entries -->
    <div v-if="allowAlternatives && showAlternatives" class="tl-hist-date__alts">
      <div class="tl-hist-date__alts-head">
        <span>其他纪年说法（不同典籍或学界考证分歧）</span>
        <PButton size="sm" variant="secondary" @click="addAlternative">添加说法</PButton>
      </div>
      <div v-if="!alternativeDates.length" class="tl-hist-date__hint">
        尚未添加其他纪年说法。
      </div>
      <div
        v-for="(alt, idx) in alternativeDates"
        :key="idx"
        class="tl-hist-date__alt-card"
      >
        <div class="tl-hist-date__alt-grid">
          <input
            v-model="alt.label"
            type="text"
            class="tl-hist-date__cal-input"
            placeholder="说法名称（如：《公羊传》说）"
            @input="emitAlternatives"
          />
          <input
            v-model.number="alt.start_year"
            type="number"
            class="tl-hist-date__cal-input"
            placeholder="年份（前用负数，如 -552）"
            @input="emitAlternatives"
          />
          <input
            v-model="alt.calendar_text"
            type="text"
            class="tl-hist-date__cal-input"
            placeholder="原典纪年（如：鲁襄公二十一年）"
            @input="emitAlternatives"
          />
          <button type="button" class="tl-hist-date__remove-btn" @click="removeAlternative(idx)">
            移除
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import PButton from '@/components/ui/PButton.vue'
import { timelineWikiApi } from '@/api/timeline/wiki'
import type {
  TimelineAlternativeDate,
  TimelineEraConvertResult,
  TimelineHistoricalDateInput,
} from '@/types/timeline'
import {
  SEASON_OPTIONS,
  computeYearGanZhi,
  formatHistoricalDate,
  historicalDateToMaskState,
  parseMaskedHistoricalDate,
} from '@/utils/historicalDate'

const props = withDefaults(
  defineProps<{
    modelValue: TimelineHistoricalDateInput | null
    label?: string
    required?: boolean
    testId?: string
    allowAlternatives?: boolean
    alternatives?: TimelineAlternativeDate[]
  }>(),
  {
    label: '',
    required: false,
    testId: '',
    allowAlternatives: false,
    alternatives: () => [],
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: TimelineHistoricalDateInput | null]
  'update:alternatives': [value: TimelineAlternativeDate[]]
  'validation-change': [error: string]
}>()

const era = ref<'BCE' | 'CE'>('BCE')
const maskText = ref('----/--/--')
const circa = ref(false)
const season = ref('')
const calendarText = ref('')
const validationError = ref('')

const showEraConverter = ref(false)
const eraQuery = ref('')
const eraLoading = ref(false)
const eraError = ref('')
const eraResults = ref<TimelineEraConvertResult[]>([])

const showAlternatives = ref(false)
const alternativeDates = ref<TimelineAlternativeDate[]>([])

watch(
  () => props.modelValue,
  (val) => {
    const state = historicalDateToMaskState(val)
    if (val) {
      era.value = state.era
      maskText.value = state.maskText
      circa.value = state.circa
      season.value = state.season
      calendarText.value = state.calendar_text
      validationError.value = ''
    } else if (maskText.value !== '----/--/--' && !validationError.value) {
      maskText.value = '----/--/--'
      circa.value = false
      season.value = ''
      calendarText.value = ''
    }
  },
  { immediate: true, deep: true },
)

watch(
  () => props.alternatives,
  (val) => {
    alternativeDates.value = (val || []).map((item) => ({ ...item }))
  },
  { immediate: true, deep: true },
)

const previewText = computed(() => {
  const { value, error } = parseMaskedHistoricalDate(era.value, maskText.value, {
    circa: circa.value,
    season: season.value,
    calendar_text: calendarText.value,
  })
  if (error || !value) return ''
  const gz = computeYearGanZhi(value.year)
  return `${formatHistoricalDate(value)}${gz ? ` · ${gz}年` : ''}`
})

function setEra(next: 'BCE' | 'CE') {
  era.value = next
  emitParsed()
}

function onMaskInput(event: Event) {
  const target = event.target as HTMLInputElement
  maskText.value = target.value.replace(/[^\d/-]/g, '').slice(0, 10)
  emitParsed()
}

function onMaskBlur() {
  const trimmed = maskText.value.trim()
  if (/^\d{1,4}$/.test(trimmed)) {
    maskText.value = `${trimmed.padStart(4, '0')}/--/--`
  } else if (/^\d{1,4}\/\d{1,2}$/.test(trimmed)) {
    const [y, m] = trimmed.split('/')
    maskText.value = `${y.padStart(4, '0')}/${m.padStart(2, '0')}/--`
  }
  emitParsed()
}

function emitParsed() {
  const { value, error } = parseMaskedHistoricalDate(era.value, maskText.value, {
    circa: circa.value,
    season: season.value,
    calendar_text: calendarText.value,
  })
  validationError.value = error
  emit('validation-change', error)
  emit('update:modelValue', error ? null : value)
}

async function runEraLookup() {
  const q = eraQuery.value.trim()
  if (!q) return
  eraLoading.value = true
  eraError.value = ''
  try {
    const hits = await timelineWikiApi.convertEra(q)
    eraResults.value = hits || []
    if (!eraResults.value.length) {
      eraError.value = '未匹配到对应纪年，请尝试输入如“鲁僖公二十八年”或“-632”。'
    }
  } catch (err) {
    eraError.value = err instanceof Error ? err.message : '纪年换算失败，请稍后重试。'
  } finally {
    eraLoading.value = false
  }
}

function applyEraResult(item: TimelineEraConvertResult) {
  const y = item.input_year
  era.value = y < 0 ? 'BCE' : 'CE'
  maskText.value = `${String(Math.abs(y)).padStart(4, '0')}/--/--`
  if (!calendarText.value.trim() && eraQuery.value.trim() && !/^-?\d+$/.test(eraQuery.value.trim())) {
    calendarText.value = eraQuery.value.trim()
  }
  showEraConverter.value = false
  emitParsed()
}

function addAlternative() {
  alternativeDates.value.push({
    label: '',
    start_year: era.value === 'BCE' ? -552 : 1,
    start_precision: 'year',
    calendar_text: '',
    sources: [],
  })
  emitAlternatives()
}

function removeAlternative(idx: number) {
  alternativeDates.value.splice(idx, 1)
  emitAlternatives()
}

function emitAlternatives() {
  emit(
    'update:alternatives',
    alternativeDates.value.map((item) => ({ ...item })),
  )
}
</script>

<style scoped>
.tl-hist-date {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.tl-hist-date__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.tl-hist-date__label {
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--a-color-fg);
}

.tl-hist-date__req {
  color: var(--a-color-danger);
  margin-left: 2px;
}

.tl-hist-date__head-actions {
  display: flex;
  gap: 0.65rem;
}

.tl-hist-date__link-btn {
  border: none;
  background: transparent;
  color: var(--a-color-muted);
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
  padding: 0;
  text-decoration: underline;
}

.tl-hist-date__link-btn:hover {
  color: var(--a-color-fg);
}

.tl-hist-date__row {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  flex-wrap: wrap;
}

.tl-era-switch {
  display: inline-flex;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  overflow: hidden;
  background: var(--a-color-bg);
}

.tl-era-switch__btn {
  border: none;
  background: transparent;
  color: var(--a-color-muted);
  padding: 0.45rem 0.65rem;
  font-size: 0.78rem;
  font-weight: 500;
  cursor: pointer;
}

.tl-era-switch__btn.is-active {
  background: var(--a-color-fg);
  color: var(--a-color-bg);
}

.tl-hist-date__input {
  flex: 1 1 11rem;
  min-width: 10rem;
  height: var(--a-control-height-sm, 2.25rem);
  padding: 0 0.7rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
}

.tl-hist-date__select {
  height: var(--a-control-height-sm, 2.25rem);
  padding: 0 0.6rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  font-size: 0.8rem;
}

.tl-hist-date__circa {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  font-size: 0.8rem;
  color: var(--a-color-fg);
  cursor: pointer;
}

.tl-hist-date__meta-row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.tl-hist-date__cal-input {
  flex: 1 1 14rem;
  height: var(--a-control-height-sm, 2.25rem);
  padding: 0 0.7rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  font-size: 0.8rem;
}

.tl-hist-date__preview {
  font-size: 0.78rem;
  font-weight: 500;
  color: var(--a-color-fg);
  padding: 0.25rem 0.55rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface-muted, #f8f7f4);
}

.tl-hist-date__hint {
  margin: 0;
  font-size: 0.74rem;
  color: var(--a-color-muted);
}

.tl-hist-date__error {
  margin: 0;
  font-size: 0.76rem;
  color: var(--a-color-danger);
}

.tl-hist-date__popover,
.tl-hist-date__alts {
  padding: 0.75rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-surface-muted, #faf9f6);
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.tl-hist-date__popover-row,
.tl-hist-date__alts-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.78rem;
  font-weight: 500;
}

.tl-hist-date__era-list {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.tl-hist-date__era-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  padding: 0.45rem 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  font-size: 0.78rem;
  cursor: pointer;
  text-align: left;
}

.tl-hist-date__era-item:hover {
  border-color: var(--a-color-fg);
}

.tl-hist-date__era-sub {
  color: var(--a-color-muted);
  font-size: 0.74rem;
}

.tl-hist-date__alt-card {
  padding: 0.5rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
}

.tl-hist-date__alt-grid {
  display: grid;
  grid-template-columns: 1fr 9rem 1fr auto;
  gap: 0.4rem;
  align-items: center;
}

.tl-hist-date__remove-btn {
  border: none;
  background: transparent;
  color: var(--a-color-danger);
  font-size: 0.76rem;
  cursor: pointer;
  padding: 0.25rem 0.4rem;
}

@media (max-width: 720px) {
  .tl-hist-date__alt-grid {
    grid-template-columns: 1fr;
  }
}
</style>
