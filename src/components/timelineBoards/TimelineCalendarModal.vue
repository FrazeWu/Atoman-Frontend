<template>
  <div v-if="open" class="tb-modal-backdrop" @click.self="emit('close')">
    <div class="tb-modal" role="dialog" aria-label="历法与时间轴设置">
      <header class="tb-modal__head">
        <h3>历法与时间轴设置</h3>
        <button type="button" class="tb-icon-btn" aria-label="关闭" @click="emit('close')">×</button>
      </header>

      <div class="tb-modal__body">
        <div class="tb-grid-2">
          <label class="tb-field">
            <span>时间轴类型</span>
            <select v-model="draftAxisMode" class="tb-select">
              <option value="gregorian">公历年表（含公元前）</option>
              <option value="datetime">精准时刻（日期 + 时分秒）</option>
              <option value="sequence">阶段 / 序号轴</option>
              <option value="custom">自定义历法</option>
            </select>
          </label>

          <label class="tb-field">
            <span>并行对照历法</span>
            <select v-model="draftSecondary" class="tb-select">
              <option value="none">不对照</option>
              <option value="chinese">中国纪年（干支 + 朝代年号）</option>
            </select>
          </label>
        </div>

        <label v-if="draftAxisMode === 'datetime'" class="tb-field">
          <span>时区</span>
          <input v-model="draftTimezone" class="tb-input" placeholder="Asia/Shanghai" />
        </label>

        <template v-if="draftAxisMode === 'custom'">
          <div class="tb-grid-2">
            <label class="tb-field">
              <span>历法名称</span>
              <input v-model="cfg.name" class="tb-input" placeholder="星海历" />
            </label>
            <label class="tb-field">
              <span>对应公元元年偏移（可选，用于中国纪年换算）</span>
              <input
                v-model="epochYearInput"
                type="number"
                class="tb-input"
                placeholder="如 1000（留空则不换算）"
              />
            </label>
          </div>

          <label class="tb-check">
            <input v-model="cfg.has_year_zero" type="checkbox" />
            <span>包含 0 年</span>
          </label>

          <section class="tb-subsec">
            <div class="tb-subsec__head">
              <strong>纪元分段（Eras）</strong>
              <button type="button" class="tb-btn-sm" @click="addEra">+ 添加纪元</button>
            </div>
            <div v-for="(era, idx) in cfg.eras" :key="`era-${idx}`" class="tb-row-grid">
              <input v-model="era.name" class="tb-input" placeholder="纪元名" />
              <input v-model.number="era.start_year" type="number" class="tb-input" placeholder="起始年" />
              <input v-model.number="era.end_year" type="number" class="tb-input" placeholder="结束年" />
              <label class="tb-check tb-check--inline">
                <input v-model="era.reverse" type="checkbox" />
                <span>倒数</span>
              </label>
              <button type="button" class="tb-btn-del" @click="cfg.eras!.splice(idx, 1)">删</button>
            </div>
          </section>

          <section class="tb-subsec">
            <div class="tb-subsec__head">
              <strong>月份与天数</strong>
              <button type="button" class="tb-btn-sm" @click="addMonth">+ 添加月份</button>
            </div>
            <div v-for="(m, idx) in cfg.months" :key="`m-${idx}`" class="tb-row-grid tb-row-grid--month">
              <input v-model="m.name" class="tb-input" placeholder="月名" />
              <input v-model.number="m.days" type="number" min="1" max="1000" class="tb-input" placeholder="天数" />
              <button
                type="button"
                class="tb-btn-del"
                :disabled="(cfg.months?.length ?? 0) <= 1"
                @click="cfg.months!.splice(idx, 1)"
              >
                删
              </button>
            </div>
          </section>

          <section class="tb-subsec">
            <strong>闰年规则</strong>
            <div class="tb-grid-2">
              <label class="tb-field">
                <span>规则类型</span>
                <select v-model="leapRule.type" class="tb-select">
                  <option value="none">无闰年</option>
                  <option value="every_n">每 N 年一闰</option>
                  <option value="gregorian">类格里高利（4/100/400）</option>
                  <option value="list">指定年份列表</option>
                </select>
              </label>
              <label v-if="leapRule.type === 'every_n'" class="tb-field">
                <span>间隔年数 N</span>
                <input v-model.number="leapRule.interval" type="number" min="1" class="tb-input" />
              </label>
              <label v-if="leapRule.type === 'list'" class="tb-field">
                <span>闰年列表（逗号分隔）</span>
                <input v-model="leapYearsInput" class="tb-input" placeholder="3, 7, 11" />
              </label>
            </div>

            <template v-if="leapRule.type !== 'none'">
              <label class="tb-check">
                <input v-model="leapRule.use_leap_month" type="checkbox" />
                <span>闰年插入闰月（否则给指定月份加天数）</span>
              </label>
              <div v-if="leapRule.use_leap_month" class="tb-grid-3">
                <label class="tb-field">
                  <span>闰月名</span>
                  <input v-model="leapMonthName" class="tb-input" placeholder="闰月" />
                </label>
                <label class="tb-field">
                  <span>插在几月后</span>
                  <input v-model.number="leapMonthAfter" type="number" min="0" :max="Math.max(0, (cfg.months?.length ?? 1) - 1)" class="tb-input" />
                </label>
                <label class="tb-field">
                  <span>天数</span>
                  <input v-model.number="leapMonthDays" type="number" min="1" max="1000" class="tb-input" />
                </label>
              </div>
              <div v-else class="tb-grid-2">
                <label class="tb-field">
                  <span>加天数的月份序号（从 0 起）</span>
                  <input v-model.number="leapRule.target_month_index" type="number" min="0" :max="Math.max(0, (cfg.months?.length ?? 1) - 1)" class="tb-input" />
                </label>
                <label class="tb-field">
                  <span>增加天数</span>
                  <input v-model.number="leapRule.extra_days" type="number" min="1" max="100" class="tb-input" />
                </label>
              </div>
            </template>
          </section>

          <section class="tb-subsec">
            <strong>星期与日内时间制式</strong>
            <label class="tb-field">
              <span>星期名称（逗号分隔）</span>
              <input v-model="weekdaysInput" class="tb-input" placeholder="曜一,曜二,曜三,曜四,曜五,曜六,曜七" />
            </label>
            <div class="tb-grid-3">
              <label class="tb-field">
                <span>每日时数</span>
                <input v-model.number="cfg.hours_per_day" type="number" min="1" max="100" class="tb-input" />
              </label>
              <label class="tb-field">
                <span>每小时分钟数</span>
                <input v-model.number="cfg.minutes_per_hour" type="number" min="1" max="240" class="tb-input" />
              </label>
              <label class="tb-field">
                <span>星期起始偏移</span>
                <input v-model.number="cfg.weekday_offset" type="number" class="tb-input" />
              </label>
            </div>
            <label class="tb-field">
              <span>时辰/小时名（可选，逗号分隔）</span>
              <input v-model="hourLabelsInput" class="tb-input" placeholder="子时,丑时,寅时,卯时..." />
            </label>
          </section>

          <section class="tb-subsec">
            <strong>显示格式模板</strong>
            <div class="tb-grid-2">
              <label class="tb-field">
                <span>完整格式</span>
                <input v-model="cfg.display_template" class="tb-input" placeholder="{era}{year}年 {monthName}{day}日 {hour}:{minute}" />
              </label>
              <label class="tb-field">
                <span>仅年份简写</span>
                <input v-model="cfg.short_template" class="tb-input" placeholder="{era}{year}年" />
              </label>
            </div>
            <div class="tb-preview">
              示例预览：<strong>{{ samplePreview }}</strong>
            </div>
          </section>
        </template>
      </div>

      <footer class="tb-modal__foot">
        <button type="button" class="tb-btn" @click="emit('close')">取消</button>
        <button type="button" class="tb-btn tb-btn--primary" :disabled="saving" @click="handleSave">
          {{ saving ? '保存中…' : '保存设置' }}
        </button>
      </footer>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type {
  CalendarConfig,
  TimelineAxisMode,
  TimelineBoard,
  TimelineSecondaryCalendar,
} from '@/types/timelineBoard'
import { defaultCustomCalendarConfig, previewCustomDate } from '@/utils/timelineCalendar'

const props = defineProps<{
  open: boolean
  board: TimelineBoard
  saving?: boolean
}>()

const emit = defineEmits<{
  close: []
  save: [payload: {
    axis_mode: TimelineAxisMode
    secondary_calendar: TimelineSecondaryCalendar
    timezone: string
    calendar_config: CalendarConfig
  }]
}>()

const draftAxisMode = ref<TimelineAxisMode>('gregorian')
const draftSecondary = ref<TimelineSecondaryCalendar>('none')
const draftTimezone = ref('Asia/Shanghai')
const cfg = reactive<CalendarConfig>(defaultCustomCalendarConfig())
const leapRule = reactive<NonNullable<CalendarConfig['leap_rule']>>({
  type: 'none',
  interval: 4,
  offset: 0,
  years: [],
  target_month_index: 1,
  extra_days: 1,
  use_leap_month: false,
})
const weekdaysInput = ref('')
const hourLabelsInput = ref('')
const leapYearsInput = ref('')
const epochYearInput = ref('')
const leapMonthName = ref('闰月')
const leapMonthAfter = ref(11)
const leapMonthDays = ref(30)

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return
    draftAxisMode.value = props.board.axis_mode
    draftSecondary.value = props.board.secondary_calendar
    draftTimezone.value = props.board.timezone || 'Asia/Shanghai'
    const base = defaultCustomCalendarConfig()
    const incoming = props.board.calendar_config || {}
    Object.assign(cfg, {
      ...base,
      ...incoming,
      eras: incoming.eras ? incoming.eras.map((e) => ({ ...e })) : base.eras,
      months: incoming.months?.length ? incoming.months.map((m) => ({ ...m })) : base.months,
    })
    Object.assign(leapRule, {
      type: incoming.leap_rule?.type ?? 'none',
      interval: incoming.leap_rule?.interval ?? 4,
      offset: incoming.leap_rule?.offset ?? 0,
      years: incoming.leap_rule?.years ? [...incoming.leap_rule.years] : [],
      target_month_index: incoming.leap_rule?.target_month_index ?? 1,
      extra_days: incoming.leap_rule?.extra_days ?? 1,
      use_leap_month: incoming.leap_rule?.use_leap_month ?? false,
    })
    weekdaysInput.value = (incoming.weekdays ?? base.weekdays ?? []).join(',')
    hourLabelsInput.value = (incoming.hour_labels ?? []).join(',')
    leapYearsInput.value = (incoming.leap_rule?.years ?? []).join(',')
    epochYearInput.value = incoming.epoch_gregorian_year != null ? String(incoming.epoch_gregorian_year) : ''
    leapMonthName.value = incoming.leap_month?.name ?? '闰月'
    leapMonthAfter.value = incoming.leap_month?.after_month_index ?? Math.max(0, (cfg.months?.length ?? 1) - 1)
    leapMonthDays.value = incoming.leap_month?.days ?? 30
  },
  { immediate: true },
)

const samplePreview = computed(() => previewCustomDate(cfg, { year: 4, month: 2, day: 10, hour: 8, minute: 30 }))

function addEra() {
  if (!cfg.eras) cfg.eras = []
  cfg.eras.push({ name: '新纪元', start_year: 1, reverse: false })
}

function addMonth() {
  if (!cfg.months) cfg.months = []
  cfg.months.push({ name: `${cfg.months.length + 1}月`, days: 30 })
}

function handleSave() {
  const weekdays = weekdaysInput.value.split(/[,，]/).map((s) => s.trim()).filter(Boolean)
  const hourLabels = hourLabelsInput.value.split(/[,，]/).map((s) => s.trim()).filter(Boolean)
  const leapYears = leapYearsInput.value
    .split(/[,，\s]+/)
    .map((s) => Number(s))
    .filter((n) => Number.isFinite(n))
    .map((n) => Math.trunc(n))
  const epochParsed = epochYearInput.value.trim() === '' ? null : Number(epochYearInput.value)

  const out: CalendarConfig = {
    ...cfg,
    epoch_gregorian_year: epochParsed !== null && Number.isFinite(epochParsed) ? Math.trunc(epochParsed) : null,
    weekdays,
    hour_labels: hourLabels,
    leap_rule: {
      ...leapRule,
      years: leapYears,
    },
    leap_month: leapRule.use_leap_month
      ? {
          name: leapMonthName.value.trim() || '闰月',
          after_month_index: leapMonthAfter.value,
          days: leapMonthDays.value,
        }
      : null,
  }

  emit('save', {
    axis_mode: draftAxisMode.value,
    secondary_calendar: draftSecondary.value,
    timezone: draftTimezone.value.trim() || 'Asia/Shanghai',
    calendar_config: out,
  })
}
</script>

<style scoped>
.tb-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--a-z-modal);
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(15, 23, 42, 0.42);
  padding: 1rem;
}

.tb-modal {
  width: min(760px, 100%);
  max-height: 88vh;
  display: flex;
  flex-direction: column;
  background: var(--a-color-bg, #fff);
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 8px);
  overflow: hidden;
}

.tb-modal__head,
.tb-modal__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.9rem 1.25rem;
  border-bottom: 1px solid var(--a-color-border-soft);
}

.tb-modal__foot {
  border-bottom: 0;
  border-top: 1px solid var(--a-color-border-soft);
  justify-content: flex-end;
}

.tb-modal__head h3 {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}

.tb-modal__body {
  padding: 1.1rem 1.25rem;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.tb-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
}

.tb-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.75rem;
}

.tb-subsec {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--a-color-border-soft);
}

.tb-subsec__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.tb-row-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) 1fr 1fr auto auto;
  gap: 0.5rem;
  align-items: center;
}

.tb-row-grid--month {
  grid-template-columns: minmax(0, 1.5fr) 1fr auto;
}

.tb-field {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  font-size: 0.78rem;
  color: var(--a-color-muted);
}

.tb-input,
.tb-select {
  width: 100%;
  padding: 0.45rem 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
  font-size: 0.85rem;
}

.tb-check {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.82rem;
  color: var(--a-color-fg);
}

.tb-check--inline {
  white-space: nowrap;
}

.tb-preview {
  padding: 0.6rem 0.8rem;
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-surface-muted, #f8fafc);
  font-size: 0.85rem;
  color: var(--a-color-muted);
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

.tb-btn-sm {
  padding: 0.25rem 0.6rem;
  font-size: 0.78rem;
}

.tb-btn-del {
  padding: 0.35rem 0.55rem;
  color: #dc2626;
}

.tb-icon-btn {
  border: 0;
  font-size: 1.25rem;
  padding: 0.1rem 0.45rem;
}

@media (max-width: 640px) {
  .tb-grid-2,
  .tb-grid-3,
  .tb-row-grid {
    grid-template-columns: 1fr;
  }
}
</style>
