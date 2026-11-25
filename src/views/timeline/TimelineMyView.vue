<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Clock3, Compass, History, Map, Settings, UserRound } from 'lucide-vue-next'
import { storeToRefs } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { useTimelineStore } from '@/stores/timeline'
import { timelineWikiApi } from '@/api/timeline/wiki'
import type { TimelineRecentChangeItem } from '@/types/timeline'
import PEmpty from '@/components/ui/PEmpty.vue'
import PModulePersonalHub, { type HubLink } from '@/components/ui/PModulePersonalHub.vue'

const authStore = useAuthStore()
const store = useTimelineStore()
const { persons } = storeToRefs(store)
const recentEdits = ref<TimelineRecentChangeItem[]>([])

const myPersons = computed(() =>
  persons.value.filter((person) => person.user_id === authStore.user?.uuid),
)
const myRevisions = computed(() =>
  recentEdits.value.filter((item) => item.editor?.uuid === authStore.user?.uuid).slice(0, 12),
)

const links = computed<HubLink[]>(() => [
  { label: '人物志', to: '/timeline/persons', icon: UserRound },
  { label: '专题编年', to: '/timeline', icon: Clock3 },
  { label: '时空地图', to: '/timeline/map', icon: Map },
  { label: '古今地名与政权', to: '/timeline/gazetteer', icon: Compass },
  { label: '最近更改', to: '/timeline/recent-changes', icon: History },
  { label: '账号设置', to: `/users/${authStore.user?.username}/settings`, icon: Settings },
])

onMounted(async () => {
  if (!authStore.isAuthenticated) return
  if (!persons.value.length) void store.fetchPersons({ page: 1, limit: 50 })
  try {
    const res = await timelineWikiApi.listRecentChanges({ page: 1, limit: 40 })
    recentEdits.value = res.data || []
  } catch {
    recentEdits.value = []
  }
})
</script>

<template>
  <PModulePersonalHub
    title="我的"
    :authenticated="authStore.isAuthenticated"
    unauth-title="登录后查看我的历史协编记录"
    unauth-description="登录账号后可查看创建的人物档案与提交的公共词条修订记录。"
    :links="links"
    :columns="2"
  >
    <section class="timeline-my__list">
      <h2 class="timeline-my__section-title">我参与的最近修订</h2>
      <PEmpty
        v-if="!myRevisions.length"
        title="尚无修订记录"
        description="参与编辑公共时间线事件、人物、地名或政权边界后，记录会展示在这里。"
      />
      <div v-else class="timeline-my__items">
        <div v-for="rev in myRevisions" :key="rev.id" class="timeline-my__item">
          <div class="timeline-my__item-top">
            <span class="timeline-my__badge">{{ rev.kind_label }}</span>
            <span>{{ rev.target_title }}</span>
            <span class="timeline-my__ver">v{{ rev.version_number }}</span>
          </div>
          <div class="timeline-my__reason">{{ rev.change_summary || '常规修订' }}</div>
        </div>
      </div>
    </section>

    <section class="timeline-my__list">
      <h2 class="timeline-my__section-title">我创建的人物</h2>
      <PEmpty v-if="!myPersons.length" title="尚无人物档案" description="前往人物志新建历史人物并维护其古今行迹。" />
      <div v-else class="timeline-my__items">
        <RouterLink
          v-for="person in myPersons"
          :key="person.id"
          :to="`/timeline/person/${person.id}`"
          class="timeline-my__item"
        >
          {{ person.name }}
        </RouterLink>
      </div>
    </section>
  </PModulePersonalHub>
</template>

<style scoped>
.timeline-my__list {
  margin-bottom: 1.5rem;
}
.timeline-my__section-title {
  margin: 0 0 0.75rem;
  font-size: 1rem;
  font-weight: 500;
}
.timeline-my__items {
  display: grid;
  gap: 0.5rem;
}
.timeline-my__item {
  display: block;
  padding: 0.75rem 1rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  text-decoration: none;
  font-size: 0.875rem;
}
.timeline-my__item:hover {
  border-color: var(--a-color-fg);
}
.timeline-my__item-top {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 500;
}
.timeline-my__badge {
  font-size: 0.72rem;
  padding: 1px 6px;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  color: var(--a-color-muted);
}
.timeline-my__ver {
  margin-left: auto;
  font-size: 0.74rem;
  color: var(--a-color-muted);
}
.timeline-my__reason {
  margin-top: 0.25rem;
  font-size: 0.8rem;
  color: var(--a-color-muted);
}
</style>
