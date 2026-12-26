<template>
  <div class="a-page-xl moderated-page" data-test="moderated-page">
    <div class="a-section-header">
      <div>
        <h1 class="a-title">被处置内容</h1>
        <p class="a-muted">被隐藏的内容可以提交申诉。<RouterLink to="/guidelines" data-test="moderated-guidelines-link">社区规范</RouterLink></p>
      </div>
      <PButton variant="ghost" size="sm" label="返回通知" @click="router.push('/inbox')" />
    </div>

    <p v-if="error" class="a-muted" role="alert" data-test="moderated-error">{{ error }}</p>
    <p v-if="feedback" class="a-muted" role="status">{{ feedback }}</p>
    <PEmpty v-if="!loading && !error && !items.length" title="没有被处置的内容" align="center" data-test="moderated-empty" />

    <ul v-else class="moderated-list">
      <li v-for="item in items" :key="`${item.kind}-${item.target_id}`" class="moderated-item" :data-test="`moderated-${item.target_id}`">
        <header>
          <span class="moderated-badge">{{ MODERATION_KIND_LABELS[item.kind] ?? item.kind }}</span>
          <strong v-if="item.title">{{ item.title }}</strong>
        </header>
        <p v-if="item.excerpt" class="moderated-excerpt">{{ item.excerpt }}</p>
        <p v-if="appealStatusLabel(item.appeal?.status)" class="a-muted" :data-test="`moderated-status-${item.target_id}`">
          {{ appealStatusLabel(item.appeal?.status) }}<template v-if="item.appeal?.review_note">：{{ item.appeal.review_note }}</template>
        </p>
        <PButton
          v-if="canAppeal(item)"
          size="sm"
          variant="secondary"
          :data-test="`moderated-appeal-${item.target_id}`"
          @click="openAppeal(item)"
        >
          申诉
        </PButton>
      </li>
    </ul>

    <PModal v-model="dialogOpen" title="提交申诉" size="sm">
      <PTextarea v-model="body" label="申诉理由" placeholder="说明为什么这条内容不应被隐藏" :rows="5" :maxlength="2000" :disabled="submitting" />
      <p v-if="dialogError" class="a-muted" role="alert" data-test="appeal-error">{{ dialogError }}</p>
      <template #footer>
        <PButton variant="secondary" :disabled="submitting" @click="dialogOpen = false">取消</PButton>
        <PButton data-test="appeal-submit" :loading="submitting" :disabled="!body.trim()" @click="submit">提交申诉</PButton>
      </template>
    </PModal>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

import { apiRequestResult } from '@/api/client'
import PButton from '@/components/ui/PButton.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PModal from '@/components/ui/PModal.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import { useApi } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'
import { MODERATION_KIND_LABELS, appealStatusLabel, canAppeal, type ModeratedItem } from '@/utils/moderationQueue'

const api = useApi()
const router = useRouter()
const authStore = useAuthStore()

const items = ref<ModeratedItem[]>([])
const loading = ref(false)
const error = ref('')
const feedback = ref('')
const dialogOpen = ref(false)
const dialogError = ref('')
const submitting = ref(false)
const body = ref('')
const target = ref<ModeratedItem | null>(null)

const headers = (): Record<string, string> => (authStore.token ? { Authorization: `Bearer ${authStore.token}` } : {})

async function load() {
  loading.value = true
  error.value = ''
  try {
    const res = await apiRequestResult<{ data?: { items?: ModeratedItem[] } }>(api.moderation.moderated, { headers: headers() })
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

function openAppeal(item: ModeratedItem) {
  target.value = item
  body.value = ''
  dialogError.value = ''
  dialogOpen.value = true
}

async function submit() {
  if (!target.value || submitting.value || !body.value.trim()) return
  submitting.value = true
  dialogError.value = ''
  try {
    const res = await apiRequestResult(api.moderation.appeals, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers() },
      body: JSON.stringify({ kind: target.value.kind, target_id: target.value.target_id, body: body.value.trim() }),
    })
    if (!res.ok) {
      dialogError.value = res.status === 409 ? '已经提交过申诉，请等待处理' : '提交失败，请重试'
      return
    }
    dialogOpen.value = false
    feedback.value = '申诉已提交'
    await load()
  } catch {
    dialogError.value = '提交失败，请重试'
  } finally {
    submitting.value = false
  }
}

onMounted(() => { void load() })
</script>

<style scoped>
.moderated-list { display: grid; margin: 0; padding: 0; list-style: none; }
.moderated-item { display: grid; gap: 0.5rem; padding: 1rem 0; border-bottom: 1px solid var(--a-color-border-soft); }
.moderated-item header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.5rem; }
.moderated-badge { padding: 0 0.5rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); font-size: var(--a-text-xs); }
.moderated-excerpt { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.moderated-item :deep(.p-button) { justify-self: start; }
</style>
