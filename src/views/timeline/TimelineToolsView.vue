<template>
  <div class="a-page-xl tl-tools-page">
    <PPageHeader title="读史工具" subtitle="提供王公纪年与干支换算、历史同年横截面与人物交游关系网。">
      <template #actions>
        <RouterLink to="/timeline/map">
          <PButton variant="secondary">前往地球</PButton>
        </RouterLink>
      </template>
    </PPageHeader>

    <TimelineToolsPanel />
  </div>
</template>

<script setup lang="ts">
import PButton from '@/components/ui/PButton.vue'
import PPageHeader from '@/components/ui/PPageHeader.vue'
import TimelineToolsPanel from '@/components/timeline/TimelineToolsPanel.vue'
</script>

<style scoped>
.tl-tools-page {
  padding-bottom: 4rem;
}
</style>
