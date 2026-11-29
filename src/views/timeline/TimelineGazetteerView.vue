<template>
  <div class="a-page-xl tl-gazetteer">
    <PPageHeader title="古今地名与历史政权" subtitle="维护历史古地名与现代政区对照、历代诸侯政权起讫与都邑坐标。">
      <template #actions>
        <RouterLink to="/timeline/map">
          <PButton variant="secondary">前往时空地图</PButton>
        </RouterLink>
        <PButton v-if="authStore.isAuthenticated" @click="openCreate">
          {{ activeTab === 'places' ? '新增古今地名' : '新增历史政权' }}
        </PButton>
      </template>
    </PPageHeader>

    <div class="tl-gaz-bar">
      <div class="tl-seg">
        <button
          type="button"
          class="tl-seg__btn"
          :class="{ 'is-active': activeTab === 'places' }"
          @click="activeTab = 'places'"
        >
          古今地名库（{{ places.length }}）
        </button>
        <button
          type="button"
          class="tl-seg__btn"
          :class="{ 'is-active': activeTab === 'polities' }"
          @click="activeTab = 'polities'"
        >
          历史政权（{{ polities.length }}）
        </button>
      </div>
      <PInput v-model="search" placeholder="检索古地名、今地名或政权名…" @keydown.enter="loadData" />
      <PButton size="sm" variant="secondary" @click="loadData">查询</PButton>
    </div>

    <div v-if="loading"><PSkeleton :rows="5" /></div>

    <!-- Places Grid -->
    <template v-else-if="activeTab === 'places'">
      <PEmpty v-if="!places.length" title="未检索到对应地名" description="可调整关键词或新建古今地名条目。" />
      <div v-else class="tl-gaz-grid">
        <article v-for="pl in places" :key="pl.id" class="tl-gaz-card">
          <div class="tl-gaz-card__head">
            <h3>{{ pl.canonical_name }}</h3>
            <span class="tl-badge">今{{ pl.modern_name }}</span>
          </div>
          <div class="tl-gaz-card__meta">
            <span>{{ pl.modern_admin_path || '政区待补充' }}</span>
            <span>{{ pl.latitude.toFixed(2) }}°N, {{ pl.longitude.toFixed(2) }}°E</span>
          </div>
          <p v-if="pl.description" class="tl-gaz-card__desc">{{ pl.description }}</p>
          <div class="tl-gaz-card__actions">
            <PButton v-if="authStore.isAuthenticated" size="sm" variant="secondary" @click="openEditPlace(pl)">编辑</PButton>
            <PButton size="sm" variant="secondary" @click="openHistory('place', pl.id, pl.canonical_name)">版本</PButton>
          </div>
        </article>
      </div>
    </template>

    <!-- Polities Grid -->
    <template v-else>
      <PEmpty v-if="!polities.length" title="未检索到对应政权" description="可调整关键词或新建历史政权条目。" />
      <div v-else class="tl-gaz-grid">
        <article v-for="pol in polities" :key="pol.id" class="tl-gaz-card">
          <div class="tl-gaz-card__head">
            <span class="tl-swatch" :style="{ background: pol.color_hex }" />
            <h3>{{ pol.name }}</h3>
            <span class="tl-badge">{{ formatHistoricalYear(pol.start_year) }} — {{ formatHistoricalYear(pol.end_year) }}</span>
          </div>
          <p v-if="pol.description" class="tl-gaz-card__desc">{{ pol.description }}</p>
          <div class="tl-gaz-card__actions">
            <RouterLink :to="`/timeline/map?year=${pol.start_year}`" class="tl-link">地图查看</RouterLink>
            <PButton v-if="authStore.isAuthenticated" size="sm" variant="secondary" @click="openEditPolity(pol)">编辑</PButton>
            <PButton size="sm" variant="secondary" @click="openHistory('polity', pol.id, pol.name)">版本</PButton>
          </div>
        </article>
      </div>
    </template>

    <!-- Place / Polity Create & Edit Sheet -->
    <PSheet
      :show="editorOpen"
      mode="partial"
      partial-width="var(--a-comment-sheet-width)"
      close-type="header"
      :title="editorTitle"
      @close="editorOpen = false"
    >
      <div class="tl-gaz-form">
        <template v-if="activeTab === 'places'">
          <PInput v-model="placeForm.canonical_name" label="历史常用古地名 *" placeholder="如：新田、洛邑" />
          <PInput v-model="placeForm.modern_name" label="对应今地名 *" placeholder="如：侯马、洛阳" />
          <PInput v-model="placeForm.modern_admin_path" label="现代政区" placeholder="如：山西省临汾市侯马市" />
          <div class="tl-row-2">
            <PInput v-model="placeForm.latitude" type="number" label="纬度 *" placeholder="35.62" />
            <PInput v-model="placeForm.longitude" type="number" label="经度 *" placeholder="111.37" />
          </div>
          <PTextarea v-model="placeForm.description" :rows="3" label="沿革简介" placeholder="简述该地历代建制与重要地位" />
          <TimelineSourcesEditor v-model="placeForm.sources" required />
          <PInput v-if="editingId" v-model="placeForm.change_summary" label="修改原因 *" placeholder="说明本次修订依据" />
        </template>

        <template v-else>
          <PInput v-model="polityForm.name" label="政权名称 *" placeholder="如：晋国、楚国" />
          <div class="tl-row-2">
            <PInput v-model="polityForm.start_year" type="number" label="起始年份（前为负）*" placeholder="-770" />
            <PInput v-model="polityForm.end_year" type="number" label="结束年份（前为负）*" placeholder="-376" />
          </div>
          <PInput v-model="polityForm.color_hex" label="地图标识色" placeholder="#7a3e65" />
          <PTextarea v-model="polityForm.description" :rows="3" label="政权简介" placeholder="简述国姓、疆域与兴衰脉络" />
          <TimelineSourcesEditor v-model="polityForm.sources" required />
          <PInput v-if="editingId" v-model="polityForm.change_summary" label="修改原因 *" placeholder="说明本次修订依据" />
        </template>

        <p v-if="formError" class="tl-error">{{ formError }}</p>
        <div class="tl-form-actions">
          <PButton variant="secondary" @click="editorOpen = false">取消</PButton>
          <PButton :disabled="saving" @click="saveEntry">{{ saving ? '保存中…' : '保存' }}</PButton>
        </div>
      </div>
    </PSheet>

    <TimelineEntityHistorySheet
      :show="Boolean(historyTarget)"
      :target-kind="historyTarget?.kind || 'place'"
      :target-id="historyTarget?.id || ''"
      :target-title="historyTarget?.title || ''"
      @close="historyTarget = null"
      @reverted="loadData"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import PButton from '@/components/ui/PButton.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PInput from '@/components/ui/PInput.vue'
import PPageHeader from '@/components/ui/PPageHeader.vue'
import PSheet from '@/components/ui/PSheet.vue'
import PSkeleton from '@/components/ui/PSkeleton.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import TimelineEntityHistorySheet from '@/components/timeline/TimelineEntityHistorySheet.vue'
import TimelineSourcesEditor from '@/components/timeline/TimelineSourcesEditor.vue'
import { timelineWikiApi } from '@/api/timeline/wiki'
import { useAuthStore } from '@/stores/auth'
import type { TimelinePlace, TimelinePolity, TimelineSourceItem } from '@/types/timeline'
import { formatHistoricalYear } from '@/utils/historicalDate'

const route = useRoute()
const authStore = useAuthStore()
const activeTab = ref<'places' | 'polities'>('places')
const search = ref('')
const loading = ref(false)
const places = ref<TimelinePlace[]>([])
const polities = ref<TimelinePolity[]>([])

const editorOpen = ref(false)
const editingId = ref('')
const saving = ref(false)
const formError = ref('')
const historyTarget = ref<{ kind: 'place' | 'polity'; id: string; title: string } | null>(null)

const placeForm = ref({
  canonical_name: '',
  modern_name: '',
  modern_admin_path: '',
  latitude: '',
  longitude: '',
  description: '',
  sources: [{ title: '', source_type: 'atlas' }] as TimelineSourceItem[],
  change_summary: '',
})

const polityForm = ref({
  name: '',
  start_year: '-770',
  end_year: '-403',
  color_hex: '#7a3e65',
  description: '',
  sources: [{ title: '', source_type: 'classical' }] as TimelineSourceItem[],
  change_summary: '',
})

const editorTitle = computed(() => {
  if (activeTab.value === 'places') return editingId.value ? '编辑古今地名' : '新增古今地名'
  return editingId.value ? '编辑历史政权' : '新增历史政权'
})

async function loadData() {
  loading.value = true
  try {
    const [plRes, polRes] = await Promise.all([
      timelineWikiApi.listPlaces({ search: search.value, limit: 100 }),
      timelineWikiApi.listPolities({ search: search.value, limit: 100 }),
    ])
    places.value = plRes.data || []
    polities.value = polRes.data || []
  } finally {
    loading.value = false
  }
}

function openCreate() {
  editingId.value = ''
  formError.value = ''
  placeForm.value = {
    canonical_name: '',
    modern_name: '',
    modern_admin_path: '',
    latitude: '',
    longitude: '',
    description: '',
    sources: [{ title: '', source_type: 'atlas' }],
    change_summary: '',
  }
  polityForm.value = {
    name: '',
    start_year: '-770',
    end_year: '-403',
    color_hex: '#7a3e65',
    description: '',
    sources: [{ title: '', source_type: 'classical' }],
    change_summary: '',
  }
  editorOpen.value = true
}

function openEditPlace(pl: TimelinePlace) {
  activeTab.value = 'places'
  editingId.value = pl.id
  formError.value = ''
  placeForm.value = {
    canonical_name: pl.canonical_name,
    modern_name: pl.modern_name,
    modern_admin_path: pl.modern_admin_path || '',
    latitude: String(pl.latitude),
    longitude: String(pl.longitude),
    description: pl.description || '',
    sources: pl.sources?.length ? pl.sources.map((s) => ({ ...s })) : [{ title: '', source_type: 'atlas' }],
    change_summary: '',
  }
  editorOpen.value = true
}

function openEditPolity(pol: TimelinePolity) {
  activeTab.value = 'polities'
  editingId.value = pol.id
  formError.value = ''
  polityForm.value = {
    name: pol.name,
    start_year: String(pol.start_year),
    end_year: String(pol.end_year),
    color_hex: pol.color_hex || '#7a3e65',
    description: pol.description || '',
    sources: pol.sources?.length ? pol.sources.map((s) => ({ ...s })) : [{ title: '', source_type: 'classical' }],
    change_summary: '',
  }
  editorOpen.value = true
}

function openHistory(kind: 'place' | 'polity', id: string, title: string) {
  historyTarget.value = { kind, id, title }
}

async function saveEntry() {
  formError.value = ''
  saving.value = true
  try {
    if (activeTab.value === 'places') {
      const validSources = placeForm.value.sources.filter((s) => s.title.trim())
      if (!validSources.length) throw new Error('请至少填写一条史料出处。')
      const payload = {
        canonical_name: placeForm.value.canonical_name.trim(),
        modern_name: placeForm.value.modern_name.trim(),
        modern_admin_path: placeForm.value.modern_admin_path.trim(),
        latitude: Number(placeForm.value.latitude),
        longitude: Number(placeForm.value.longitude),
        description: placeForm.value.description.trim(),
        sources: validSources,
        change_summary: placeForm.value.change_summary.trim(),
      }
      if (editingId.value) await timelineWikiApi.updatePlace(editingId.value, payload)
      else await timelineWikiApi.createPlace(payload)
    } else {
      const validSources = polityForm.value.sources.filter((s) => s.title.trim())
      if (!validSources.length) throw new Error('请至少填写一条史料出处。')
      const payload = {
        name: polityForm.value.name.trim(),
        start_year: Number(polityForm.value.start_year),
        end_year: Number(polityForm.value.end_year),
        color_hex: polityForm.value.color_hex.trim() || '#7a3e65',
        description: polityForm.value.description.trim(),
        sources: validSources,
        change_summary: polityForm.value.change_summary.trim(),
      }
      if (editingId.value) await timelineWikiApi.updatePolity(editingId.value, payload)
      else await timelineWikiApi.createPolity(payload)
    }
    editorOpen.value = false
    await loadData()
  } catch (err) {
    formError.value = err instanceof Error ? err.message : '保存失败，请检查填写内容。'
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  if (route.query.polity) activeTab.value = 'polities'
  void loadData()
})
</script>

<style scoped>
.tl-gazetteer { padding-bottom: 4rem; }
.tl-gaz-bar { display: flex; gap: 0.75rem; align-items: center; flex-wrap: wrap; margin-bottom: 1.25rem; }
.tl-seg { display: inline-flex; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); overflow: hidden; }
.tl-seg__btn { border: none; background: var(--a-color-bg); color: var(--a-color-muted); padding: 0.45rem 0.85rem; font-size: 0.8rem; font-weight: 500; cursor: pointer; }
.tl-seg__btn.is-active { background: var(--a-color-fg); color: var(--a-color-bg); }
.tl-gaz-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(18rem, 1fr)); gap: 0.85rem; }
.tl-gaz-card { padding: 1rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-card); background: var(--a-color-bg); display: flex; flex-direction: column; gap: 0.45rem; }
.tl-gaz-card__head { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
.tl-gaz-card__head h3 { margin: 0; font-size: 0.98rem; font-weight: 500; }
.tl-badge { font-size: 0.72rem; padding: 1px 6px; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); color: var(--a-color-muted); }
.tl-swatch { width: 0.65rem; height: 0.65rem; border-radius: 2px; }
.tl-gaz-card__meta { display: flex; justify-content: space-between; font-size: 0.75rem; color: var(--a-color-muted); gap: 0.5rem; }
.tl-gaz-card__desc { margin: 0; font-size: 0.82rem; color: var(--a-color-muted); line-height: 1.55; flex: 1; }
.tl-gaz-card__actions { display: flex; align-items: center; gap: 0.5rem; padding-top: 0.25rem; }
.tl-link { font-size: 0.78rem; color: var(--a-color-fg); text-decoration: underline; margin-right: auto; }
.tl-gaz-form { padding: 1.25rem; display: flex; flex-direction: column; gap: 0.85rem; }
.tl-row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0.65rem; }
.tl-form-actions { display: flex; justify-content: flex-end; gap: 0.6rem; padding-top: 0.5rem; }
.tl-error { margin: 0; color: var(--a-color-danger); font-size: 0.8rem; }
</style>
