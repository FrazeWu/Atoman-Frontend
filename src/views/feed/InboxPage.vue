<template>
  <div class="a-page-xl inbox-page">
    <div class="a-section-header inbox-header">
      <div>
        <h1 class="a-title">通知</h1>
        <p class="a-muted">查看互动与协作提醒。</p>
      </div>
      <div class="inbox-header-links">
        <RouterLink to="/inbox/moderated" class="inbox-weekly-link" data-test="inbox-moderated-link">被处置内容</RouterLink>
        <RouterLink to="/inbox/weekly" class="inbox-weekly-link" data-test="inbox-weekly-link">每周汇总</RouterLink>
      </div>
    </div>

    <div class="inbox-shell">
      <div class="inbox-body">
        <!-- Left Category Pane (220px fixed) -->
        <aside class="inbox-category-pane" aria-label="通知分类">
          <nav class="inbox-category-list">
            <button
              v-for="tab in tabs"
              :key="tab.key"
              type="button"
              class="inbox-category-item"
              :class="{ active: activeTab === tab.key }"
              :aria-pressed="activeTab === tab.key"
              @click="switchTab(tab.key)"
            >
              <span class="category-item-label">{{ tab.label }}</span>
              <span v-if="tabUnreadCount(tab.key) > 0" class="tab-count">{{ tabUnreadCount(tab.key) }}</span>
            </button>
          </nav>
        </aside>

        <!-- Right Main Pane -->
        <main class="inbox-main-pane" aria-label="通知内容">
          <!-- Notification Stream Mode -->
          <div v-if="activeTab !== 'dm'" class="stream-workspace">
            <!-- Stream Toolbar -->
            <div class="stream-toolbar">
              <div class="stream-toolbar-inner">
                <div class="stream-toolbar-left">
                  <h2 class="stream-title">{{ activeTabLabel }}</h2>
                  <span v-if="activeCategoryUnreadCount > 0" class="stream-count-badge">
                    {{ activeCategoryUnreadCount }}
                  </span>
                </div>
                <div class="stream-toolbar-right">
                  <div class="stream-filter-toggle" role="group" aria-label="通知过滤">
                    <button
                      type="button"
                      class="filter-toggle-btn"
                      :class="{ active: filterMode === 'all' }"
                      @click="filterMode = 'all'"
                    >
                      所有
                    </button>
                    <button
                      type="button"
                      class="filter-toggle-btn"
                      :class="{ active: filterMode === 'unread' }"
                      @click="filterMode = 'unread'"
                    >
                      仅未读
                    </button>
                  </div>
                  <PButton
                    v-if="activeCategoryUnreadCount > 0"
                    variant="ghost"
                    size="sm"
                    class="toolbar-mark-read-btn"
                    @click="markCurrentNotificationsRead"
                  >
                    一键已读
                  </PButton>
                </div>
              </div>
            </div>

            <!-- Constrained Stream Container -->
            <div class="stream-workspace-container">
              <!-- Notification Feed Stream Cards -->
              <div class="stream-list sidebar-list">
                <NotificationItemCard
                  v-for="item in filteredNotifications"
                  :key="item.id"
                  :notification="item"
                  :active="selectedNotificationId === item.id"
                  @click="openNotification(item.id)"
                  @jump="jumpToNotification"
                  @mark-read="notificationStore.markRead(item.id)"
                  @mute-type="handleMuteType(item)"
                  @mute-source="handleMuteSource(item)"
                />
                <p v-if="notificationActionMessage" class="action-message a-muted">
                  {{ notificationActionMessage }}
                </p>
              </div>

              <!-- Empty State -->
              <PEmpty
                v-if="!notificationStore.loading && filteredNotifications.length === 0"
                title="收件箱暂无通知"
                description="新收到的互动与动态将显示在这里"
                align="center"
              />
            </div>
          </div>

          <!-- DM Mode -->
          <div v-else class="dm-workspace">
            <div class="dm-workspace-sidebar" :class="{ 'dm-workspace-sidebar--hidden': mobileConversationOpen }">
              <div class="pane-heading">
                <span>私信</span>
                <PButton variant="secondary" @click="dmStore.fetchConversations" label="刷新" />
              </div>
              <DMMailboxSelector :mailboxes="dmMailboxes" :active-mailbox-key="dmStore.activeMailboxKey" @select-mailbox="selectMailbox" />
              <DMConversationList :conversations="dmConversations" :active-conversation-id="dmStore.activeConversationId" :loading="dmStore.loadingConversations" :has-more="hasMoreConversations" @open-conversation="openConversation" @load-more="dmStore.loadMoreConversations" />
            </div>

            <section class="dm-workspace-main inbox-detail">
              <div v-if="!mobileConversationOpen && (dmStore.activeConversation || dmStore.activeTarget)" class="detail-card detail-card-dm">
                <DMConversationPane :conversation="dmStore.activeConversation" :messages="dmStore.activeMessages" :has-more="dmStore.canLoadOlderMessages" :loading="dmStore.loadingMessages" :mobile="isMobile" :target-label="dmStore.activeTarget?.display_name || '新会话'" @back="closeMobileConversation" @load-older="dmStore.loadOlderMessages" @block="blockActiveConversation" @unblock="unblockActiveConversation" @report="reportMessageId = $event">
                  <DMComposer v-model="dmContent" :disabled="dmStore.activeConversationBlocked" :sending="dmSending" :reply-as-label="dmStore.replyAsLabel" :error="dmError" :image="dmImage" @send="submitDM" @upload-image="uploadDMImage" @remove-image="dmImage = null" />
                </DMConversationPane>
              </div>
              <div v-else class="detail-empty">
                <strong>{{ dmOpenError ? '无法打开会话' : '选择一个会话' }}</strong>
                <span>{{ dmOpenError || '点击左侧私信会话开始聊天。' }}</span>
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>

    <!-- Mobile Conversation Bottom Sheet -->
    <PSheet
      :show="mobileConversationOpen"
      side="bottom"
      :title="mobileConversationTitle"
      close-type="header"
      :height="'calc(100dvh - var(--a-content-bottom-offset))'"
      panel-class="inbox-mobile-conversation-sheet"
      @close="closeMobileConversation"
    >
      <DMConversationPane :conversation="dmStore.activeConversation" :messages="dmStore.activeMessages" :has-more="dmStore.canLoadOlderMessages" :loading="dmStore.loadingMessages" :mobile="isMobile" :target-label="dmStore.activeTarget?.display_name || '新会话'" @back="closeMobileConversation" @load-older="dmStore.loadOlderMessages" @block="blockActiveConversation" @unblock="unblockActiveConversation" @report="reportMessageId = $event">
        <DMComposer v-model="dmContent" :disabled="dmStore.activeConversationBlocked" :sending="dmSending" :reply-as-label="dmStore.replyAsLabel" :error="dmError" :image="dmImage" @send="submitDM" @upload-image="uploadDMImage" @remove-image="dmImage = null" />
      </DMConversationPane>
    </PSheet>

    <!-- DM Report Modal -->
    <DMReportModal :open="Boolean(reportMessageId)" :message-id="reportMessageId" :submitting="reportSubmitting" :error="reportError" above-player @close="closeReportModal" @clear-error="reportError = ''" @report="reportMessage" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PButton from '@/components/ui/PButton.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PSheet from '@/components/ui/PSheet.vue'
import NotificationItemCard from '@/components/notification/NotificationItemCard.vue'
import DMMailboxSelector from '@/components/dm/DMMailboxSelector.vue'
import DMConversationList from '@/components/dm/DMConversationList.vue'
import DMConversationPane from '@/components/dm/DMConversationPane.vue'
import DMComposer from '@/components/dm/DMComposer.vue'
import DMReportModal from '@/components/dm/DMReportModal.vue'
import { useInboxStore } from '@/stores/inbox'
import { useNotificationStore } from '@/stores/notification'
import { useDMStore } from '@/stores/dm'
import { useAuthStore } from '@/stores/auth'
import type { InboxTab, Notification, NotificationCategory } from '@/types'
import { dmErrorMessage, type DMImage } from '@/api/dm'
import { notificationTargetPath } from '@/utils/notificationHelpers'

type InboxPageTab = InboxTab | 'forum'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const inboxStore = useInboxStore()
const notificationStore = useNotificationStore()
const dmStore = useDMStore()

const tabs: Array<{ key: InboxPageTab; label: string }> = [
  { key: 'like', label: '点赞' },
  { key: 'interaction', label: '互动' },
  { key: 'mention', label: '@我' },
  { key: 'reply', label: '回复我' },
  { key: 'forum', label: '论坛' },
  { key: 'collaboration', label: '协作' },
  { key: 'system', label: '通知' },
]

const forumNotificationTypes: Notification['type'][] = ['forum_topic_comment', 'forum_follow']

const selectedNotificationId = ref<string | null>(null)
const filterMode = ref<'all' | 'unread'>('all')
const notificationActionMessage = ref('')

const dmContent = ref('')
const dmImage = ref<DMImage | null>(null)
const dmSending = ref(false)
const dmError = ref('')
const dmOpenError = ref('')
const reportMessageId = ref('')
const reportSubmitting = ref(false)
const reportError = ref('')

const viewportMatchesMobile = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 767px)').matches
const isMobile = ref(viewportMatchesMobile())
const updateViewport = () => { isMobile.value = viewportMatchesMobile() }
const mobileConversationOpen = computed(() => isMobile.value && Boolean(dmStore.activeConversation || dmStore.activeTarget))
const mobileConversationTitle = computed(() => {
  const name = dmStore.activeConversation?.other_party.display_name || dmStore.activeTarget?.display_name || '新会话'
  return `私信-${name}`
})

const dmMailboxes = computed(() => dmStore.mailboxOrder.map(key => dmStore.mailboxesByKey[key]).filter(Boolean))
const dmConversations = computed(() => dmStore.conversationIdsByMailbox[dmStore.activeMailboxKey]?.map(id => dmStore.conversationsById[id]).filter(Boolean) || [])
const hasMoreConversations = computed(() => Boolean(dmStore.conversationCursorByMailbox[dmStore.activeMailboxKey]))

const activeTab = computed<InboxPageTab>(() => {
  const tab = route.query.tab
  if (tab === 'like' || tab === 'interaction' || tab === 'mention' || tab === 'reply' || tab === 'forum' || tab === 'collaboration' || tab === 'system' || tab === 'dm') return tab
  const firstUnread = tabs.find((item) => item.key !== 'forum' && notificationStore.unreadCounts[item.key] > 0)
  return firstUnread?.key || 'mention'
})

const activeTabLabel = computed(() => tabs.find((item) => item.key === activeTab.value)?.label || '通知')
const tabUnreadCount = (tab: InboxPageTab) => tab === 'forum' ? 0 : notificationStore.unreadCounts[tab] || 0
const activeCategoryUnreadCount = computed(() => tabUnreadCount(activeTab.value))

const filteredNotifications = computed(() => {
  if (filterMode.value === 'unread') {
    return notificationStore.notifications.filter((item) => !item.read_at)
  }
  return notificationStore.notifications
})


const switchTab = async (tab: InboxPageTab) => {
  if (tab === 'dm') {
    await router.push('/messages')
    return
  }
  filterMode.value = 'all'
  await router.push({ path: '/inbox', query: { tab } })
}

const loadTab = async () => {
  if (activeTab.value === 'dm') {
    const q = route.query
    await router.replace({
      path: '/messages',
      query: {
        ...(q.conversation || q.conversationId ? { conversationId: (q.conversation || q.conversationId) as string } : {}),
        ...(q.target_type || q.targetType ? { targetType: (q.target_type || q.targetType) as string } : {}),
        ...(q.target_id || q.targetId ? { targetId: (q.target_id || q.targetId) as string } : {}),
        ...(q.mailbox ? { mailbox: q.mailbox as string } : {}),
        ...(q.user ? { user: q.user as string } : {}),
      },
    })
    dmOpenError.value = ''
    try { await dmStore.bootstrapDM() } catch { /* 会话直链仍可继续打开 */ }
    const mailbox = typeof route.query.mailbox === 'string' ? route.query.mailbox : ''
    if (mailbox && dmStore.mailboxesByKey[mailbox]) await dmStore.selectMailbox(mailbox)
    const targetType = route.query.target_type === 'user' || route.query.target_type === 'channel' ? route.query.target_type : ''
    const targetID = typeof route.query.target_id === 'string' ? route.query.target_id : ''
    const conversationID = typeof route.query.conversation === 'string' ? route.query.conversation : ''
    const user = typeof route.query.user === 'string' ? route.query.user : ''
    if (targetType && targetID) {
      try {
        await dmStore.openTarget({ type: targetType, id: targetID })
      } catch (error) {
        dmOpenError.value = error instanceof Error ? error.message : '打开私信失败'
      }
    } else if (user) {
      try {
        await dmStore.openConversation(user)
      } catch (error) {
        dmOpenError.value = error instanceof Error ? error.message : '打开私信失败'
      }
    } else if (conversationID) {
      try {
        await dmStore.openConversation(conversationID)
      } catch (error) {
        dmOpenError.value = error instanceof Error ? error.message : '打开私信失败'
      }
    }
    return
  }

  await notificationStore.fetchNotifications(activeTab.value === 'forum' ? forumNotificationTypes : activeTab.value as NotificationCategory, 1)
  selectedNotificationId.value = notificationStore.notifications[0]?.id || null
}

const openNotification = async (id: string) => {
  selectedNotificationId.value = id
  await notificationStore.markRead(id)
}

const markCurrentNotificationsRead = async () => {
  if (activeTab.value === 'dm') return
  await notificationStore.markAllRead(activeTab.value === 'forum' ? forumNotificationTypes : activeTab.value as NotificationCategory)
}

const jumpToNotification = async (notification: Notification) => {
  await notificationStore.markRead(notification.id)
  const targetPath = notificationTargetPath(notification)
  if (!targetPath) return
  await router.push(targetPath)
}

const muteNotificationType = async (notification: Notification) => {
  notificationActionMessage.value = (await notificationStore.savePreference(notification.category, notification.type, false))
    ? ''
    : '通知偏好暂不可用'
}

const handleMuteType = async (notification: Notification, event: Event) => {
  (event.target as HTMLElement).closest('details')?.removeAttribute('open')
  await muteNotificationType(notification)
}

const muteNotificationSource = async (notification: Notification) => {
  notificationActionMessage.value = (await notificationStore.createMute(notification.source_type, notification.source_id, notification.reason))
    ? ''
    : '内容静音暂不可用'
}

const handleMuteSource = async (notification: Notification, event: Event) => {
  (event.target as HTMLElement).closest('details')?.removeAttribute('open')
  await muteNotificationSource(notification)
}

const openConversation = async (conversationID: string) => {
  dmOpenError.value = ''
  await router.replace({ path: '/inbox', query: { tab: 'dm', mailbox: dmStore.activeMailboxKey, conversation: conversationID } })
  await dmStore.openConversation(conversationID)
}

const selectMailbox = async (key: string) => {
  await router.replace({ path: '/inbox', query: { tab: 'dm', mailbox: key } })
  await dmStore.selectMailbox(key)
}

const closeMobileConversation = async () => {
  await router.replace({ path: '/inbox', query: { tab: 'dm', mailbox: dmStore.activeMailboxKey } })
  dmStore.activeConversationId = ''
  dmStore.activeTarget = null
}

const submitDM = async (payload: { content: string; imageId?: string }) => {
  if ((!dmStore.activeConversation && !dmStore.activeTarget) || (!payload.content && !payload.imageId)) return
  dmSending.value = true
  dmError.value = ''
  try {
    const message = await dmStore.sendActiveMessage(payload.content, payload.imageId)
    dmContent.value = ''
    dmImage.value = null
    if (dmStore.activeConversationId) await router.replace({ path: '/inbox', query: { tab: 'dm', mailbox: dmStore.activeMailboxKey, conversation: message.conversation_id } })
  } catch (error) {
    dmError.value = dmErrorMessage(error)
  } finally {
    dmSending.value = false
  }
}

const uploadDMImage = async (file: File) => {
  try {
    dmImage.value = await dmStore.uploadImage(file)
  } catch (error) {
    dmError.value = dmErrorMessage(error)
  }
}

const reportMessage = async ({ messageId, reason, detail }: { messageId: string; reason: string; detail: string }) => {
  if (reportSubmitting.value) return
  reportSubmitting.value = true
  reportError.value = ''
  try { await dmStore.reportMessage(messageId, { reason, detail }); closeReportModal() } catch (error) { reportError.value = dmErrorMessage(error) } finally { reportSubmitting.value = false }
}

const closeReportModal = () => { reportMessageId.value = ''; reportError.value = '' }

const blockActiveConversation = async () => {
  await dmStore.blockActiveConversation()
}

const unblockActiveConversation = async () => {
  await dmStore.unblockActiveConversation()
}

watch(() => route.fullPath, () => {
  loadTab()
})

onMounted(async () => {
  window.addEventListener('resize', updateViewport)
  await inboxStore.bootstrap()
  await loadTab()
})

onBeforeUnmount(() => window.removeEventListener('resize', updateViewport))
</script>

<style scoped>
@import "./inboxPage.css";
</style>
