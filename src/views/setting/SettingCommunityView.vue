<template>
  <section class="setting-community settings-center">
    <PSectionHeader title="社区管理" description="管理举报、用户与访问权限。" />

    <nav class="setting-community__tabs" aria-label="社区管理">
      <button data-test="community-tab-queue" :class="{ active: tab === 'queue' }" @click="tab = 'queue'">待处理</button>
      <button data-test="community-tab-rules" :class="{ active: tab === 'rules' }" @click="tab = 'rules'">规则</button>
      <button
        data-test="community-tab-more"
        :class="{ active: legacyTabs.some((entry) => entry.value === tab) }"
        :aria-expanded="moreOpen"
        @click="moreOpen = !moreOpen"
      >更多</button>
    </nav>
    <nav v-if="moreOpen" class="setting-community__tabs setting-community__tabs--more" aria-label="分类处理">
      <button
        v-for="entry in legacyTabs"
        :key="entry.value"
        :data-test="entry.test"
        :class="{ active: tab === entry.value }"
        @click="tab = entry.value"
      >{{ entry.label }}</button>
    </nav>

    <SettingModerationQueuePanel v-if="tab === 'queue'" />
    <SettingContentGuardPanel v-else-if="tab === 'rules'" />
    <SettingForumModerationPanel v-else-if="tab === 'moderation'" />
    <SettingCommentReportsPanel v-else-if="tab === 'comments'" />
    <SettingForumUserModerationPanel v-else-if="tab === 'users'" />
    <SettingForumGroupPanel v-else-if="tab === 'groups'" />
    <SettingBookReportsPanel v-else-if="tab === 'books'" />
    <SettingBlogReportsPanel v-else-if="tab === 'blog'" />
    <SettingContentReportsPanel v-else-if="tab === 'content'" />
    <DMAdminReportsPanel v-else />
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import SettingModerationQueuePanel from '@/components/setting/SettingModerationQueuePanel.vue'
import SettingContentGuardPanel from '@/components/setting/SettingContentGuardPanel.vue'
import SettingForumModerationPanel from '@/components/setting/SettingForumModerationPanel.vue'
import SettingForumGroupPanel from '@/components/setting/SettingForumGroupPanel.vue'
import SettingForumUserModerationPanel from '@/components/setting/SettingForumUserModerationPanel.vue'
import SettingCommentReportsPanel from '@/components/setting/SettingCommentReportsPanel.vue'
import SettingBookReportsPanel from '@/components/setting/SettingBookReportsPanel.vue'
import SettingBlogReportsPanel from '@/components/setting/SettingBlogReportsPanel.vue'
import SettingContentReportsPanel from '@/components/setting/SettingContentReportsPanel.vue'
import PSectionHeader from '@/components/ui/PSectionHeader.vue'
import DMAdminReportsPanel from '@/components/dm/DMAdminReportsPanel.vue'

const legacyTabs = [
  { value: 'moderation', label: '审核', test: 'community-tab-moderation' },
  { value: 'comments', label: '评论举报', test: 'community-tab-comment-reports' },
  { value: 'users', label: '用户', test: 'community-tab-users' },
  { value: 'groups', label: '用户组', test: 'community-tab-groups' },
  { value: 'books', label: '书籍举报', test: 'community-tab-book-reports' },
  { value: 'blog', label: '博客举报', test: 'community-tab-blog-reports' },
  { value: 'content', label: '内容举报', test: 'community-tab-content-reports' },
  { value: 'dm', label: '私信举报', test: 'community-tab-dm-reports' },
] as const
const moreOpen = ref(false)
const tab = ref<'queue' | 'rules' | 'moderation' | 'comments' | 'users' | 'groups' | 'books' | 'blog' | 'content' | 'dm'>('queue')
</script>

<style scoped>
.setting-community {
  display: grid;
  gap: 1.5rem;
}

.setting-community__tabs {
  display: flex;
  gap: 0.25rem;
  border-bottom: 1px solid var(--a-color-border);
}

.setting-community__tabs--more { flex-wrap: wrap; }

.setting-community__tabs button {
  min-height: 2.75rem;
  padding: 0.5rem 1rem;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--a-color-text-secondary);
  cursor: pointer;
}

.setting-community__tabs button.active {
  border-bottom-color: var(--a-color-primary);
  color: var(--a-color-text);
  font-weight: 600;
}
</style>
