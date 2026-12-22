<template>
  <section v-if="loadingList && !collections.length" class="tl-curated-board tl-curated-skeleton" aria-busy="true">
    <div class="tl-curated-skeleton__bar" />
    <div v-for="i in 3" :key="i" class="tl-curated-skeleton__row" />
  </section>
  <section v-else-if="collections.length" class="tl-curated-board">
    <div class="tl-curated-head">
      <div class="tl-curated-head__left">
        <span class="tl-curated-kicker">专题年表</span>
        <div class="tl-curated-select-wrap">
          <PSelect
            :model-value="selectedCollectionId"
            :options="collectionOptions"
            placeholder="切换专题年表"
            @update:model-value="onCollectionSelect"
          />
        </div>
        <span v-if="activeCollection?.subtitle" class="tl-curated-sub">
          {{ activeCollection.subtitle }}
        </span>
      </div>

      <div v-if="!hideModeSwitch" class="tl-curated-head__right">
        <div class="tl-curated-seg" role="group" aria-label="专题视图切换">
          <button
            type="button"
            class="tl-curated-seg__btn"
            :class="{ 'is-active': subMode === 'lanes' }"
            @click="subMode = 'lanes'"
          >
            多轨对照
          </button>
          <button
            type="button"
            class="tl-curated-seg__btn"
            :class="{ 'is-active': subMode === 'chronicle' }"
            @click="subMode = 'chronicle'"
          >
            纪年列表
          </button>
          <button
            type="button"
            class="tl-curated-seg__btn"
            :class="{ 'is-active': subMode === 'causal' }"
            @click="subMode = 'causal'"
          >
            因果脉络
          </button>
        </div>

        <RouterLink to="/timeline/map" class="tl-curated-map-link">进入地球 →</RouterLink>
      </div>
    </div>

    <div v-if="loadingDetail" class="tl-curated-loading">正在加载专题年表…</div>

    <template v-else-if="activeCollection">
      <!-- View 1: Multi-Track Swimlanes with Person Age Scale & Causal Highlight -->
      <div v-if="subMode === 'lanes'" class="tl-tracks-wrap">
        <div class="tl-tracks-ruler">
          <span>{{ formatHistoricalYear(minYear) }}</span>
          <span>{{ formatHistoricalYear(midYear) }}</span>
          <span>{{ formatHistoricalYear(maxYear) }}</span>
        </div>

        <div class="tl-tracks-list">
          <div
            v-for="track in activeCollection.resolved_tracks || []"
            :key="track.id"
            class="tl-track-row"
          >
            <div class="tl-track-label" :style="{ borderLeftColor: track.color_hex }">
              <div class="tl-track-label__title">{{ track.title }}</div>
              <div class="tl-track-label__meta">
                {{ trackKindLabel(track.track_kind) }}
                <span v-if="track.birth_year"> · 生于 {{ formatHistoricalYear(track.birth_year) }}</span>
              </div>
            </div>

            <div class="tl-track-cards-wrap">
              <button
                v-if="trackScrollState[track.id]?.left"
                type="button"
                class="tl-track-arrow tl-track-arrow--left"
                aria-label="向左滚动"
                @click="scrollTrack(track.id, -1)"
              >
                <ChevronLeft :size="18" aria-hidden="true" />
              </button>
              <div
                :ref="(el) => setTrackRef(track.id, el)"
                class="tl-track-cards"
                @scroll.passive="syncTrackScroll(track.id)"
              >
                <button
                  v-for="item in track.events"
                  :key="`${track.id}-${item.event.id}`"
                  type="button"
                  class="tl-track-card"
                  :class="{
                    'is-selected': hoveredEventId === item.event.id,
                    'is-related': relatedEventIds.has(item.event.id),
                  }"
                  :style="{ borderTopColor: resolveCategoryMeta(item.event.category).color }"
                  @mouseenter="hoveredEventId = item.event.id"
                  @mouseleave="hoveredEventId = null"
                  @click="emit('open-event', item.event)"
                >
                  <div class="tl-track-card__top">
                    <span class="tl-track-card__year">{{ extractEventDisplayDate(item.event) }}</span>
                    <span v-if="item.age_at_event != null" class="tl-track-card__age">
                      {{ track.person_name || '时年' }} {{ item.age_at_event }}岁
                    </span>
                  </div>
                  <div class="tl-track-card__title">{{ item.event.title }}</div>
                  <div v-if="item.curator_note" class="tl-track-card__note">{{ item.curator_note }}</div>
                </button>
              </div>
              <button
                v-if="trackScrollState[track.id]?.right"
                type="button"
                class="tl-track-arrow tl-track-arrow--right"
                aria-label="向右滚动"
                @click="scrollTrack(track.id, 1)"
              >
                <ChevronRight :size="18" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <div v-if="activeRelations.length" class="tl-causal-hint">
          当前专题包含 {{ activeRelations.length }} 条因果连线，悬停事件卡片可高亮前因与后续节点，或切换至“因果脉络”查看完整关系图。
        </div>
      </div>

      <!-- View 2: Chronological List (Mobile Default) -->
      <div v-else-if="subMode === 'chronicle'" class="tl-chronicle-list">
        <article
          v-for="ev in flattenedEvents"
          :key="ev.id"
          class="tl-chronicle-item"
          @click="emit('open-event', ev)"
        >
          <div class="tl-chronicle-item__date">{{ extractEventDisplayDate(ev) }}</div>
          <div class="tl-chronicle-item__body">
            <h4>{{ ev.title }}</h4>
            <p v-if="ev.description">{{ ev.description }}</p>
            <div class="tl-chronicle-item__meta">
              <span>{{ resolveCategoryMeta(ev.category).label }}</span>
              <span v-if="ev.location">· {{ ev.location }}</span>
            </div>
          </div>
        </article>
      </div>

      <!-- View 3: Lazy Causal Graph -->
      <TimelineCausalGraph
        v-else
        :events="flattenedEvents"
        :relations="activeCollection.relations || []"
        @select-event="(ev) => emit('open-event', ev)"
      />
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch, type ComponentPublicInstance } from 'vue'
import { useRoute } from 'vue-router'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import PSelect from '@/components/ui/PSelect.vue'
import { timelineWikiApi } from '@/api/timeline/wiki'
import type { TimelineCollection, TimelineEvent } from '@/types/timeline'
import {
  extractEventDisplayDate,
  formatHistoricalYear,
  resolveCategoryMeta,
} from '@/utils/historicalDate'

const props = withDefaults(
  defineProps<{
    externalMode?: 'lanes' | 'chronicle' | 'causal'
    hideModeSwitch?: boolean
  }>(),
  {
    externalMode: undefined,
    hideModeSwitch: false,
  },
)

const TimelineCausalGraph = defineAsyncComponent(
  () => import('@/components/timeline/TimelineCausalGraph.vue'),
)

const emit = defineEmits<{
  'open-event': [event: TimelineEvent]
  'collections-loaded': [count: number]
}>()

const route = useRoute()
const collections = ref<TimelineCollection[]>([])
const selectedCollectionId = ref('')
const collectionOptions = computed(() =>
  collections.value.map((c) => ({ label: c.title, value: c.id })),
)

function onCollectionSelect(val: string | number) {
  selectedCollectionId.value = String(val || '')
  void loadSelectedCollection()
}
const activeCollection = ref<TimelineCollection | null>(null)
const loadingList = ref(true)
const loadingDetail = ref(false)
const hoveredEventId = ref<string | null>(null)
const trackElements = new Map<string, HTMLElement>()
const trackScrollState = ref<Record<string, { left: boolean; right: boolean }>>({})
let trackResizeObserver: ResizeObserver | null = null

function setTrackRef(trackId: string, el: Element | ComponentPublicInstance | null) {
  if (el instanceof HTMLElement) {
    trackElements.set(trackId, el)
  } else {
    trackElements.delete(trackId)
  }
}

function syncTrackScroll(trackId: string) {
  const el = trackElements.get(trackId)
  if (!el) return
  trackScrollState.value = {
    ...trackScrollState.value,
    [trackId]: {
      left: el.scrollLeft > 3,
      right: el.scrollWidth - el.clientWidth - el.scrollLeft > 3,
    },
  }
}

function syncAllTrackScrolls() {
  const next: Record<string, { left: boolean; right: boolean }> = {}
  for (const [trackId, el] of trackElements.entries()) {
    next[trackId] = {
      left: el.scrollLeft > 3,
      right: el.scrollWidth - el.clientWidth - el.scrollLeft > 3,
    }
  }
  trackScrollState.value = next
}

function observeAllTracks() {
  if (typeof ResizeObserver === 'undefined') return
  trackResizeObserver?.disconnect()
  trackResizeObserver = new ResizeObserver(syncAllTrackScrolls)
  for (const el of trackElements.values()) {
    trackResizeObserver.observe(el)
  }
}

function scrollTrack(trackId: string, direction: -1 | 1) {
  const el = trackElements.get(trackId)
  if (!el) return
  el.scrollBy({ left: Math.max(220, el.clientWidth * 0.7) * direction, behavior: 'smooth' })
}
const localSubMode = ref<'lanes' | 'chronicle' | 'causal'>(
  typeof window !== 'undefined' && window.innerWidth < 768 ? 'chronicle' : 'lanes',
)
const subMode = computed<'lanes' | 'chronicle' | 'causal'>({
  get: () => props.externalMode ?? localSubMode.value,
  set: (v) => {
    localSubMode.value = v
  },
})

const minYear = computed(() => activeCollection.value?.min_year ?? -770)
const maxYear = computed(() => activeCollection.value?.max_year ?? -403)
const midYear = computed(() => Math.round((minYear.value + maxYear.value) / 2))
const activeRelations = computed(() => activeCollection.value?.relations || [])

const relatedEventIds = computed(() => {
  const set = new Set<string>()
  if (!hoveredEventId.value) return set
  for (const r of activeRelations.value) {
    if (r.source_event_id === hoveredEventId.value) set.add(r.target_event_id)
    if (r.target_event_id === hoveredEventId.value) set.add(r.source_event_id)
  }
  return set
})

const flattenedEvents = computed(() => {
  const seen = new Map<string, TimelineEvent>()
  for (const tr of activeCollection.value?.resolved_tracks || []) {
    for (const item of tr.events || []) {
      if (!seen.has(item.event.id)) seen.set(item.event.id, item.event)
    }
  }
  return Array.from(seen.values()).sort(
    (a, b) => (a.start_sort_key || 0) - (b.start_sort_key || 0),
  )
})

function trackKindLabel(kind: string) {
  if (kind === 'person') return '人物生平轨'
  if (kind === 'dynamic') return '动态政权轨'
  return '策展主轨'
}

async function loadSelectedCollection() {
  if (!selectedCollectionId.value) return
  loadingDetail.value = true
  try {
    activeCollection.value = await timelineWikiApi.getCollection(selectedCollectionId.value)
  } catch {
    activeCollection.value = null
  } finally {
    loadingDetail.value = false
  }
}

watch(
  [() => activeCollection.value?.id, () => activeCollection.value?.resolved_tracks?.length, subMode],
  async () => {
    await nextTick()
    observeAllTracks()
    syncAllTrackScrolls()
  },
  { flush: 'post' },
)

onMounted(async () => {
  window.addEventListener('resize', syncAllTrackScrolls)
  try {
    const res = await timelineWikiApi.listCollections({ limit: 12 })
    collections.value = res.data || []
    emit('collections-loaded', collections.value.length)
    if (!collections.value.length) return
    const qCol = typeof route.query.collection === 'string' ? route.query.collection : ''
    const matched = collections.value.find((c) => c.id === qCol || c.slug === qCol)
    const featured = matched || collections.value.find((c) => c.featured) || collections.value[0]
    selectedCollectionId.value = featured.id
    await loadSelectedCollection()
  } catch {
    collections.value = []
    emit('collections-loaded', 0)
  } finally {
    loadingList.value = false
    await nextTick()
    observeAllTracks()
    syncAllTrackScrolls()
  }
})

onBeforeUnmount(() => {
  trackResizeObserver?.disconnect()
  trackResizeObserver = null
  trackElements.clear()
  window.removeEventListener('resize', syncAllTrackScrolls)
})
</script>

<style scoped>
.tl-curated-board {
  margin-bottom: 1.5rem;
  padding: 1rem 1.15rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.tl-curated-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.tl-curated-head__left,
.tl-curated-head__right {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
  min-width: 0;
  max-width: 100%;
}

.tl-curated-kicker {
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--a-color-muted);
  padding: 2px 6px;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
}

.tl-curated-select-wrap {
  flex: 1 1 14rem;
  min-width: 0;
  max-width: 100%;
}

.tl-curated-sub {
  font-size: 0.78rem;
  color: var(--a-color-muted);
}

.tl-curated-seg {
  display: inline-flex;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  overflow: hidden;
}

.tl-curated-seg__btn {
  border: none;
  background: var(--a-color-bg);
  color: var(--a-color-muted);
  padding: 0.38rem 0.7rem;
  font-size: 0.78rem;
  font-weight: 500;
  cursor: pointer;
}

.tl-curated-seg__btn.is-active {
  background: var(--a-color-fg);
  color: var(--a-color-bg);
}

.tl-curated-map-link {
  display: inline-flex;
  align-items: center;
  padding: 0.35rem 0.7rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--a-color-fg);
  text-decoration: none;
}

.tl-curated-loading {
  padding: 1.5rem 0;
  text-align: center;
  font-size: 0.82rem;
  color: var(--a-color-muted);
}

.tl-tracks-wrap {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.tl-tracks-ruler {
  display: flex;
  justify-content: space-between;
  font-size: 0.74rem;
  color: var(--a-color-muted);
  border-bottom: 1px solid var(--a-color-border-soft);
  padding-bottom: 0.35rem;
}

.tl-tracks-list {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.tl-track-row {
  display: grid;
  grid-template-columns: 12.5rem minmax(0, 1fr);
  gap: 0.75rem;
  align-items: start;
}

.tl-track-label {
  padding: 0.55rem 0.7rem;
  border: 1px solid var(--a-color-border-soft);
  border-left-width: 4px;
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface-muted, #faf9f6);
}

.tl-track-label__title {
  font-size: 0.84rem;
  font-weight: 600;
}

.tl-track-label__meta {
  font-size: 0.72rem;
  color: var(--a-color-muted);
  margin-top: 2px;
}

.tl-track-cards-wrap {
  position: relative;
  min-width: 0;
}

.tl-track-cards {
  display: flex;
  gap: 0.55rem;
  overflow-x: auto;
  padding-bottom: 0.25rem;
}

.tl-track-arrow {
  position: absolute;
  top: 0;
  bottom: 0.25rem;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  padding: 0;
  border: 0;
  color: var(--a-color-text-secondary);
  background: var(--a-color-bg);
  cursor: pointer;
}

.tl-track-arrow:hover {
  color: var(--a-color-fg);
}

.tl-track-arrow--left {
  left: 0;
  background: linear-gradient(to right, var(--a-color-bg) 70%, transparent);
}

.tl-track-arrow--right {
  right: 0;
  background: linear-gradient(to left, var(--a-color-bg) 70%, transparent);
}

.tl-track-arrow:focus-visible {
  outline: 2px solid var(--a-color-primary);
  outline-offset: -2px;
}

.tl-track-card {
  flex: 0 0 13.5rem;
  padding: 0.6rem 0.7rem;
  border: 1px solid var(--a-color-border-soft);
  border-top-width: 3px;
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.tl-track-card:hover,
.tl-track-card.is-selected {
  border-color: var(--a-color-fg);
}

.tl-track-card.is-related {
  background: #fdf8ec;
  border-color: #b4842a;
}

.tl-track-card__top {
  display: flex;
  justify-content: space-between;
  gap: 0.35rem;
  font-size: 0.7rem;
  color: var(--a-color-muted);
}

.tl-track-card__age {
  color: var(--a-color-fg);
  font-weight: 500;
}

.tl-track-card__title {
  font-size: 0.84rem;
  font-weight: 500;
  line-height: 1.35;
}

.tl-track-card__note {
  font-size: 0.73rem;
  color: var(--a-color-muted);
  line-height: 1.4;
}

.tl-causal-hint {
  font-size: 0.75rem;
  color: var(--a-color-muted);
}

.tl-chronicle-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.tl-chronicle-item {
  display: grid;
  grid-template-columns: 10.5rem minmax(0, 1fr);
  gap: 0.75rem;
  padding: 0.7rem 0.85rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  cursor: pointer;
}

.tl-chronicle-item:hover {
  border-color: var(--a-color-fg);
}

.tl-chronicle-item__date {
  font-size: 0.78rem;
  font-weight: 600;
}

.tl-chronicle-item__body h4 {
  margin: 0 0 0.2rem;
  font-size: 0.9rem;
  font-weight: 500;
}

.tl-chronicle-item__body p {
  margin: 0 0 0.25rem;
  font-size: 0.8rem;
  color: var(--a-color-muted);
}

.tl-chronicle-item__meta {
  font-size: 0.74rem;
  color: var(--a-color-muted);
  display: flex;
  gap: 0.4rem;
}

.tl-curated-skeleton {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.tl-curated-skeleton__bar {
  width: 42%;
  height: 2rem;
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface);
}

.tl-curated-skeleton__row {
  width: 100%;
  height: 4.5rem;
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface);
}

@media (max-width: 768px) {
  .tl-track-row,
  .tl-chronicle-item {
    grid-template-columns: 1fr;
  }
}
</style>
