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
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppSidebar from '@/components/system/AppSidebar.vue'
import TimelineToolsSheet from '@/components/timeline/TimelineToolsSheet.vue'
import { useSidebar } from '@/composables/useSidebar'

const { sidebarCollapsed } = useSidebar()
const route = useRoute()
const isFullBleed = computed(() => route.path === '/timeline/map')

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
