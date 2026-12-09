<template>
  <div class="messages-me-view">
    <!-- Unauthenticated Guest State -->
    <div v-if="authStore && !authStore.isAuthenticated" class="messages-me-guest-wrap">
      <MGuestCard
        title="登录查看消息档案"
        description="登录后可与创作者交流、接收系统通知并管理互动记录。"
        redirect="/inbox/me"
      />
    </div>

    <template v-else>
      <!-- Header -->
      <header class="messages-me-header">
        <h1 class="messages-me-title">消息设置</h1>
        <p class="messages-me-subtitle">管理即时私信、通知推送与隐私权限</p>
      </header>

      <!-- Stats Card -->
      <section class="messages-stats-card" data-testid="messages-stats-card">
        <div class="messages-stats-grid">
          <div class="messages-stat-item">
            <span class="messages-stat-item__value">{{ stats.unreadDMs }}</span>
            <span class="messages-stat-item__label">未读私信</span>
          </div>
          <div class="messages-stat-item">
            <span class="messages-stat-item__value">{{ stats.unreadNotifications }}</span>
            <span class="messages-stat-item__label">未读通知</span>
          </div>
          <div class="messages-stat-item">
            <span class="messages-stat-item__value">{{ stats.blacklistCount }}</span>
            <span class="messages-stat-item__label">黑名单</span>
          </div>
        </div>
      </section>

      <!-- Notification Preferences -->
      <section class="messages-settings-section">
        <h2 class="messages-settings-section__title">通知提醒</h2>
        <div class="messages-settings-card">
          <div class="messages-setting-row">
            <div class="messages-setting-row__info">
              <span class="messages-setting-row__label">消息免打扰</span>
              <span class="messages-setting-row__desc">开启后将不再接收桌面与移动端横幅振动提示</span>
            </div>
            <button
              type="button"
              class="messages-switch"
              :class="{ 'is-on': dndEnabled }"
              data-testid="dnd-toggle-btn"
              @click="toggleDnd"
            >
              <span class="messages-switch__handle" />
            </button>
          </div>
        </div>
      </section>

      <!-- Privacy & Permissions -->
      <section class="messages-settings-section">
        <h2 class="messages-settings-section__title">隐私与权限</h2>
        <div class="messages-settings-card">
          <div class="messages-setting-row">
            <div class="messages-setting-row__info">
              <span class="messages-setting-row__label">谁可以发私信给我</span>
              <span class="messages-setting-row__desc">{{ dmPermissionLabel }}</span>
            </div>
            <button
              type="button"
              class="messages-setting-action-btn"
              data-testid="dm-permission-toggle-btn"
              :disabled="savingPermission"
              @click="togglePermission"
            >
              {{ savingPermission ? '保存中...' : '切换权限' }}
            </button>
          </div>

          <button
            v-if="authStore?.user?.username"
            type="button"
            class="messages-setting-row"
            @click="openBlacklistSettings"
          >
            <div class="messages-setting-row__info">
              <span class="messages-setting-row__label">黑名单用户</span>
              <span class="messages-setting-row__desc">已屏蔽 {{ stats.blacklistCount }} 位用户</span>
            </div>
            <span class="messages-setting-row__extra">前往设置</span>
          </button>
          <div v-else class="messages-setting-row">
            <div class="messages-setting-row__info">
              <span class="messages-setting-row__label">黑名单用户</span>
              <span class="messages-setting-row__desc">已屏蔽 {{ stats.blacklistCount }} 位用户</span>
            </div>
          </div>
        </div>
        <p v-if="settingsError" class="messages-setting-row__desc" role="alert">{{ settingsError }}</p>
      </section>

      <!-- Sync Action -->
      <section class="messages-settings-section">
        <h2 class="messages-settings-section__title">数据同步</h2>
        <div class="messages-settings-card">
          <button type="button" class="messages-setting-row" @click="syncMessages">
            <div class="messages-setting-row__info">
              <span class="messages-setting-row__label">刷新会话与未读数</span>
              <span class="messages-setting-row__desc">与服务器同步最新未读计数与消息列表</span>
            </div>
            <span class="messages-setting-row__extra">{{ syncing ? '同步中...' : '立即同步' }}</span>
          </button>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getActivePinia } from 'pinia'
import MGuestCard from '@mobile/components/ui/MGuestCard.vue'
import { useAuthStore } from '@/stores/auth'
import { useDMStore } from '@/stores/dm'
import { useNotificationStore } from '@/stores/notification'
import { useUserBlocksStore } from '@/stores/userBlocks'
import { getDMSettings, updateDMSettings, type DMPermission } from '@/api/dm/dm'

export interface MessagesStats {
  unreadDMs: number
  unreadNotifications: number
  blacklistCount: number
}

const props = withDefaults(
  defineProps<{
    initialStats?: MessagesStats
  }>(),
  {
    initialStats: undefined,
  }
)

const hasPinia = computed(() => Boolean(getActivePinia()))
const authStore = getActivePinia() ? useAuthStore() : null
let router: ReturnType<typeof useRouter> | null = null
try {
  router = useRouter()
} catch {
  // Optional outside router context
}
const dmStore = getActivePinia() ? useDMStore() : null
const notifStore = getActivePinia() ? useNotificationStore() : null
let blocksStore: ReturnType<typeof useUserBlocksStore> | null = null
try {
  if (getActivePinia()) {
    blocksStore = useUserBlocksStore()
  }
} catch {
  // Graceful fallback
}

const defaultStats: MessagesStats = {
  unreadDMs: 0,
  unreadNotifications: 0,
  blacklistCount: 0,
}

const stats = ref<MessagesStats>(
  props.initialStats
    ? { ...props.initialStats }
    : {
        unreadDMs: dmStore?.dmUnread ?? defaultStats.unreadDMs,
        unreadNotifications: notifStore?.unreadCount ?? defaultStats.unreadNotifications,
        blacklistCount: blocksStore?.blockedUsers?.length ?? defaultStats.blacklistCount,
      }
)

watch(
  () => props.initialStats,
  (newVal) => {
    if (newVal) {
      stats.value = { ...newVal }
    }
  },
  { deep: true }
)

watch(
  [() => dmStore?.dmUnread, () => notifStore?.unreadCount, () => blocksStore?.blockedUsers?.length],
  ([dmUnread, notifUnread, blockedCount]) => {
    if (!props.initialStats) {
      stats.value = {
        unreadDMs: dmUnread ?? defaultStats.unreadDMs,
        unreadNotifications: notifUnread ?? defaultStats.unreadNotifications,
        blacklistCount: blockedCount ?? defaultStats.blacklistCount,
      }
    }
  },
  { immediate: true }
)

const DND_STORAGE_KEY = 'atoman:messages:dnd'
const dndEnabled = ref(typeof window !== 'undefined' && window.localStorage?.getItem(DND_STORAGE_KEY) === '1')
const dmPermission = ref<DMPermission>('anyone')
const savingPermission = ref(false)
const settingsError = ref('')
const syncing = ref(false)

const permissionOrder: DMPermission[] = ['anyone', 'following_only', 'one_before_reply', 'closed']
const permissionLabels: Record<DMPermission, string> = {
  anyone: '所有人',
  following_only: '仅我关注的人',
  one_before_reply: '回复前限发送一条',
  closed: '暂不接收私信',
}

const dmPermissionLabel = computed(() => permissionLabels[dmPermission.value] || '所有人')

function toggleDnd() {
  dndEnabled.value = !dndEnabled.value
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DND_STORAGE_KEY, dndEnabled.value ? '1' : '0')
    } catch {
      // Ignore storage access errors
    }
  }
}

async function togglePermission() {
  if (savingPermission.value) return
  const prev = dmPermission.value
  const next = permissionOrder[(permissionOrder.indexOf(prev) + 1) % permissionOrder.length]
  dmPermission.value = next
  settingsError.value = ''
  if (!authStore?.isAuthenticated || props.initialStats) return
  savingPermission.value = true
  try {
    const saved = await updateDMSettings({ permission: next })
    if (saved?.permission) dmPermission.value = saved.permission
  } catch {
    dmPermission.value = prev
    settingsError.value = '私信权限保存失败，请重试'
  } finally {
    savingPermission.value = false
  }
}

function openBlacklistSettings() {
  if (router && authStore?.user?.username) {
    void router.push(`/users/${encodeURIComponent(authStore.user.username)}/settings`)
  }
}

async function syncMessages() {
  if (syncing.value) return
  syncing.value = true
  settingsError.value = ''
  try {
    await Promise.all([
      dmStore?.reconcileFromServer?.(),
      notifStore?.fetchNotifications?.(),
    ])
  } catch {
    settingsError.value = '同步失败，请重试'
  } finally {
    syncing.value = false
  }
}

onMounted(async () => {
  if (authStore?.isAuthenticated && !props.initialStats) {
    void dmStore?.reconcileFromServer?.().catch(() => {})
    void notifStore?.fetchNotifications?.().catch(() => {})
    try {
      const settings = await getDMSettings()
      if (settings?.permission && settings.permission in permissionLabels) {
        dmPermission.value = settings.permission
      }
    } catch {
      // Keep default if settings endpoint unavailable in test environment
    }
  }
})
</script>

<style scoped>
.messages-me-view {
  min-height: 100vh;
  background-color: var(--a-color-bg, #ffffff);
  padding: 16px 16px 96px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.messages-me-guest-wrap {
  padding-top: 16px;
}

.messages-me-header {
  margin-bottom: 2px;
}

.messages-me-title {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: var(--a-color-text, #0f172a);
  letter-spacing: -0.01em;
}

.messages-me-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--a-color-text-secondary, #64748b);
}

/* Stats Card */
.messages-stats-card {
  border: 1px solid var(--a-color-border-soft, #e2e8f0);
  border-radius: var(--a-radius-control, 4px);
  background-color: var(--a-color-surface, #ffffff);
  padding: 16px;
  box-shadow: none !important;
}

.messages-stats-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.messages-stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.messages-stat-item__value {
  font-size: 18px;
  font-weight: 600;
  color: var(--a-color-text, #0f172a);
}

.messages-stat-item__label {
  font-size: 11px;
  color: var(--a-color-text-muted, #94a3b8);
  margin-top: 2px;
}

/* Settings Sections */
.messages-settings-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.messages-settings-section__title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--a-color-text, #0f172a);
}

.messages-settings-card {
  display: flex;
  flex-direction: column;
  background-color: var(--a-color-surface, #ffffff);
  border: 1px solid var(--a-color-border-soft, #e2e8f0);
  border-radius: var(--a-radius-control, 4px);
  overflow: hidden;
}

.messages-setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--a-color-border-soft, #f8fafc);
  transition: background-color 0.15s ease;
}

.messages-setting-row:last-child {
  border-bottom: none;
}

.messages-setting-row:active {
  background-color: #f8fafc;
}

.messages-setting-row__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.messages-setting-row__label {
  font-size: 13px;
  font-weight: 500;
  color: var(--a-color-text, #0f172a);
}

.messages-setting-row__desc {
  font-size: 11px;
  color: var(--a-color-text-muted, #94a3b8);
}

.messages-setting-row__extra {
  font-size: 12px;
  color: var(--a-color-text-secondary, #64748b);
}

.messages-setting-action-btn {
  font-size: 11px;
  font-weight: 500;
  color: var(--a-color-text, #0f172a);
  background-color: #f8fafc;
  border: 1px solid var(--a-color-border-soft, #e2e8f0);
  border-radius: var(--a-radius-control, 4px);
  padding: 4px 8px;
  cursor: pointer;
}

/* Switch */
.messages-switch {
  width: 38px;
  height: 22px;
  border-radius: 11px;
  background-color: #e2e8f0;
  border: none;
  cursor: pointer;
  position: relative;
  transition: background-color 0.2s ease;
  padding: 2px;
  box-sizing: border-box;
}

.messages-switch.is-on {
  background-color: var(--a-color-text, #0f172a);
}

.messages-switch__handle {
  display: block;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background-color: var(--a-color-surface, #ffffff);
  border: 1px solid var(--a-color-border-soft);
  transition: transform 0.2s ease;
  box-shadow: none !important;
}

.messages-switch.is-on .messages-switch__handle {
  transform: translateX(16px);
}
</style>
