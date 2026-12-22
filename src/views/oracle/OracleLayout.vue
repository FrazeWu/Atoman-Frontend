<template>
  <div class="a-module-layout" :class="{ 'is-sidebar-collapsed': sidebarCollapsed }">
    <AppSidebar module="oracle" />
    <div class="a-main-content"><div class="a-content-frame"><RouterView /></div></div>
  </div>
</template>
<script setup lang="ts">
import AppSidebar from '@/components/system/AppSidebar.vue'
import { useSidebar } from '@/composables/useSidebar'
const { sidebarCollapsed } = useSidebar()
</script>
