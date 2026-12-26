<template>
  <PSheet
    :show="true"
    title="用户近期内容"
    mode="partial"
    partial-width="var(--a-comment-sheet-width)"
    side="right"
    close-type="header"
    @close="$emit('close')"
  >
    <section class="footprint" data-test="footprint-sheet">
      <p v-if="error" class="footprint__error" role="alert">{{ error }}</p>
      <p v-if="feedback" class="footprint__feedback" role="status" data-test="footprint-feedback">{{ feedback }}</p>
      <p v-if="loading" class="footprint__state">正在加载...</p>
      <p v-else-if="!items.length && !error" class="footprint__state">近 30 天没有公开内容</p>

      <ul v-if="items.length" class="footprint__list">
        <li v-for="item in items" :key="`${item.kind}-${item.target_id}`" class="footprint__item" :data-test="`footprint-${item.target_id}`">
          <header>
            <span class="footprint__badge">{{ MODERATION_KIND_LABELS[item.kind] ?? item.kind }}</span>
            <strong v-if="item.title">{{ item.title }}</strong>
            <span class="footprint__meta">{{ formatTime(item.created_at) }}<template v-if="item.report_id"> · 有待处理举报</template></span>
          </header>
          <p v-if="item.excerpt" class="footprint__excerpt">{{ item.excerpt }}</p>
        </li>
      </ul>

      <div v-if="sweepCount" class="footprint__sweep">
        <PInput v-model="reason" id="footprint-reason" label="备注" placeholder="备注（可选）" />
        <PCheckbox v-model="mute" label="同时禁言 7 天" data-test="footprint-mute" />
        <PButton variant="danger" :disabled="busy" :loading="busy" data-test="footprint-sweep" @click="sweep">
          处理近 24 小时全部内容（{{ sweepCount }}）
        </PButton>
      </div>
    </section>
  </PSheet>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import { apiRequestResult } from '@/api/client'
import PButton from '@/components/ui/PButton.vue'
import PCheckbox from '@/components/ui/PCheckbox.vue'
import PInput from '@/components/ui/PInput.vue'
import PSheet from '@/components/ui/PSheet.vue'
import { useApi } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'
import { MODERATION_KIND_LABELS, planSweep, type BatchResult, type FootprintItem } from '@/utils/moderationQueue'

const props = defineProps<{ userId: string }>()
const emit = defineEmits<{ close: []; changed: [] }>()

const api = useApi()
const authStore = useAuthStore()
const items = ref<FootprintItem[]>([])
const loading = ref(false)
const busy = ref(false)
const error = ref('')
const feedback = ref('')
const reason = ref('')
const mute = ref(true)

const headers = (json = false): Record<string, string> => ({
  ...(json ? { 'Content-Type': 'application/json' } : {}),
  ...(authStore.token ? { Authorization: `Bearer ${authStore.token}` } : {}),
})
const formatTime = (value: string) => new Date(value).toLocaleString('zh-CN')
const sweepCount = computed(() => {
  const plan = planSweep(items.value)
  return plan.hide.length + plan.uphold.length
})

async function load() {
  loading.value = true
  error.value = ''
  try {
    const res = await apiRequestResult<{ data?: { items?: FootprintItem[] } }>(api.admin.moderation.footprint(props.userId), { headers: headers() })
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

async function runBatch(entries: { kind: string; report_id: string }[], action: 'hide' | 'uphold'): Promise<BatchResult[]> {
  if (!entries.length) return []
  const res = await apiRequestResult<{ data?: { results?: BatchResult[] } }>(api.admin.moderation.batch, {
    method: 'POST',
    headers: headers(true),
    body: JSON.stringify({ items: entries, action, reason: reason.value.trim() }),
  })
  if (!res.ok) throw new Error('batch failed')
  return res.data?.data?.results ?? []
}

async function sweep() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  feedback.value = ''
  try {
    const plan = planSweep(items.value)
    const results = [...(await runBatch(plan.hide, 'hide')), ...(await runBatch(plan.uphold, 'uphold'))]
    const failed = results.filter((r) => !r.ok).length
    let muted = false
    if (mute.value) {
      const res = await apiRequestResult(api.v1.forum.applyUserAction(props.userId), {
        method: 'POST',
        headers: headers(true),
        body: JSON.stringify({ action: 'silence', reason: reason.value.trim() || '垃圾内容', duration_hours: 168 }),
      })
      muted = res.ok
      if (!res.ok) error.value = '内容已处理，禁言失败，请到用户管理里重试'
    }
    feedback.value = `已处理 ${results.length - failed} 项${failed ? `，${failed} 项失败` : ''}${muted ? '，已禁言' : ''}`
    emit('changed')
    await load()
  } catch {
    error.value = '处理失败，请重试'
  } finally {
    busy.value = false
  }
}

onMounted(() => { void load() })
</script>

<style scoped>
.footprint { display: grid; gap: 1rem; min-width: 0; }
.footprint__list { display: grid; margin: 0; padding: 0; list-style: none; }
.footprint__item { display: grid; gap: 0.25rem; padding: 0.75rem 0; border-bottom: 1px solid var(--a-color-border-soft); }
.footprint__item header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.5rem; }
.footprint__badge { padding: 0 0.5rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); font-size: var(--a-text-xs); }
.footprint__meta, .footprint__state { color: var(--a-color-text-secondary); font-size: var(--a-text-sm); }
.footprint__excerpt { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.footprint__sweep { display: grid; gap: 0.75rem; padding-top: 0.5rem; }
.footprint__error { margin: 0; color: var(--a-color-danger); }
.footprint__feedback { margin: 0; color: var(--a-color-text-secondary); }
</style>
