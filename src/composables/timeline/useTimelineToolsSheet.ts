import { ref } from 'vue'

export type TimelineToolTab = 'era' | 'cross-section' | 'graph'

const showToolsSheet = ref(false)
const activeToolTab = ref<TimelineToolTab>('era')
const initialToolYear = ref<number | null>(null)

export function useTimelineToolsSheet() {
  function openToolsSheet(opts?: { tab?: TimelineToolTab; year?: number | null }) {
    if (opts?.tab) activeToolTab.value = opts.tab
    if (opts?.year && opts.year !== 0) initialToolYear.value = opts.year
    showToolsSheet.value = true
  }

  function closeToolsSheet() {
    showToolsSheet.value = false
  }

  return {
    showToolsSheet,
    activeToolTab,
    initialToolYear,
    openToolsSheet,
    closeToolsSheet,
  }
}
