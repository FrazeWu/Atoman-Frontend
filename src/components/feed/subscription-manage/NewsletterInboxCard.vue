<template>
  <section v-if="visible" class="newsletter-inbox" data-test="newsletter-inbox" aria-labelledby="newsletter-inbox-title">
    <div class="newsletter-inbox__head">
      <h3 id="newsletter-inbox-title" class="newsletter-inbox__title">邮件订阅</h3>
      <p class="newsletter-inbox__hint a-muted">用这个地址订阅邮件简报，新一期会出现在订阅流。</p>
    </div>

    <div v-if="address" class="newsletter-inbox__row">
      <code class="newsletter-inbox__address" data-test="newsletter-inbox-address">{{ address }}</code>
      <div class="newsletter-inbox__actions">
        <PButton
          size="sm"
          variant="secondary"
          label="复制"
          data-test="newsletter-inbox-copy"
          :disabled="busy"
          @click="copyAddress"
        />
        <PButton
          size="sm"
          variant="secondary"
          label="更换地址"
          data-test="newsletter-inbox-reset"
          :disabled="busy"
          @click="confirmingReset = true"
        />
      </div>
    </div>
    <PButton
      v-else
      size="sm"
      variant="primary"
      label="获取地址"
      data-test="newsletter-inbox-create"
      :loading="busy"
      :disabled="busy || loading"
      @click="createAddress"
    />

    <ul v-if="senders.length" class="newsletter-inbox__senders" data-test="newsletter-inbox-senders">
      <li v-for="sender in senders" :key="sender.sourceId" class="newsletter-inbox__sender">
        <span class="newsletter-inbox__sender-title">{{ sender.title }}</span>
        <a
          v-if="sender.unsubscribeURL"
          class="newsletter-inbox__unsubscribe"
          :href="sender.unsubscribeURL"
          target="_blank"
          rel="noopener noreferrer"
          data-test="newsletter-inbox-unsubscribe"
        >在发件方退订</a>
      </li>
    </ul>

    <p v-if="notice" class="newsletter-inbox__notice" role="status" data-test="newsletter-inbox-notice">{{ notice }}</p>
    <p v-if="error" class="newsletter-inbox__error" role="alert" data-test="newsletter-inbox-error">{{ error }}</p>
  </section>

  <PConfirm
    :show="confirmingReset"
    title="更换地址？"
    message="旧地址会停止接收，需要用新地址重新订阅。"
    confirm-text="更换"
    danger
    above-player
    side="right"
    :loading="busy"
    @confirm="resetAddress"
    @cancel="confirmingReset = false"
  />
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { getActivePinia } from 'pinia'

import PButton from '@/components/ui/PButton.vue'
import PConfirm from '@/components/ui/PConfirm.vue'
import {
  createNewsletterInbox,
  loadNewsletterInbox,
  resetNewsletterInbox,
  type NewsletterInboxOutcome,
  type NewsletterSender,
} from '@/api/feed/newsletter'
import { useApi } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'

const api = useApi()
// 没有 pinia 的环境（例如只渲染外壳的单元测试）不发请求。
const authStore = getActivePinia() ? useAuthStore() : null

const visible = ref(false)
const loading = ref(true)
const busy = ref(false)
const address = ref<string | null>(null)
const senders = ref<NewsletterSender[]>([])
const notice = ref('')
const error = ref('')
const confirmingReset = ref(false)

const failureText = (outcome: NewsletterInboxOutcome) =>
  outcome.status === 'limit' ? '今天更换次数已用完，明天再试。' : '操作失败，请稍后重试。'

const apply = (outcome: NewsletterInboxOutcome): boolean => {
  if (outcome.status === 'ok') {
    address.value = outcome.address
    if (outcome.senders) senders.value = outcome.senders
    error.value = ''
    return true
  }
  // 功能未启用时整块不显示。
  if (outcome.status === 'unavailable') {
    visible.value = false
    return false
  }
  error.value = failureText(outcome)
  return false
}

const run = async (action: () => Promise<NewsletterInboxOutcome>): Promise<boolean> => {
  busy.value = true
  notice.value = ''
  try {
    return apply(await action())
  } catch {
    error.value = '操作失败，请稍后重试。'
    return false
  } finally {
    busy.value = false
  }
}

const createAddress = () => run(() => createNewsletterInbox(api.url, authStore?.token))

const resetAddress = async () => {
  const ok = await run(() => resetNewsletterInbox(api.url, authStore?.token))
  confirmingReset.value = false
  if (ok) notice.value = '已更换地址。'
}

const copyAddress = async () => {
  if (!address.value) return
  try {
    await navigator.clipboard.writeText(address.value)
    notice.value = '已复制。'
    error.value = ''
  } catch {
    error.value = '无法复制，请手动选中地址。'
  }
}

onMounted(async () => {
  if (!authStore?.isAuthenticated) {
    loading.value = false
    return
  }
  try {
    const outcome = await loadNewsletterInbox(api.url, authStore.token)
    visible.value = outcome.status !== 'unavailable'
    apply(outcome)
  } catch {
    visible.value = false
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.newsletter-inbox {
  display: grid;
  gap: 0.75rem;
  padding: 1rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: var(--a-color-surface);
}

.newsletter-inbox__head {
  display: grid;
  gap: 0.25rem;
}

.newsletter-inbox__title {
  margin: 0;
  font-size: 0.95rem;
  font-weight: 600;
}

.newsletter-inbox__hint {
  margin: 0;
  font-size: 0.82rem;
}

.newsletter-inbox__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
}

.newsletter-inbox__address {
  flex: 1 1 14rem;
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: 0.88rem;
  user-select: all;
}

.newsletter-inbox__actions {
  display: flex;
  gap: 0.5rem;
}

.newsletter-inbox__senders {
  display: grid;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.newsletter-inbox__sender {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.85rem;
}

.newsletter-inbox__sender-title {
  min-width: 0;
  overflow-wrap: anywhere;
}

.newsletter-inbox__unsubscribe {
  flex: none;
  color: var(--a-color-muted);
  font-size: 0.82rem;
}

.newsletter-inbox__notice,
.newsletter-inbox__error {
  margin: 0;
  font-size: 0.82rem;
  font-weight: 500;
}

.newsletter-inbox__notice {
  color: var(--a-color-success);
}

.newsletter-inbox__error {
  color: var(--a-color-danger);
}
</style>
