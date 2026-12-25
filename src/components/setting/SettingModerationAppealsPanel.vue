<template>
  <section class="mod-appeals" data-test="moderation-appeals">
    <p v-if="error" class="mod-appeals__error" role="alert">{{ error }}</p>
    <p v-if="feedback" class="mod-appeals__feedback" role="status">{{ feedback }}</p>
    <div v-if="!items.length" class="mod-appeals__state">{{ loading ? '正在加载...' : '暂无待处理的申诉' }}</div>
    <ul v-else class="mod-appeals__list">
      <li v-for="item in items" :key="`${item.kind}-${item.appeal_id}`" class="mod-appeals__item" :data-test="`appeal-${item.appeal_id}`">
        <header>
          <span class="mod-appeals__badge">{{ MODERATION_KIND_LABELS[item.kind] ?? item.kind }}</span>
          <strong v-if="item.target_title">{{ item.target_title }}</strong>
          <span class="mod-appeals__meta">{{ formatTime(item.created_at) }}</span>
        </header>
        <p v-if="item.target_excerpt" class="mod-appeals__excerpt">{{ item.target_excerpt }}</p>
        <p class="mod-appeals__body">申诉：{{ item.body }}</p>
        <div class="mod-appeals__actions">
          <PInput v-model="notes[item.appeal_id]" :id="`appeal-note-${item.appeal_id}`" label="备注" placeholder="备注（可选）" />
          <PButton
            v-for="decision in decisions"
            :key="decision"
            size="sm"
            :variant="decision === 'approved' ? 'primary' : 'secondary'"
            :disabled="!!pendingId"
            :loading="pendingId === item.appeal_id"
            :data-test="`appeal-${decision}-${item.appeal_id}`"
            @click="resolve(item, decision)"
          >
            {{ APPEAL_DECISION_LABELS[decision] }}
          </PButton>
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'

import { apiRequestResult } from '@/api/client'
import PButton from '@/components/ui/PButton.vue'
import PInput from '@/components/ui/PInput.vue'
import { useApi } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'
import {
  APPEAL_DECISION_LABELS,
  MODERATION_KIND_LABELS,
  type AppealDecision,
  type ModerationAppealItem,
} from '@/utils/moderationQueue'

const emit = defineEmits<{ changed: [] }>()

const api = useApi()
const authStore = useAuthStore()
const items = ref<ModerationAppealItem[]>([])
const loading = ref(false)
const pendingId = ref('')
const error = ref('')
const feedback = ref('')
const notes = reactive<Record<string, string>>({})
const decisions: AppealDecision[] = ['approved', 'rejected']

const headers = (): Record<string, string> => (authStore.token ? { Authorization: `Bearer ${authStore.token}` } : {})
const formatTime = (value: string) => new Date(value).toLocaleString('zh-CN')

async function load() {
  loading.value = true
  error.value = ''
  try {
    const res = await apiRequestResult<{ data?: { items?: ModerationAppealItem[] } }>(api.admin.moderation.appeals(), { headers: headers() })
    if (!res.ok) {
      error.value = '加载失败，请重试'
      return
    }
    items.value = res.data?.data?.items ?? []
  } catch {
    error.value = '加载失败，请重试'
  } finally {
    loading.value = false
  }
}

async function resolve(item: ModerationAppealItem, decision: AppealDecision) {
  if (pendingId.value) return
  pendingId.value = item.appeal_id
  error.value = ''
  feedback.value = ''
  try {
    const res = await apiRequestResult(api.admin.moderation.resolveAppeal(item.kind, item.appeal_id), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers() },
      body: JSON.stringify({ decision, note: notes[item.appeal_id]?.trim() ?? '' }),
    })
    if (!res.ok) {
      error.value = '处理失败，请重试'
      return
    }
    items.value = items.value.filter((entry) => !(entry.kind === item.kind && entry.appeal_id === item.appeal_id))
    delete notes[item.appeal_id]
    feedback.value = `已${APPEAL_DECISION_LABELS[decision]}`
    emit('changed')
  } catch {
    error.value = '处理失败，请重试'
  } finally {
    pendingId.value = ''
  }
}

onMounted(() => { void load() })
</script>

<style scoped>
.mod-appeals { display: grid; gap: 1rem; min-width: 0; }
.mod-appeals__list { display: grid; margin: 0; padding: 0; list-style: none; }
.mod-appeals__item { display: grid; gap: 0.5rem; padding: 1rem 0.75rem; border-bottom: 1px solid var(--a-color-border-soft); }
.mod-appeals__item header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.5rem; }
.mod-appeals__badge { padding: 0 0.5rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); font-size: var(--a-text-xs); }
.mod-appeals__meta { color: var(--a-color-text-secondary); font-size: var(--a-text-sm); }
.mod-appeals__excerpt, .mod-appeals__body { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.mod-appeals__excerpt { color: var(--a-color-text-secondary); }
.mod-appeals__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.mod-appeals__actions :deep(.p-field) { flex: 1; min-width: 12rem; }
.mod-appeals__state { padding: 1.25rem 0; color: var(--a-color-text-secondary); text-align: center; }
.mod-appeals__error { margin: 0; color: var(--a-color-danger); }
.mod-appeals__feedback { margin: 0; color: var(--a-color-text-secondary); }
</style>
