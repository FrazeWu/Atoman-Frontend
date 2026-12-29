<template>
  <section v-if="visible" class="access-tokens" data-test="access-tokens">
    <div class="settings-block">
      <div class="settings-block__copy">
        <strong>访问令牌</strong>
        <small>给第三方工具使用，可随时撤销。</small>
      </div>

      <div class="settings-block__control settings-block__control--form">
        <p v-if="loading" class="access-tokens__state" role="status">正在加载...</p>
        <div v-else-if="loadError" class="access-tokens__state access-tokens__state--error" role="alert">
          <span>{{ loadError }}</span>
          <PButton type="button" variant="secondary" size="sm" @click="load">重试</PButton>
        </div>
        <template v-else>
          <p v-if="!tokens.length" class="access-tokens__state a-muted text-sm" data-test="access-tokens-empty">还没有令牌</p>
          <ul v-else class="access-tokens__list" data-test="access-tokens-list">
            <li v-for="item in tokens" :key="item.id" class="access-tokens__item" data-test="access-token-item">
              <div class="access-tokens__info">
                <strong>{{ item.name }}</strong>
                <code class="access-tokens__prefix">{{ item.tokenPrefix }}…</code>
                <small>{{ scopeText(item.scopes) }}</small>
                <small class="a-muted">{{ usageText(item) }} · {{ formatDate(item.expiresAt) }} 到期</small>
              </div>
              <PButton type="button" variant="danger" size="sm" data-test="access-token-revoke" @click="requestRevoke(item)">撤销</PButton>
            </li>
          </ul>
          <PButton type="button" variant="secondary" size="sm" data-test="access-tokens-create" @click="openCreate">创建令牌</PButton>
        </template>
      </div>
    </div>

    <PSheet
      v-if="createOpen"
      :show="createOpen"
      :title="createdToken ? '令牌已创建' : '创建令牌'"
      side="right"
      mode="partial"
      partial-width="var(--a-comment-sheet-width)"
      close-type="header"
      @close="closeCreate"
    >
      <div v-if="createdToken" class="access-tokens__form" data-test="access-token-created">
        <p class="access-tokens__once">只显示这一次，请立即复制。</p>
        <code class="access-tokens__value" data-test="access-token-value">{{ createdToken }}</code>
        <div class="access-tokens__actions">
          <PButton type="button" variant="primary" size="md" data-test="access-token-copy" @click="copyToken">复制</PButton>
          <PButton type="button" variant="secondary" size="md" data-test="access-token-done" @click="closeCreate">完成</PButton>
          <span v-if="copyNotice" class="access-tokens__message" :class="{ 'access-tokens__message--error': copyFailed }" :role="copyFailed ? 'alert' : 'status'" data-test="access-token-copy-notice">{{ copyNotice }}</span>
        </div>
      </div>

      <form v-else class="access-tokens__form" data-test="access-token-form" @submit.prevent="submitCreate">
        <PInput v-model="form.name" label="名称" placeholder="例如：浏览器扩展" maxlength="64" data-test="access-token-name" />

        <fieldset class="access-tokens__fieldset">
          <legend>可以做什么</legend>
          <PCheckbox
            v-for="scope in scopeOptions"
            :key="scope"
            :model-value="form.scopes.includes(scope)"
            :label="scopeLabel(scope)"
            :data-test="`access-token-scope-${scope}`"
            @update:model-value="toggleScope(scope, $event)"
          />
        </fieldset>

        <div class="access-tokens__fieldset">
          <span class="access-tokens__legend">有效期</span>
          <PSegmentedControl v-model="form.expiresInDays" :options="expiryOptions" />
        </div>

        <PInput v-model="form.password" label="当前密码" type="password" placeholder="输入当前账号密码" autocomplete="current-password" data-test="access-token-password" />

        <div class="access-tokens__actions">
          <PButton type="submit" variant="primary" size="md" :disabled="!canSubmit" :loading="creating" loading-text="创建中..." data-test="access-token-submit">创建</PButton>
          <span v-if="createError" class="access-tokens__message access-tokens__message--error" role="alert" data-test="access-token-error">{{ createError }}</span>
        </div>
      </form>
    </PSheet>

    <PConfirm
      :show="pendingRevoke !== null"
      title="撤销令牌"
      :message="pendingRevoke ? `撤销「${pendingRevoke.name}」后，使用它的工具会立即失去访问。` : ''"
      confirm-text="撤销"
      cancel-text="取消"
      danger
      side="right"
      :loading="revoking"
      :error="revokeError"
      @confirm="confirmRevoke"
      @cancel="cancelRevoke"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { getActivePinia } from 'pinia'

import {
  createAccessToken,
  listAccessTokens,
  revokeAccessToken,
  type AccessToken,
  type AccessTokenExpiryDays,
} from '@/api/auth/tokens'
import PButton from '@/components/ui/PButton.vue'
import PCheckbox from '@/components/ui/PCheckbox.vue'
import PConfirm from '@/components/ui/PConfirm.vue'
import PInput from '@/components/ui/PInput.vue'
import PSegmentedControl from '@/components/ui/PSegmentedControl.vue'
import PSheet from '@/components/ui/PSheet.vue'
import { useApiUrl } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'

const SCOPE_LABELS: Record<string, string> = {
  'feed:read': '读取订阅',
  'feed:write': '管理订阅',
  'readlater:write': '稍后阅读',
  'clip:write': '保存摘录',
  'clip:read': '读取摘录',
  'content:read': '阅读进度',
}

const expiryOptions: Array<{ label: string; value: AccessTokenExpiryDays }> = [
  { label: '30 天', value: 30 },
  { label: '90 天', value: 90 },
  { label: '365 天', value: 365 },
]

const base = useApiUrl()
// 没有 pinia 的环境（例如只渲染外壳的单元测试）不发请求。
const authStore = getActivePinia() ? useAuthStore() : null

const visible = ref(false)
const loading = ref(true)
const loadError = ref('')
const tokens = ref<AccessToken[]>([])
const availableScopes = ref<string[]>([])

const createOpen = ref(false)
const creating = ref(false)
const createError = ref('')
const createdToken = ref('')
const copyNotice = ref('')
const copyFailed = ref(false)
const form = reactive<{ name: string; scopes: string[]; expiresInDays: AccessTokenExpiryDays; password: string }>({
  name: '',
  scopes: [],
  expiresInDays: 90,
  password: '',
})

const pendingRevoke = ref<AccessToken | null>(null)
const revoking = ref(false)
const revokeError = ref('')

// 只展示有中文说明的权限。
const scopeOptions = computed(() => availableScopes.value.filter((scope) => scope in SCOPE_LABELS))
const canSubmit = computed(() => Boolean(form.name.trim() && form.scopes.length && form.password) && !creating.value)

const scopeLabel = (scope: string) => SCOPE_LABELS[scope] ?? scope
const scopeText = (scopes: string[]) => scopes.map(scopeLabel).join('、') || '无权限'

function formatDate(iso: string) {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString('zh-CN')
}

const usageText = (item: AccessToken) => (item.lastUsedAt ? `上次使用 ${formatDate(item.lastUsedAt)}` : '从未使用')

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const outcome = await listAccessTokens(base)
    if (outcome.status === 'ok') {
      tokens.value = outcome.list.tokens
      availableScopes.value = outcome.list.availableScopes
      visible.value = true
    } else if (outcome.status === 'unavailable') {
      visible.value = false
    } else {
      loadError.value = outcome.message
      visible.value = true
    }
  } catch {
    // 首次加载失败时不显示这块，避免出现无法操作的入口。
    if (!visible.value) return
    loadError.value = '无法加载访问令牌'
  } finally {
    loading.value = false
  }
}

function resetForm() {
  form.name = ''
  form.scopes = []
  form.expiresInDays = 90
  form.password = ''
  createError.value = ''
  createdToken.value = ''
  copyNotice.value = ''
  copyFailed.value = false
}

function openCreate() {
  resetForm()
  createOpen.value = true
}

function closeCreate() {
  if (creating.value) return
  createOpen.value = false
  resetForm()
}

function toggleScope(scope: string, checked: boolean) {
  form.scopes = checked ? [...new Set([...form.scopes, scope])] : form.scopes.filter((value) => value !== scope)
}

async function submitCreate() {
  if (!canSubmit.value) return
  creating.value = true
  createError.value = ''
  try {
    const outcome = await createAccessToken(base, {
      name: form.name.trim(),
      scopes: form.scopes,
      expiresInDays: form.expiresInDays,
      password: form.password,
    })
    if (outcome.status === 'ok') {
      form.password = ''
      createdToken.value = outcome.token
      tokens.value = [outcome.item, ...tokens.value.filter((item) => item.id !== outcome.item.id)]
      return
    }
    createError.value = outcome.status === 'error' ? outcome.message : '暂时无法创建，请稍后重试'
  } catch {
    createError.value = '创建失败，请稍后重试'
  } finally {
    creating.value = false
  }
}

async function copyToken() {
  if (!createdToken.value) return
  try {
    await navigator.clipboard.writeText(createdToken.value)
    copyNotice.value = '已复制。'
    copyFailed.value = false
  } catch {
    copyNotice.value = '无法复制，请手动选中后复制。'
    copyFailed.value = true
  }
}

function requestRevoke(item: AccessToken) {
  if (revoking.value) return
  revokeError.value = ''
  pendingRevoke.value = item
}

function cancelRevoke() {
  if (revoking.value) return
  pendingRevoke.value = null
  revokeError.value = ''
}

async function confirmRevoke() {
  const target = pendingRevoke.value
  if (!target || revoking.value) return
  revoking.value = true
  revokeError.value = ''
  try {
    const outcome = await revokeAccessToken(base, target.id)
    if (outcome.status === 'ok') {
      tokens.value = tokens.value.filter((item) => item.id !== target.id)
      pendingRevoke.value = null
      return
    }
    revokeError.value = outcome.status === 'error' ? outcome.message : '撤销失败，请稍后重试'
  } catch {
    revokeError.value = '撤销失败，请稍后重试'
  } finally {
    revoking.value = false
  }
}

onMounted(() => {
  if (!authStore?.isAuthenticated) {
    loading.value = false
    return
  }
  void load()
})
</script>

<style scoped>
.access-tokens .settings-block__control--form {
  justify-items: end;
}

.access-tokens .settings-block__control--form > .access-tokens__list,
.access-tokens .settings-block__control--form > .access-tokens__state {
  width: 100%;
}

.access-tokens__state {
  display: flex;
  min-height: 2.75rem;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin: 0;
}

.access-tokens__state--error,
.access-tokens__message--error {
  color: var(--a-color-danger);
}

.access-tokens__list {
  display: grid;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.access-tokens__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.6rem 0.8rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
}

.access-tokens__info {
  display: grid;
  gap: 0.15rem;
  min-width: 0;
}

.access-tokens__info small {
  overflow-wrap: anywhere;
}

.access-tokens__prefix {
  font-size: 0.8rem;
  color: var(--a-color-text-secondary);
}

.access-tokens__form {
  display: grid;
  gap: 0.85rem;
}

.access-tokens__fieldset {
  display: grid;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  border: 0;
}

.access-tokens__fieldset legend,
.access-tokens__legend {
  margin-bottom: 0.25rem;
  font-size: 0.85rem;
  color: var(--a-color-text-secondary);
}

.access-tokens__once {
  margin: 0;
  font-weight: 600;
}

.access-tokens__value {
  display: block;
  padding: 0.6rem 0.8rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  font-size: 0.85rem;
  overflow-wrap: anywhere;
  user-select: all;
}

.access-tokens__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}

.access-tokens__message {
  font-size: 0.85rem;
  color: var(--a-color-text-secondary);
}

@media (max-width: 768px) {
  .access-tokens .settings-block__control--form {
    justify-items: stretch;
  }
}
</style>
