<template>
  <section class="notification-settings-panel">
    <div class="notification-settings__header">
      <div class="settings-block__copy">
        <strong>通知偏好</strong>
        <small>控制哪些互动事件会出现在通知中心。</small>
      </div>
      <PButton to="/inbox" variant="secondary" size="md">打开通知详情</PButton>
    </div>
    <div v-if="loading" class="notification-settings__state" role="status">正在加载通知偏好...</div>
    <div v-else-if="loadError" class="notification-settings__state notification-settings__state--error" role="alert">
      <span>{{ loadError }}</span>
      <PButton
        data-test="notification-settings-retry"
        variant="secondary"
        size="sm"
        type="button"
        @click="load"
      >
        重试
      </PButton>
    </div>
    <template v-else>
      <div class="notification-settings__list">
        <div v-for="group in preferenceGroups" :key="group.key" class="settings-block">
          <div class="settings-block__copy">
            <strong>{{ group.label }}</strong>
            <small>{{ group.description }}</small>
          </div>
          <div class="settings-block__control">
            <label class="notification-switch" :class="{ 'notification-switch--disabled': savingKey !== null }">
              <input
                :data-test="`notification-${group.key}`"
                v-model="preferences[group.key]"
                type="checkbox"
                class="notification-switch__input"
                role="switch"
                :aria-checked="preferences[group.key]"
                :aria-label="`${preferences[group.key] ? '关闭' : '开启'}${group.label}`"
                :disabled="savingKey !== null"
                @change="savePreference(group.key)"
              />
              <span class="notification-switch__track" aria-hidden="true">
                <span class="notification-switch__thumb" />
              </span>
              <span :data-test="`notification-${group.key}-state`" class="notification-switch__state">
                {{ preferences[group.key] ? '开启' : '关闭' }}
              </span>
            </label>
            <PActionFeedback
              v-if="saveErrorKey === group.key"
              class="notification-settings__error"
              :message="saveError"
            />
          </div>
        </div>
      </div>
      <p class="notification-settings__note">账号安全和关键权限变化始终通知你，无法关闭。</p>
      <p v-if="savedLabel" class="notification-settings__saved" role="status">{{ savedLabel }}已保存</p>

      <div class="notification-settings__section">
        <div class="settings-block">
          <div class="settings-block__copy">
            <strong>浏览器推送</strong>
            <small v-if="!pushSupported">当前浏览器不支持推送通知。</small>
            <small v-else-if="!pushEnabled">浏览器推送当前尚未开放。</small>
            <small v-else-if="pushPermission === 'denied'">浏览器已禁止通知权限，请在浏览器设置中开启。</small>
            <small v-else>关闭页面后也可收到新回复、提及与公告提醒。</small>
          </div>
          <div class="settings-block__control notification-delivery__controls">
            <PButton
              v-if="pushSubscribed && pushEnabled && pushSupported"
              data-test="notification-push-test"
              variant="secondary"
              size="sm"
              type="button"
              :disabled="pushBusy"
              @click="sendTestPush"
            >
              发送测试
            </PButton>
            <label
              class="notification-switch"
              :class="{ 'notification-switch--disabled': pushBusy || !pushSupported || !pushEnabled || pushPermission === 'denied' }"
            >
              <input
                data-test="notification-push-toggle"
                :checked="pushSubscribed"
                type="checkbox"
                class="notification-switch__input"
                role="switch"
                :aria-checked="pushSubscribed"
                :aria-label="pushSubscribed ? '关闭浏览器推送' : '开启浏览器推送'"
                :disabled="pushBusy || !pushSupported || !pushEnabled || pushPermission === 'denied'"
                @change="togglePushSubscription"
              />
              <span class="notification-switch__track" aria-hidden="true">
                <span class="notification-switch__thumb" />
              </span>
              <span data-test="notification-push-state" class="notification-switch__state">
                {{ !pushEnabled || !pushSupported ? '不可用' : (pushSubscribed ? '开启' : '关闭') }}
              </span>
            </label>
          </div>
        </div>
        <PActionFeedback v-if="pushError" class="notification-settings__error" :message="pushError" />
        <p v-if="pushNotice" class="notification-settings__saved" role="status">{{ pushNotice }}</p>

        <div class="settings-block">
          <div class="settings-block__copy">
            <strong>邮件摘要</strong>
            <small v-if="digestEmailConfigured">将未读通知与订阅更新汇总发送到账户邮箱。</small>
            <small v-else>邮件摘要当前尚未开放。</small>
          </div>
          <div class="settings-block__control">
            <select
              data-test="notification-digest-select"
              class="notification-digest-select"
              :value="digestFrequency"
              aria-label="邮件摘要频率"
              :disabled="digestSaving || !digestEmailConfigured"
              @change="onDigestChange"
            >
              <option value="off">关闭</option>
              <option value="daily">每日摘要</option>
              <option value="weekly">每周摘要</option>
            </select>
          </div>
        </div>
        <PActionFeedback v-if="digestError" class="notification-settings__error" :message="digestError" />
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'

import { apiRequestResult } from '@/api/client'
import PButton from '@/components/ui/PButton.vue'
import PActionFeedback from '@/components/ui/PActionFeedback.vue'
import { useApi } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'
import { errorMessage } from '@/utils/logger'
import type { NotificationCategory, NotificationPreference } from '@/types'

const api = useApi()
const authStore = useAuthStore()

type PreferenceGroup = {
  key: 'like' | 'interaction' | 'mention' | 'reply' | 'collaboration'
  label: string
  description: string
  category: NotificationCategory
  eventTypes: string[]
}

const preferenceGroups: PreferenceGroup[] = [
  { key: 'like', label: '点赞提醒', description: '有人点赞你的评论或话题时通知你。', category: 'like', eventTypes: ['comment_like', 'forum_like'] },
  { key: 'interaction', label: '互动提醒', description: '订阅、标记、话题状态或辩题结论变化，以及你的证据被质询时通知你。', category: 'interaction', eventTypes: ['comment_marked', 'forum_follow', 'forum_solved', 'debate_challenge', 'debate_conclusion'] },
  { key: 'mention', label: '提及提醒', description: '有人在评论或话题中提到你时通知你。', category: 'mention', eventTypes: ['comment_mention'] },
  { key: 'reply', label: '回复提醒', description: '有人回复你的评论或话题，或你关注的辩题有新论点时通知你。', category: 'reply', eventTypes: ['comment_reply', 'forum_reply', 'forum_topic_comment', 'debate_entry'] },
  { key: 'collaboration', label: '协作提醒', description: '收到协作邀请或任务变更时通知你。', category: 'collaboration', eventTypes: ['collaboration.required'] },
]

const preferences = reactive<Record<PreferenceGroup['key'], boolean>>({
  like: true,
  interaction: true,
  mention: true,
  reply: true,
  collaboration: true,
})
const loading = ref(true)
const loadError = ref('')
const saveError = ref('')
const saveErrorKey = ref<PreferenceGroup['key'] | null>(null)
const savingKey = ref<PreferenceGroup['key'] | null>(null)
const savedLabel = ref('')

type DigestFrequency = 'off' | 'daily' | 'weekly'
const pushSupported = ref(typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)
const pushEnabled = ref(false)
const pushPublicKey = ref('')
const pushSubscribed = ref(false)
const pushPermission = ref<NotificationPermission>(
  typeof Notification !== 'undefined' ? Notification.permission : 'default',
)
const pushBusy = ref(false)
const pushError = ref('')
const pushNotice = ref('')
const digestFrequency = ref<DigestFrequency>('off')
const digestEmailConfigured = ref(false)
const digestSaving = ref(false)
const digestError = ref('')

function urlBase64ToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64Url.length % 4)) % 4)
  const base64 = (base64Url + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const buffer = new ArrayBuffer(rawData.length)
  const output = new Uint8Array(buffer)
  for (let i = 0; i < rawData.length; i += 1) {
    output[i] = rawData.charCodeAt(i)
  }
  return output
}

async function loadDeliverySettings() {
  try {
    const [pushRes, digestRes] = await Promise.all([
      apiRequestResult(api.notifications.pushConfig, { headers: authHeaders() }),
      apiRequestResult(api.notifications.digestPreference, { headers: authHeaders() }),
    ])
    if (pushRes.ok && pushRes.data && typeof pushRes.data === 'object') {
      const payload = (pushRes.data as { data?: { enabled?: boolean; public_key?: string } }).data
      pushEnabled.value = Boolean(payload?.enabled && payload?.public_key)
      pushPublicKey.value = payload?.public_key || ''
      if (pushSupported.value && pushEnabled.value) {
        const reg = await navigator.serviceWorker.getRegistration('/sw.js')
        const existing = reg ? await reg.pushManager.getSubscription() : null
        pushSubscribed.value = Boolean(existing)
      }
    }
    if (digestRes.ok && digestRes.data && typeof digestRes.data === 'object') {
      const payload = (digestRes.data as { data?: { frequency?: DigestFrequency; email_configured?: boolean } }).data
      if (payload?.frequency === 'daily' || payload?.frequency === 'weekly' || payload?.frequency === 'off') {
        digestFrequency.value = payload.frequency
      }
      digestEmailConfigured.value = Boolean(payload?.email_configured)
    }
  } catch {
    // Keep core in-app notification preferences usable if optional delivery metadata fails.
  }
}

async function togglePushSubscription(event: Event) {
  const input = event.target as HTMLInputElement
  const wantEnabled = input.checked
  pushError.value = ''
  pushNotice.value = ''
  if (!pushSupported.value || !pushEnabled.value) {
    input.checked = pushSubscribed.value
    return
  }
  pushBusy.value = true
  try {
    if (wantEnabled) {
      const permission = await Notification.requestPermission()
      pushPermission.value = permission
      if (permission !== 'granted') {
        input.checked = false
        pushSubscribed.value = false
        pushError.value = '未获得浏览器通知权限，请在浏览器设置中允许后再试。'
        return
      }
      const reg = await navigator.serviceWorker.register('/sw.js')
      await navigator.serviceWorker.ready
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(pushPublicKey.value),
      })
      const json = sub.toJSON()
      const res = await apiRequestResult(api.notifications.pushSubscriptions, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          endpoint: sub.endpoint,
          keys: {
            p256dh: json.keys?.p256dh || '',
            auth: json.keys?.auth || '',
          },
          user_agent: navigator.userAgent.slice(0, 240),
        }),
      })
      if (!res.ok) {
        await sub.unsubscribe().catch(() => undefined)
        throw new Error('开启浏览器推送失败，请稍后重试')
      }
      pushSubscribed.value = true
      pushNotice.value = '浏览器推送已开启'
    } else {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js')
      const sub = reg ? await reg.pushManager.getSubscription() : null
      if (sub) {
        await apiRequestResult(api.notifications.pushSubscriptions, {
          method: 'DELETE',
          headers: authHeaders(),
          body: JSON.stringify({ endpoint: sub.endpoint }),
        }).catch(() => undefined)
        await sub.unsubscribe().catch(() => undefined)
      }
      pushSubscribed.value = false
      pushNotice.value = '浏览器推送已关闭'
    }
  } catch (cause) {
    input.checked = pushSubscribed.value
    pushError.value = errorMessage(cause, '更新浏览器推送设置失败，请稍后重试')
  } finally {
    pushBusy.value = false
  }
}

async function sendTestPush() {
  if (pushBusy.value) return
  pushBusy.value = true
  pushError.value = ''
  pushNotice.value = ''
  try {
    const res = await apiRequestResult(api.notifications.pushTest, {
      method: 'POST',
      headers: authHeaders(),
    })
    if (!res.ok) throw new Error('测试推送发送失败，请稍后再试')
    pushNotice.value = '测试通知已发送'
  } catch (cause) {
    pushError.value = errorMessage(cause, '测试推送发送失败，请稍后再试')
  } finally {
    pushBusy.value = false
  }
}

async function onDigestChange(event: Event) {
  const select = event.target as HTMLSelectElement
  const next = select.value as DigestFrequency
  const prev = digestFrequency.value
  digestError.value = ''
  savedLabel.value = ''
  digestSaving.value = true
  try {
    const res = await apiRequestResult(api.notifications.digestPreference, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ frequency: next }),
    })
    if (!res.ok) throw new Error('邮件摘要设置保存失败，请重试')
    digestFrequency.value = next
    savedLabel.value = '邮件摘要设置'
  } catch (cause) {
    select.value = prev
    digestFrequency.value = prev
    digestError.value = errorMessage(cause, '邮件摘要设置保存失败，请重试')
  } finally {
    digestSaving.value = false
  }
}

function authHeaders() {
  return { Authorization: `Bearer ${authStore.token}`, 'Content-Type': 'application/json' }
}

function responseItems(value: unknown): NotificationPreference[] {
  if (!value || typeof value !== 'object') return []
  const payload = value as { data?: unknown }
  const items = Array.isArray(payload.data) ? payload.data : value
  return Array.isArray(items) ? items as NotificationPreference[] : []
}

function groupFor(key: PreferenceGroup['key']) {
  return preferenceGroups.find((group) => group.key === key) as PreferenceGroup
}

async function load() {
  loading.value = true
  loadError.value = ''
  saveError.value = ''
  saveErrorKey.value = null
  savedLabel.value = ''
  try {
    const response = await apiRequestResult(api.notifications.preferences, { headers: authHeaders() })
    if (!response.ok) throw new Error('通知偏好加载失败，请重试')
    const byType = new Map(responseItems(response.data).map((item) => [item.event_type, item.enabled]))
    for (const group of preferenceGroups) {
      preferences[group.key] = group.eventTypes.every((eventType) => byType.get(eventType) !== false)
    }
    void loadDeliverySettings()
  } catch (cause) {
    loadError.value = errorMessage(cause, '通知偏好加载失败，请重试')
  } finally {
    loading.value = false
  }
}

async function savePreference(key: PreferenceGroup['key']) {
  if (savingKey.value) return
  const group = groupFor(key)
  const nextValue = preferences[key]
  savingKey.value = key
  savedLabel.value = ''
  saveError.value = ''
  saveErrorKey.value = null
  try {
    const items = preferenceGroups.flatMap((item) => item.eventTypes.map((eventType) => ({
      category: item.category,
      event_type: eventType,
      enabled: item.key === key ? nextValue : preferences[item.key],
    })))
    const response = await apiRequestResult(api.notifications.preferences, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ items }),
    })
    if (!response.ok) throw new Error('通知偏好保存失败，请重试')
    savedLabel.value = group.label
  } catch (cause) {
    preferences[key] = !nextValue
    saveError.value = errorMessage(cause, '通知偏好保存失败，请重试')
    saveErrorKey.value = key
  } finally {
    savingKey.value = null
  }
}

onMounted(load)
</script>

<style scoped>
.notification-settings-panel {
  display: grid;
  gap: 0.75rem;
}

.notification-settings__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--a-color-border-soft);
}

.notification-settings__list {
  display: grid;
  gap: 0;
}

.notification-switch {
  display: inline-flex;
  min-height: 2.75rem;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
}

.notification-switch--disabled {
  cursor: wait;
  opacity: 0.65;
}

.notification-switch__input {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

.notification-switch__track {
  position: relative;
  display: inline-flex;
  width: 2.75rem;
  height: 1.5rem;
  align-items: center;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface-muted);
  transition: background 0.15s ease, border-color 0.15s ease;
}

.notification-switch__thumb {
  width: 1.1rem;
  height: 1.1rem;
  margin-left: 0.15rem;
  border-radius: var(--a-radius-control);
  background: var(--a-color-text-secondary);
  box-shadow: none;
  transition: transform 0.15s ease, background 0.15s ease;
}

.notification-switch__input:checked + .notification-switch__track {
  border-color: var(--a-color-primary);
  background: var(--a-color-primary);
}

.notification-switch__input:checked + .notification-switch__track .notification-switch__thumb {
  background: var(--a-color-bg);
  transform: translateX(1.2rem);
}

.notification-switch__input:focus-visible + .notification-switch__track {
  outline: 2px solid var(--a-color-primary);
  outline-offset: 2px;
}

.notification-switch__state {
  min-width: 2.25rem;
  color: var(--a-color-text-secondary);
  font-size: var(--a-text-sm);
  text-align: left;
}

.notification-switch__input:checked ~ .notification-switch__state {
  color: var(--a-color-primary);
}

.notification-settings__state,
.notification-settings__note,
.notification-settings__error,
.notification-settings__saved {
  color: var(--a-color-text-secondary);
}

.notification-settings__state {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  min-height: 3rem;
}

.notification-settings__state--error {
  color: var(--a-color-danger);
}

.notification-settings__note,
.notification-settings__saved {
  margin: 0;
  font-size: var(--a-text-sm);
}

.notification-settings__error {
  margin: 0;
  color: var(--a-color-danger);
  font-size: var(--a-text-sm);
}

.notification-settings__saved {
  color: var(--a-color-success);
}

.notification-settings__section {
  display: grid;
  gap: 0.25rem;
  margin-top: 0.5rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--a-color-border-soft);
}

.notification-delivery__controls {
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
}

.notification-digest-select {
  min-height: 2.25rem;
  padding: 0 0.65rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface);
  color: var(--a-color-text);
  font-size: var(--a-text-sm);
}

.notification-digest-select:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
