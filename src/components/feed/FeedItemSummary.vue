<template>
  <section v-if="authStore.isAuthenticated" class="feed-item-summary" data-test="feed-item-summary">
    <button
      type="button"
      class="feed-item-summary__toggle"
      :aria-expanded="open"
      data-test="feed-summary-toggle"
      @click="toggle"
    >
      <ChevronDown v-if="open" :size="16" aria-hidden="true" />
      <ChevronRight v-else :size="16" aria-hidden="true" />
      <span>摘要</span>
    </button>
    <div v-if="open" class="feed-item-summary__body">
      <div class="feed-item-summary__kinds" role="tablist" aria-label="摘要类型">
        <button
          v-for="option in kindOptions"
          :key="option.kind"
          type="button"
          role="tab"
          class="feed-item-summary__kind"
          :class="{ 'feed-item-summary__kind--active': kind === option.kind }"
          :aria-selected="kind === option.kind"
          @click="selectKind(option.kind)"
        >
          {{ option.label }}
        </button>
      </div>

      <p v-if="loading" class="feed-item-summary__hint" data-test="feed-summary-loading">正在生成…</p>
      <p v-else-if="message" class="feed-item-summary__hint" data-test="feed-summary-message">{{ message }}</p>
      <PButton
        v-else-if="!summary"
        size="sm"
        variant="secondary"
        label="生成摘要"
        data-test="feed-summary-generate"
        @click="generate"
      />
      <ol v-else class="feed-item-summary__points" data-test="feed-summary-points">
        <li v-for="(point, index) in summary.points" :key="index">
          <span>{{ point.text }}</span>
          <template v-if="canCite">
            <button
              v-for="id in point.paragraph_ids"
              :key="id"
              type="button"
              class="feed-item-summary__cite"
              :aria-label="`跳到原文第 ${id} 段`"
              data-test="feed-summary-cite"
              @click="emit('cite', point.paragraph_ids)"
            >
              [{{ id }}]
            </button>
          </template>
        </li>
      </ol>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronDown, ChevronRight } from 'lucide-vue-next'

import { generateFeedSummary, loadFeedSummary, type FeedSummary, type FeedSummaryKind, type FeedSummaryOutcome } from '@/api/feed/summary'
import PButton from '@/components/ui/PButton.vue'
import { useApi } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'
import type { FeedReaderVariant } from '@/types'

const props = defineProps<{
  itemId: string
  /** 当前展示的正文类型；摘要的段落编号只对生成时的正文有效。 */
  variant: FeedReaderVariant
  /** 当前正文里的段落数，用来确认前后端编号一致。 */
  paragraphCount: number
}>()

const emit = defineEmits<{ cite: [paragraphIds: number[]] }>()

const api = useApi()
const authStore = useAuthStore()

const kindOptions: Array<{ kind: FeedSummaryKind; label: string }> = [
  { kind: 'short', label: '简短' },
  { kind: 'keypoints', label: '要点' },
]

const open = ref(false)
const kind = ref<FeedSummaryKind>('short')
const loading = ref(false)
const summary = ref<FeedSummary | null>(null)
const message = ref('')
let generation = 0

const canCite = computed(
  () => Boolean(summary.value)
    && summary.value!.variant === props.variant
    && summary.value!.paragraph_count === props.paragraphCount,
)

const reset = () => {
  generation++
  loading.value = false
  summary.value = null
  message.value = ''
}

watch(() => props.itemId, () => {
  reset()
  open.value = false
})

const apply = (outcome: FeedSummaryOutcome, requestGeneration: number) => {
  if (requestGeneration !== generation) return
  message.value = ''
  switch (outcome.status) {
    case 'ok':
      summary.value = outcome.summary
      break
    case 'too_short':
      message.value = '内容较短，无需摘要'
      break
    case 'limit':
      message.value = '今日摘要次数已用完'
      break
    case 'unavailable':
      message.value = '暂时无法生成摘要'
      break
    default:
      break
  }
}

const fetchExisting = async () => {
  const requestGeneration = ++generation
  loading.value = true
  try {
    apply(await loadFeedSummary(api.url, props.itemId, kind.value, authStore.token), requestGeneration)
  } catch {
    if (requestGeneration === generation) message.value = '暂时无法生成摘要'
  } finally {
    if (requestGeneration === generation) loading.value = false
  }
}

const generate = async () => {
  const requestGeneration = ++generation
  loading.value = true
  message.value = ''
  try {
    apply(await generateFeedSummary(api.url, props.itemId, kind.value, authStore.token), requestGeneration)
  } catch {
    if (requestGeneration === generation) message.value = '暂时无法生成摘要'
  } finally {
    if (requestGeneration === generation) loading.value = false
  }
}

const toggle = () => {
  open.value = !open.value
  if (open.value && !summary.value && !message.value) void fetchExisting()
}

const selectKind = (next: FeedSummaryKind) => {
  if (next === kind.value) return
  kind.value = next
  reset()
  void fetchExisting()
}
</script>

<style scoped>
.feed-item-summary {
  margin-bottom: 1.25rem;
  border: 1px solid var(--a-color-border);
  background: var(--a-color-bg);
}

.feed-item-summary__toggle {
  display: flex;
  width: 100%;
  min-height: 44px;
  align-items: center;
  gap: 0.4rem;
  padding: 0.5rem 0.9rem;
  border: 0;
  background: transparent;
  color: var(--a-color-fg);
  cursor: pointer;
  font: inherit;
  font-weight: 600;
}

.feed-item-summary__body {
  display: grid;
  gap: 0.75rem;
  padding: 0 0.9rem 0.9rem;
}

.feed-item-summary__kinds {
  display: flex;
  gap: 0.5rem;
}

.feed-item-summary__kind {
  min-height: 36px;
  padding: 0.25rem 0.75rem;
  border: 1px solid var(--a-color-border);
  background: transparent;
  color: var(--a-color-muted);
  cursor: pointer;
  font: inherit;
  font-size: 0.85rem;
}

.feed-item-summary__kind--active {
  border-color: var(--a-color-fg);
  color: var(--a-color-fg);
}

.feed-item-summary__hint {
  margin: 0;
  color: var(--a-color-muted);
  font-size: 0.9rem;
}

.feed-item-summary__points {
  display: grid;
  gap: 0.6rem;
  margin: 0;
  padding-left: 1.25rem;
  line-height: 1.7;
}

.feed-item-summary__cite {
  min-width: 28px;
  min-height: 28px;
  margin-left: 0.15rem;
  padding: 0 0.2rem;
  border: 0;
  background: transparent;
  color: var(--a-color-muted);
  cursor: pointer;
  font: inherit;
  font-size: 0.8rem;
  text-decoration: underline;
}
</style>
