<template>
  <PSheet
    :show="showToolsSheet"
    mode="partial"
    partial-width="var(--a-comment-sheet-width)"
    close-type="header"
    title="读史工具"
    @close="closeToolsSheet"
  >
    <div class="tl-tools-sheet-body" data-testid="timeline-tools-sheet">
      <TimelineToolsPanel
        v-if="showToolsSheet"
        compact
        :active-tab="activeToolTab"
        :initial-year="initialToolYear"
        @update:active-tab="(t) => (activeToolTab = t)"
        @navigate="closeToolsSheet"
      />
    </div>
  </PSheet>
</template>

<script setup lang="ts">
import PSheet from '@/components/ui/PSheet.vue'
import TimelineToolsPanel from '@/components/timeline/TimelineToolsPanel.vue'
import { useTimelineToolsSheet } from '@/composables/timeline/useTimelineToolsSheet'

const { showToolsSheet, activeToolTab, initialToolYear, closeToolsSheet } = useTimelineToolsSheet()
</script>

<style scoped>
.tl-tools-sheet-body {
  padding: 1rem 1.25rem 2rem;
}
</style>
