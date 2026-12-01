<template>
  <div class="a-module-layout" :class="{ 'is-sidebar-collapsed': sidebarCollapsed }">
    <AppSidebar module="timeline" />
    <main class="a-main-content" :class="{ 'tl-main--fullbleed': isFullBleed }">
      <div class="a-content-frame" :class="{ 'tl-frame--fullbleed': isFullBleed }">
        <router-view />
      </div>
    </main>
    <TimelineToolsSheet />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import AppSidebar from '@/components/system/AppSidebar.vue'
import TimelineToolsSheet from '@/components/timeline/TimelineToolsSheet.vue'
import { useSidebar } from '@/composables/useSidebar'

const { sidebarCollapsed } = useSidebar()
const route = useRoute()
const isFullBleed = computed(() => route.path === '/timeline/map')

// Warm up 3D globe chunk in browser idle time so switching from 编年 -> 地球 feels instant.
onMounted(() => {
  if (route.path === '/timeline/map' || typeof window === 'undefined') return
  const prefetchGlobe = () => {
    void import('@/views/timeline/TimelineMapWorkspaceView.vue').catch(() => {})
    void import('maplibre-gl').catch(() => {})
  }
  const win = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }
  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(prefetchGlobe, { timeout: 2500 })
  } else {
    window.setTimeout(prefetchGlobe, 1200)
  }
})

// Module navigation items live cleanly inside AppSidebar.vue (5 top-level entries):
// to="/timeline" | to="/timeline/map" | to="/timeline/persons" | to="/timeline/wiki" | to="/timeline/recent-changes"
</script>

<style scoped>
.tl-main--fullbleed {
  padding: 0;
}

.tl-frame--fullbleed {
  max-width: none;
  padding: 0;
  margin: 0;
}
</style>
