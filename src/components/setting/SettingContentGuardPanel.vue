<template>
  <section class="guard-rules" data-test="content-guard-rules">
    <form class="guard-rules__form" @submit.prevent="create">
      <PInput v-model="pattern" id="guard-pattern" label="关键词" placeholder="输入关键词或正则" />
      <PSegmentedControl v-model="matchType" :options="matchOptions" aria-label="匹配方式" />
      <PSegmentedControl v-model="level" :options="levelOptions" aria-label="处理方式" />
      <PSelect v-model="scope" label="范围" :options="scopeOptions" />
      <PButton type="submit" size="sm" :disabled="!pattern.trim() || saving" :loading="saving" data-test="guard-create">添加</PButton>
    </form>
    <p v-if="error" class="guard-rules__error" role="alert">{{ error }}</p>

    <div v-if="!rules.length" class="guard-rules__state">{{ loading ? '正在加载...' : '暂无规则' }}</div>
    <ul v-else class="guard-rules__list">
      <li v-for="rule in rules" :key="rule.id" class="guard-rules__item" :data-test="`guard-rule-${rule.id}`">
        <code class="guard-rules__pattern">{{ rule.pattern }}</code>
        <span class="guard-rules__badge">{{ GUARD_LEVEL_LABELS[rule.level] ?? rule.level }}</span>
        <span class="guard-rules__badge">{{ rule.match_type === 'regex' ? '正则' : '关键词' }}</span>
        <span class="guard-rules__badge">{{ GUARD_SCOPE_LABELS[rule.scope] ?? rule.scope }}</span>
        <span class="guard-rules__meta">命中 {{ rule.hit_count }} 次</span>
        <span class="guard-rules__actions">
          <PButton size="sm" variant="secondary" :disabled="!!busyId" :data-test="`guard-toggle-${rule.id}`" @click="toggle(rule)">
            {{ rule.enabled ? '停用' : '启用' }}
          </PButton>
          <PButton size="sm" variant="secondary" :disabled="!!busyId" :data-test="`guard-delete-${rule.id}`" @click="remove(rule)">删除</PButton>
        </span>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'

import { apiRequestResult } from '@/api/client'
import PButton from '@/components/ui/PButton.vue'
import PInput from '@/components/ui/PInput.vue'
import PSegmentedControl from '@/components/ui/PSegmentedControl.vue'
import PSelect from '@/components/ui/PSelect.vue'
import { useApi } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'
import { GUARD_LEVEL_LABELS, GUARD_SCOPE_LABELS, type ContentGuardRule } from '@/utils/moderationQueue'

const api = useApi()
const authStore = useAuthStore()
const rules = ref<ContentGuardRule[]>([])
const loading = ref(false)
const saving = ref(false)
const busyId = ref('')
const error = ref('')

const pattern = ref('')
const matchType = ref<'literal' | 'regex'>('literal')
const level = ref<'block' | 'review'>('review')
const scope = ref('all')

const matchOptions = [
  { value: 'literal' as const, label: '关键词', 'data-test': 'guard-match-literal' },
  { value: 'regex' as const, label: '正则', 'data-test': 'guard-match-regex' },
]
const levelOptions = [
  { value: 'review' as const, label: '待审', 'data-test': 'guard-level-review' },
  { value: 'block' as const, label: '拦截', 'data-test': 'guard-level-block' },
]
const scopeOptions = Object.entries(GUARD_SCOPE_LABELS).map(([value, label]) => ({ value, label }))

const headers = (): Record<string, string> => (authStore.token ? { Authorization: `Bearer ${authStore.token}` } : {})
const jsonHeaders = () => ({ 'Content-Type': 'application/json', ...headers() })

async function load() {
  loading.value = true
  error.value = ''
  try {
    const res = await apiRequestResult<{ data?: { items?: ContentGuardRule[] } }>(api.admin.contentGuardRules, { headers: headers() })
    if (!res.ok) {
      error.value = '加载失败，请重试'
      return
    }
    rules.value = res.data?.data?.items ?? []
  } catch {
    error.value = '加载失败，请重试'
  } finally {
    loading.value = false
  }
}

async function create() {
  const text = pattern.value.trim()
  if (!text || saving.value) return
  saving.value = true
  error.value = ''
  try {
    const res = await apiRequestResult(api.admin.contentGuardRules, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ pattern: text, match_type: matchType.value, level: level.value, scope: scope.value }),
    })
    if (!res.ok) {
      error.value = matchType.value === 'regex' ? '添加失败，请检查正则是否正确' : '添加失败，请重试'
      return
    }
    pattern.value = ''
    await load()
  } catch {
    error.value = '添加失败，请重试'
  } finally {
    saving.value = false
  }
}

async function toggle(rule: ContentGuardRule) {
  if (busyId.value) return
  busyId.value = rule.id
  error.value = ''
  try {
    const res = await apiRequestResult(api.admin.contentGuardRule(rule.id), {
      method: 'PUT',
      headers: jsonHeaders(),
      body: JSON.stringify({
        pattern: rule.pattern, match_type: rule.match_type, level: rule.level, scope: rule.scope, enabled: !rule.enabled,
      }),
    })
    if (!res.ok) {
      error.value = '操作失败，请重试'
      return
    }
    rule.enabled = !rule.enabled
  } catch {
    error.value = '操作失败，请重试'
  } finally {
    busyId.value = ''
  }
}

async function remove(rule: ContentGuardRule) {
  if (busyId.value) return
  busyId.value = rule.id
  error.value = ''
  try {
    const res = await apiRequestResult(api.admin.contentGuardRule(rule.id), { method: 'DELETE', headers: headers() })
    if (!res.ok) {
      error.value = '删除失败，请重试'
      return
    }
    rules.value = rules.value.filter((entry) => entry.id !== rule.id)
  } catch {
    error.value = '删除失败，请重试'
  } finally {
    busyId.value = ''
  }
}

onMounted(() => { void load() })
</script>

<style scoped>
.guard-rules { display: grid; gap: 1rem; min-width: 0; }
.guard-rules__form { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.75rem; }
.guard-rules__form :deep(.p-field) { flex: 1; min-width: 12rem; }
.guard-rules__list { display: grid; margin: 0; padding: 0; list-style: none; }
.guard-rules__item { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; padding: 0.75rem; border-bottom: 1px solid var(--a-color-border-soft); }
.guard-rules__pattern { overflow-wrap: anywhere; }
.guard-rules__badge { padding: 0 0.5rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); font-size: var(--a-text-xs); }
.guard-rules__meta { color: var(--a-color-text-secondary); font-size: var(--a-text-sm); }
.guard-rules__actions { display: flex; gap: 0.5rem; margin-left: auto; }
.guard-rules__state { padding: 1.25rem 0; color: var(--a-color-text-secondary); text-align: center; }
.guard-rules__error { margin: 0; color: var(--a-color-danger); }
</style>
