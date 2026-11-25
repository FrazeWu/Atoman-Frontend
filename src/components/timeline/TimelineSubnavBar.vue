<template>
  <nav class="tl-subnav" aria-label="时间线工具导航">
    <RouterLink
      v-for="item in navItems"
      :key="item.to"
      :to="item.to"
      class="tl-subnav__link"
      :class="{ 'is-active': isActive(item.to) }"
    >
      {{ item.label }}
    </RouterLink>
  </nav>
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router'

const route = useRoute()

const navItems = [
  { to: '/timeline', label: '专题编年' },
  { to: '/timeline/map', label: '时空地图' },
  { to: '/timeline/events', label: '事件库' },
  { to: '/timeline/persons', label: '人物志' },
  { to: '/timeline/gazetteer', label: '古今地名与政权' },
  { to: '/timeline/tools', label: '读史工具' },
  { to: '/timeline/import', label: '导入导出' },
  { to: '/timeline/recent-changes', label: '最近更改' },
]

function isActive(to: string) {
  if (to === '/timeline') {
    return route.path === '/timeline' || route.path === '/timeline/'
  }
  return route.path === to || route.path.startsWith(`${to}/`)
}
</script>

<style scoped>
.tl-subnav {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  overflow-x: auto;
  padding: 0.4rem 0 0.75rem;
  margin-bottom: 0.75rem;
  border-bottom: 1px solid var(--a-color-border-soft);
  scrollbar-width: none;
}

.tl-subnav::-webkit-scrollbar {
  display: none;
}

.tl-subnav__link {
  flex: 0 0 auto;
  padding: 0.4rem 0.75rem;
  border: 1px solid transparent;
  border-radius: var(--a-radius-control);
  color: var(--a-color-muted);
  text-decoration: none;
  font-size: 0.8125rem;
  font-weight: 500;
  white-space: nowrap;
}

.tl-subnav__link:hover {
  color: var(--a-color-fg);
  border-color: var(--a-color-border-soft);
}

.tl-subnav__link.is-active {
  color: var(--a-color-fg);
  border-color: var(--a-color-fg);
  background: var(--a-color-surface-muted, #f6f4ef);
}
</style>
