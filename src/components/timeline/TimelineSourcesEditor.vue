<template>
  <section class="tl-sources-editor">
    <div class="tl-sources-editor__head">
      <label class="tl-sources-editor__label">
        {{ label }}<span v-if="required" class="tl-sources-editor__req">*</span>
      </label>
      <PButton size="sm" variant="secondary" @click="addSource">添加出处</PButton>
    </div>

    <p class="tl-sources-editor__hint">
      所有公共历史词条与边界修订均需注明至少一条可核验的史料、典籍或研究出处。
    </p>

    <div class="tl-sources-editor__list">
      <div v-for="(item, idx) in items" :key="idx" class="tl-sources-editor__row">
        <div class="tl-sources-editor__row-top">
          <div class="tl-sources-editor__type-wrap">
            <PSelect
              :model-value="item.source_type"
              :options="sourceTypeOptions"
              placeholder="出处类型"
              @update:model-value="(val) => { item.source_type = String(val); emitList() }"
            />
          </div>
          <input
            v-model="item.title"
            type="text"
            class="tl-sources-editor__input"
            placeholder="文献或书目名称（如：《春秋左氏传·僖公二十八年》）"
            @input="emitList"
          />
          <button
            v-if="items.length > 1"
            type="button"
            class="tl-sources-editor__del"
            @click="removeSource(idx)"
          >
            移除
          </button>
        </div>
        <div class="tl-sources-editor__row-sub">
          <input
            v-model="item.volume"
            type="text"
            class="tl-sources-editor__input"
            placeholder="卷次 / 页码（选填）"
            @input="emitList"
          />
          <input
            v-model="item.url"
            type="url"
            class="tl-sources-editor__input"
            placeholder="参考链接（选填）"
            @input="emitList"
          />
        </div>
        <input
          v-model="item.quote"
          type="text"
          class="tl-sources-editor__input"
          placeholder="关键引文摘录（选填）"
          @input="emitList"
        />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import PButton from '@/components/ui/PButton.vue'
import PSelect from '@/components/ui/PSelect.vue'
import type { TimelineSourceItem } from '@/types/timeline'

const sourceTypeOptions = [
  { value: 'classical', label: '古籍典籍' },
  { value: 'atlas', label: '历史地图集' },
  { value: 'paper', label: '学术论文' },
  { value: 'archaeology', label: '考古报告' },
  { value: 'web', label: '公开资料' },
]

const props = withDefaults(
  defineProps<{
    modelValue: TimelineSourceItem[]
    label?: string
    required?: boolean
  }>(),
  {
    label: '史料出处',
    required: true,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: TimelineSourceItem[]]
}>()

const emptyItem = (): TimelineSourceItem => ({
  title: '',
  source_type: 'classical',
  volume: '',
  quote: '',
  url: '',
})

const items = ref<TimelineSourceItem[]>([emptyItem()])

watch(
  () => props.modelValue,
  (val) => {
    if (val && val.length > 0) {
      items.value = val.map((v) => ({
        title: v.title || '',
        source_type: v.source_type || 'classical',
        volume: v.volume || '',
        quote: v.quote || '',
        url: v.url || '',
      }))
    } else if (!items.value.length) {
      items.value = [emptyItem()]
    }
  },
  { immediate: true, deep: true },
)

function addSource() {
  items.value.push(emptyItem())
  emitList()
}

function removeSource(idx: number) {
  if (items.value.length <= 1) return
  items.value.splice(idx, 1)
  emitList()
}

function emitList() {
  emit(
    'update:modelValue',
    items.value.map((v) => ({ ...v })),
  )
}
</script>

<style scoped>
.tl-sources-editor {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.tl-sources-editor__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.tl-sources-editor__label {
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--a-color-fg);
}

.tl-sources-editor__req {
  color: var(--a-color-danger);
  margin-left: 2px;
}

.tl-sources-editor__hint {
  margin: 0;
  font-size: 0.74rem;
  color: var(--a-color-muted);
}

.tl-sources-editor__list {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.tl-sources-editor__row {
  padding: 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface-muted, #faf9f6);
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.tl-sources-editor__row-top {
  display: flex;
  gap: 0.45rem;
  align-items: center;
}

.tl-sources-editor__row-sub {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.45rem;
}

.tl-sources-editor__type-wrap {
  min-width: 8rem;
}

.tl-sources-editor__input {
  height: var(--a-control-height-sm, 2.25rem);
  padding: 0 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  font-size: 0.8rem;
}

.tl-sources-editor__row-top .tl-sources-editor__input {
  flex: 1;
}

.tl-sources-editor__del {
  border: none;
  background: transparent;
  color: var(--a-color-danger);
  font-size: 0.76rem;
  cursor: pointer;
  padding: 0.25rem 0.35rem;
  flex-shrink: 0;
}

@media (max-width: 640px) {
  .tl-sources-editor__row-top,
  .tl-sources-editor__row-sub {
    grid-template-columns: 1fr;
    flex-direction: column;
    align-items: stretch;
  }
}
</style>
