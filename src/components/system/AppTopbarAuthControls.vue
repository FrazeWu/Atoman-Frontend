<template>
  <div
    class="notif-dropdown-wrap"
    :class="{ 'is-open': activeDropdown === 'notification' }"
    data-dropdown="notification"
    @mouseenter="handleNotificationMouseEnter"
    @mouseleave="handleNotificationMouseLeave"
  >
    <RouterLink
      to="/inbox"
      class="notif-btn"
      data-testid="notification-link"
      title="通知中心"
      :aria-label="notificationUnreadCount > 0 ? `通知中心，${notificationUnreadCount} 条未读` : '通知中心'"
      :aria-expanded="activeDropdown === 'notification'"
      @click="handleNotificationClick"
    >
      <PIcon name="bell" size="md" class="notif-btn__icon" aria-hidden="true" />
      <span v-if="notificationUnreadCount > 0" class="notif-count">{{ notificationUnreadCount }}</span>
    </RouterLink>
    <Transition name="notification-menu">
      <NotificationPopover
        v-if="activeDropdown === 'notification'"
        class="topbar-notification-popover"
        @close="closeDropdown"
      />
    </Transition>
  </div>

  <RouterLink
    to="/messages"
    class="notif-btn dm-btn"
    data-testid="topbar-dm-link"
    title="私信"
    :aria-label="dmUnreadCount > 0 ? `私信，${dmUnreadCount} 条未读` : '私信'"
    @click="closeDropdown"
  >
    <PIcon name="messages" size="md" class="notif-btn__icon" aria-hidden="true" />
    <span v-if="dmUnreadCount > 0" class="notif-count notif-count--dm" data-testid="dm-unread-badge">{{ dmUnreadCount }}</span>
  </RouterLink>

  <RouterLink
    to="/mail"
    class="notif-btn mail-btn"
    data-testid="topbar-mail-link"
    title="电子邮件"
    :aria-label="mailUnread.active && mailUnread.count > 0 ? '电子邮件，' + mailUnread.count + ' 封未读' : '电子邮件'"
    @click="closeDropdown"
  >
    <Mail :size="19" class="notif-btn__icon" aria-hidden="true" />
    <span class="mail-btn__label">邮箱</span>
    <span v-if="mailUnread.active && mailUnread.count > 0" class="notif-count notif-count--mail" data-testid="mail-unread-badge">{{ mailUnread.unreadLabel }}</span>
  </RouterLink>

  <RouterLink
    to="/studio"
    class="studio-link"
    data-testid="studio-link"
    aria-label="创作"
  >
    <PIcon name="pencil" size="md" aria-hidden="true" />
    <span>创作</span>
  </RouterLink>

  <NotificationToastStack />

  <div
    class="dropdown-wrap"
    :class="{ 'is-open': activeDropdown === 'user' }"
    data-dropdown="user"
    @keydown.esc="handleUserMenuEscape"
  >
    <button
      ref="userBtnRef"
      type="button"
      class="user-btn"
      aria-haspopup="menu"
      :aria-expanded="activeDropdown === 'user'"
      aria-controls="topbar-user-menu"
      @click="toggleDropdown('user')"
    >
      <span class="user-avatar">
        <img v-if="avatarSrc && !avatarFailed" :src="avatarSrc" :alt="`${authStore.user?.username || '用户'}的头像`" @error="avatarFailed = true" />
        <span v-else>{{ userInitial }}</span>
      </span>
      <span class="user-name">{{ authStore.user?.username }}</span>
      <span class="chevron" :style="activeDropdown === 'user' ? 'transform:rotate(180deg)' : ''">▾</span>
    </button>
    <Transition name="user-menu">
      <div v-if="activeDropdown === 'user'" id="topbar-user-menu" class="dropdown user-dropdown" role="menu">
        <RouterLink to="/me" class="dropdown-item" role="menuitem" @click="closeDropdown">我的</RouterLink>
        <RouterLink :to="userSettingsPath" class="dropdown-item" role="menuitem" @click="closeDropdown">用户设置</RouterLink>
        <RouterLink v-if="showSiteSettings" to="/site/setting" class="dropdown-item" role="menuitem" @click="closeDropdown">站点设置</RouterLink>
        <button type="button" class="dropdown-item dropdown-item-danger" role="menuitem" @click="logout">退出登录</button>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Mail } from 'lucide-vue-next'
import { RouterLink, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useInboxStore } from '@/stores/inbox'
import { useNotificationStore } from '@/stores/notification'
import { useDMStore } from '@/stores/dm'
import { useMailUnreadStore } from '@/stores/mailUnread'
import { notificationRoom } from '@/config/moduleRooms'
import { isAdminRole } from '@/utils/roles'
import { resolveMediaURL } from '@/utils/mediaUrl'
import PIcon from '@/components/ui/PIcon.vue'
import NotificationToastStack from '@/components/system/NotificationToastStack.vue'
import NotificationPopover from '@/components/system/NotificationPopover.vue'

const authStore = useAuthStore()
const inboxStore = useInboxStore()
const notificationStore = useNotificationStore()
const dmStore = useDMStore()
const mailUnread = useMailUnreadStore()
const router = useRouter()

const dmUnreadCount = computed(() => {
  if (dmStore.dmUnread > 0) return dmStore.dmUnread
  return notificationStore.unreadCounts.dm || 0
})

const notificationUnreadCount = computed(() => {
  const c = notificationStore.unreadCounts
  const notifTotal = (c.like || 0) + (c.interaction || 0) + (c.mention || 0) + (c.reply || 0) + (c.collaboration || 0) + (c.system || 0)
  if (notifTotal > 0) return notifTotal
  return Math.max(0, (inboxStore.totalUnread || 0) - dmUnreadCount.value)
})

const activeDropdown = ref<string | null>(null)
const userBtnRef = ref<HTMLButtonElement | null>(null)
let notifHoverTimer: ReturnType<typeof setTimeout> | null = null
const userInitial = computed(() => (authStore.user?.username || '?').charAt(0).toUpperCase())
const avatarFailed = ref(false)
const avatarSrc = computed(() => authStore.user?.avatar_url ? resolveMediaURL(authStore.user.avatar_url) : '')
watch(avatarSrc, () => { avatarFailed.value = false })
const userSettingsPath = computed(() => `/users/${authStore.user?.username || ''}/settings`)
const showSiteSettings = computed(() => isAdminRole(authStore.user?.role))

const toggleDropdown = (name: string) => {
  if (notifHoverTimer) {
    clearTimeout(notifHoverTimer)
    notifHoverTimer = null
  }
  const willOpen = activeDropdown.value !== name
  if (willOpen) {
    const detail = name === 'user' ? 'user-menu' : name
    window.dispatchEvent(new CustomEvent('atoman:global-overlay-open', { detail }))
  }
  activeDropdown.value = willOpen ? name : null
}

const closeDropdown = () => {
  if (notifHoverTimer) {
    clearTimeout(notifHoverTimer)
    notifHoverTimer = null
  }
  activeDropdown.value = null
}

const handleUserMenuEscape = async (event: KeyboardEvent) => {
  if (activeDropdown.value !== 'user') return
  event.preventDefault()
  event.stopPropagation()
  closeDropdown()
  await nextTick()
  userBtnRef.value?.focus()
}

const handleNotificationMouseEnter = () => {
  if (typeof window !== 'undefined' && window.innerWidth < 720) return
  if (notifHoverTimer) {
    clearTimeout(notifHoverTimer)
    notifHoverTimer = null
  }
  if (activeDropdown.value !== 'notification') {
    window.dispatchEvent(new CustomEvent('atoman:global-overlay-open', { detail: 'notification' }))
    activeDropdown.value = 'notification'
  }
}

const handleNotificationMouseLeave = () => {
  if (notifHoverTimer) clearTimeout(notifHoverTimer)
  notifHoverTimer = setTimeout(() => {
    if (activeDropdown.value === 'notification') {
      activeDropdown.value = null
    }
  }, 200)
}

const handleClickOutside = (e: MouseEvent) => {
  const target = e.target as HTMLElement
  if (!target.closest('[data-dropdown]')) closeDropdown()
}

const handleGlobalOverlayOpen = (event: Event) => {
  const detail = (event as CustomEvent<string>).detail
  const currentDetail = activeDropdown.value === 'user' ? 'user-menu' : activeDropdown.value
  if (detail !== currentDetail) closeDropdown()
}

const handleNotificationClick = () => {
  closeDropdown()
}

onMounted(() => {
  document.addEventListener('click', handleClickOutside)
  window.addEventListener('atoman:global-overlay-open', handleGlobalOverlayOpen)
  inboxStore.bootstrap()
  mailUnread.start()
})

onBeforeUnmount(() => {
  if (notifHoverTimer) {
    clearTimeout(notifHoverTimer)
    notifHoverTimer = null
  }
  document.removeEventListener('click', handleClickOutside)
  window.removeEventListener('atoman:global-overlay-open', handleGlobalOverlayOpen)
  inboxStore.disconnect()
  mailUnread.stop()
})

const logout = async () => {
  await authStore.logout()
  closeDropdown()
  inboxStore.disconnect()
  await router.push('/login')
}

</script>

<style scoped>
.studio-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.3rem;
  min-height: 2.75rem;
  padding: 0 0.5rem;
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--a-color-fg);
  text-decoration: none;
  white-space: nowrap;
  flex-shrink: 0;
}

.studio-link:hover,
.studio-link.router-link-active {
  background: var(--a-color-surface-muted);
}

.studio-link:focus-visible {
  outline: 2px solid var(--a-color-fg);
  outline-offset: 2px;
}

.notif-btn {
  width: 2.75rem;
  min-width: 2.75rem;
  min-height: 2.75rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--a-color-muted);
  background: none;
  border: none;
  cursor: pointer;
  padding: 0;
  position: relative;
  transition: color 0.2s, background 0.2s;
  text-decoration: none;
  flex-shrink: 0;
}

.mail-btn {
  width: 2.75rem;
  min-width: 2.75rem;
  padding-inline: 0;
}

.mail-btn__label {
  display: none;
}

.notif-btn__icon {
  display: inline-flex;
  flex-shrink: 0;
}

@media (max-width: 960px) {
  .user-name,
  .chevron {
    display: none;
  }

  .user-btn {
    padding-inline: 0.5rem;
  }
}

@media (max-width: 720px) {
  .dropdown-wrap[data-dropdown="user"] {
    display: none;
  }

  .studio-link span {
    display: none;
  }
}

.notif-btn:hover,
.notif-dropdown-wrap.is-open .notif-btn {
  color: var(--a-color-fg);
  background: var(--a-color-surface-muted);
  text-decoration: none;
}

.notif-dropdown-wrap {
  position: relative;
}

.topbar-notification-popover {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: var(--a-z-global-menu);
}

.topbar-notification-popover::before {
  content: '';
  position: absolute;
  top: -8px;
  left: 0;
  right: 0;
  height: 8px;
}

@media (max-width: 720px) {
  .topbar-notification-popover {
    display: none;
  }
}

.notif-count {
  min-width: 1.1rem;
  height: 1.1rem;
  position: absolute;
  top: 0.18rem;
  right: 0.12rem;
  display: grid;
  place-items: center;
  padding: 0 0.2rem;
  border: 1px solid var(--a-color-bg);
  border-radius: var(--a-radius-control);
  background: var(--a-color-danger);
  color: var(--a-color-bg);
  font-size: 0.62rem;
  font-weight: var(--a-font-weight-strong, 600);
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.notif-count--mail { background: var(--a-color-primary); }

.notif-count--dm {
  background: var(--a-color-primary, #2563eb);
}

.dropdown-wrap {
  position: relative;
}

.dropdown-wrap::after {
  content: '';
  display: none;
  position: absolute;
  left: 0;
  top: calc(100% + 4px);
  width: 100%;
  height: 2px;
  background: var(--a-color-fg);
  z-index: var(--a-z-global-menu);
}

.dropdown-wrap.is-open::after {
  display: block;
}

.user-btn {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  background: var(--a-color-bg);
  border: none;
  border-radius: var(--a-radius-none);
  cursor: pointer;
  padding: 0.25rem 0.5rem;
  font-weight: 500;
  font-size: 0.8125rem;
  transition: color 0.15s ease, background-color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;
  flex-shrink: 0;
}

.dropdown-wrap.is-open .user-btn,
.user-btn:hover {
  background: var(--a-color-surface-muted);
}

.user-avatar {
  width: 24px;
  height: 24px;
  border-radius: var(--a-radius-none);
  background: var(--a-color-text);
  color: var(--a-color-bg);
  font-weight: var(--a-font-weight-strong, 600);
  font-size: 0.75rem;
  display: flex;
  align-items: center;
  justify-content: center;
}

.user-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.user-name {
  font-weight: 500;
}

.chevron {
  font-size: 0.75rem;
  transition: transform 0.2s;
}

.dropdown {
  position: absolute;
  left: 0;
  top: calc(100% + 6px);
  background: var(--a-color-bg);
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card, 4px);
  box-shadow: none;
  z-index: var(--a-z-global-menu);
  min-width: 140px;
}

.user-dropdown {
  width: 100%;
  min-width: 0;
}

.user-menu-enter-active,
.notification-menu-enter-active {
  transition: transform var(--a-motion-state) var(--a-motion-ease-enter), opacity var(--a-motion-state) var(--a-motion-ease-enter);
}

.user-menu-leave-active,
.notification-menu-leave-active {
  transition: transform var(--a-motion-micro) var(--a-motion-ease-exit), opacity var(--a-motion-micro) var(--a-motion-ease-exit);
}

.user-menu-enter-from,
.user-menu-leave-to,
.notification-menu-enter-from,
.notification-menu-leave-to {
  transform: translateY(-8px);
  opacity: 0;
}

.dropdown-item {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  text-align: center;
  padding: 0.5rem 0.75rem;
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--a-color-fg);
  text-decoration: none;
  background: none;
  border: 1px solid transparent;
  border-bottom-color: var(--a-color-border-soft);
  cursor: pointer;
  transition: color 0.18s cubic-bezier(0.16, 1, 0.3, 1), background-color 0.18s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.18s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.18s cubic-bezier(0.16, 1, 0.3, 1), transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.18s cubic-bezier(0.16, 1, 0.3, 1);
}

.dropdown-item:last-child {
  border-bottom: none;
}

.dropdown-item:hover,
.dropdown-item:focus-visible {
  background: var(--a-color-surface-muted);
  color: var(--a-color-fg);
  border-color: var(--a-color-border-soft);
  text-decoration: none;
  outline: none;
}

.dropdown-item-danger {
  color: var(--a-color-danger);
}

.dropdown-item-danger:hover,
.dropdown-item-danger:focus-visible {
  background: var(--a-color-surface-muted);
  color: var(--a-color-danger);
  text-decoration: none;
}

.dropdown-divider {
  height: 1px;
  background: var(--a-color-border-soft);
  margin: 0.25rem 0;
}

</style>
