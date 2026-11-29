<template>
  <div class="a-card tl-map-stage-card">
    <div class="tl-map-stage-note">
      <span>点击地图标记可查看事件详情，或将事件加入对比池。</span>
      <span v-if="compareCount">当前对比池 {{ compareCount }} 条。</span>
      <RouterLink to="/timeline/map" class="tl-map-stage-link">进入全屏时空地图 →</RouterLink>
    </div>

    <div class="tl-map-canvas">
      <TimelineMapCanvas
        :events="mapRenderableEvents"
        :selected-event-id="activeCompareId"
        :show-territories="false"
        :show-waterways="false"
        :show-places="false"
        :show-events="true"
        @select-event="onSelectEvent"
      />

      <div v-if="mapOverlayMessage" class="tl-map-overlay">
        {{ mapOverlayMessage }}
      </div>

      <div v-if="mapPopupEvent" class="tl-map-popup visible" @click.stop>
        <button type="button" class="tl-popup-close" aria-label="关闭地图弹窗" @click.stop="mapPopupEvent = null">
          ✕
        </button>
        <div class="tl-popup-title">{{ mapPopupEvent.title }}</div>
        <div class="tl-popup-date">{{ formatEventRange(mapPopupEvent) }}</div>
        <div v-if="mapPopupEvent.location" class="tl-popup-location">{{ mapPopupEvent.location }}</div>
        <div v-if="mapPopupEvent.category" class="tl-popup-category">
          {{ mapPopupEvent.category_label || resolveCategoryMeta(mapPopupEvent.category).label }}
        </div>
        <div class="tl-popup-actions">
          <PButton size="sm" @click.stop="emit('toggleCompare', mapPopupEvent)">
            {{ isCompared(mapPopupEvent.id) ? '移出对比' : '加入对比' }}
          </PButton>
          <PButton size="sm" variant="secondary" @click.stop="emit('openDetail', mapPopupEvent)">
            展开详情
          </PButton>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { TimelineEvent } from '@/types'
import PButton from '@/components/ui/PButton.vue'
import TimelineMapCanvas from '@/components/timeline/TimelineMapCanvas.vue'
import { extractEventDisplayDate, formatHistoricalYear, resolveCategoryMeta } from '@/utils/historicalDate'

const props = defineProps<{
  mapRenderableEvents: TimelineEvent[]
  compareCount: number
  compareIds: string[]
  activeCompareId: string | null
  activeCompareEvent: TimelineEvent | null
}>()

const emit = defineEmits<{
  toggleCompare: [event: TimelineEvent]
  openDetail: [event: TimelineEvent]
  focusCompare: [id: string]
}>()

const mapPopupEvent = ref<TimelineEvent | null>(null)
const compareSet = computed(() => new Set(props.compareIds))

const isCompared = (id: string) => compareSet.value.has(id)

const mapOverlayMessage = computed(() => {
  if (!props.mapRenderableEvents.length) {
    return '当前筛选条件下没有带经纬度坐标的事件，可前往时空地图或补充事件坐标。'
  }
  return ''
})

function formatEventRange(event: TimelineEvent): string {
  const start = extractEventDisplayDate(event)
  if (event.end_year) return `${start} — ${formatHistoricalYear(event.end_year, Boolean(event.end_circa))}`
  return start
}

function onSelectEvent(event: TimelineEvent) {
  mapPopupEvent.value = event
  emit('focusCompare', event.id)
}

watch(
  () => props.activeCompareEvent?.id,
  () => {
    if (props.activeCompareEvent && typeof props.activeCompareEvent.latitude === 'number') {
      mapPopupEvent.value = props.activeCompareEvent
    }
  },
)
</script>

<style scoped>
.tl-map-stage-card {
  padding: 1rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
}

.tl-map-stage-note {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
  font-size: 0.8rem;
  color: var(--a-color-muted);
  margin-bottom: 0.75rem;
}

.tl-map-stage-link {
  color: var(--a-color-fg);
  font-weight: 500;
  text-decoration: underline;
}

.tl-map-canvas {
  position: relative;
  height: 30rem;
}

.tl-map-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
  background: rgba(255, 255, 255, 0.9);
  color: var(--a-color-muted);
  font-size: 0.85rem;
  text-align: center;
  pointer-events: none;
}

.tl-map-popup {
  position: absolute;
  right: 1rem;
  bottom: 1rem;
  z-index: 5;
  width: min(20rem, calc(100% - 2rem));
  padding: 0.9rem 1rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: #ffffff;
  color: var(--a-color-fg);
}

.tl-popup-close {
  position: absolute;
  top: 0.5rem;
  right: 0.6rem;
  border: none;
  background: transparent;
  color: var(--a-color-muted);
  cursor: pointer;
}

.tl-popup-title {
  font-size: 0.92rem;
  font-weight: 600;
  margin-bottom: 0.25rem;
  padding-right: 1.25rem;
}

.tl-popup-date,
.tl-popup-location,
.tl-popup-category {
  font-size: 0.78rem;
  color: var(--a-color-muted);
  margin-bottom: 0.2rem;
}

.tl-popup-actions {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.65rem;
}
</style>
