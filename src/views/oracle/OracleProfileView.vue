<template>
  <section class="oracle-profile">
    <div class="oracle-profile-bar">
      <span class="oracle-muted">
        {{ auth.isAuthenticated ? '已同步至当前账号' : '访客本地保存' }}
      </span>
      <div class="oracle-profile-bar__actions">
        <PButton v-if="!auth.isAuthenticated" size="sm" :to="{ path: '/login', query: { redirect: '/oracle/profile' } }">
          登录同步
        </PButton>
        <PButton v-else :disabled="!store.ready" size="sm" variant="secondary" @click="importGuest">合并访客</PButton>
        <PButton :disabled="!store.ready" size="sm" variant="secondary" @click="exportProfile">导出备份</PButton>
        <PButton :disabled="!store.ready" size="sm" variant="secondary" @click="fileInput?.click()">导入备份</PButton>
        <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="importFile" />
      </div>
    </div>
    <PActionFeedback :message="feedback" />

    <div class="oracle-profile-stats" role="group" aria-label="记录类别">
      <button
        v-for="tile in profileStatTiles"
        :key="tile.value"
        type="button"
        class="oracle-stat-chip"
        :class="{ 'is-active': profileFilter === tile.value }"
        :aria-pressed="profileFilter === tile.value"
        :data-testid="`oracle-profile-tile-${tile.value}`"
        @click="profileFilter = tile.value"
      >
        <span>{{ tile.label }}</span>
        <strong>{{ tile.count }}</strong>
      </button>
    </div>

    <div v-if="profileFilter === 'favorites'" class="oracle-profile-fav-switch">
      <PSegmentedControl
        v-model="profileFavKind"
        :options="profileFavKindOptions"
        aria-label="收藏分类"
      />
    </div>

    <div class="oracle-profile-controls">
      <PSearchInput
        v-model="profileQuery"
        :placeholder="profileFilter === 'favorites' ? '按编号、片号、释字或收藏日期查询（如 H2 / 2026-12-25）' : '搜索编号、释字或笔记内容'"
        :show-action-button="false"
      />
      <PSelect
        v-if="profileFilter === 'favorites'"
        v-model="profileFavSort"
        :options="profileFavSortOptions"
        label="排序"
      />
    </div>

    <template v-if="profileFilter === 'favorites' && profileFavKind === 'plates'">
      <div class="oracle-research-grid" data-testid="oracle-favorite-plates-grid">
        <article v-for="pl in favoritePlatesFiltered.slice(0, personalLimit)" :key="pl.document_id" class="oracle-record oracle-fav-card">
          <RouterLink
            :to="{ path: '/oracle/catalog', query: { tab: 'plates', pq: pl.rubbing_name } }"
            class="oracle-candidate-title"
          >
            <OracleGlyphImage
              :src="pl.entry_id ? oracleImage(pl.entry_id, pl.sample_ordinal ?? 0, 'rubbing', 'thumb', true) : ''"
              width="72"
              height="72"
              :alt="`${pl.rubbing_name} 甲片`"
              :fallback-text="pl.rubbing_name"
            />
            <div>
              <strong>{{ pl.rubbing_name }}</strong>
              <small class="oracle-fav-meta">{{ formatFavoriteTime(pl.favorited_at) }}</small>
              <small v-if="pl.preview_gloss" class="oracle-fav-meta">{{ pl.preview_gloss }}</small>
            </div>
          </RouterLink>
          <div class="oracle-fav-card__foot">
            <span class="oracle-fav-id">{{ pl.document_id }}</span>
            <PButton size="sm" variant="ghost" @click="unfavoritePlate(pl.document_id)">取消收藏</PButton>
          </div>
        </article>
      </div>
      <PButton v-if="personalLimit < favoritePlatesFiltered.length" variant="secondary" @click="personalLimit += 24">
        加载更多
      </PButton>
      <PEmpty v-if="!favoritePlatesFiltered.length" title="暂无收藏甲片" />
    </template>

    <template v-else>
      <div class="oracle-research-grid" data-testid="oracle-profile-records-grid">
        <article v-for="id in personalIds.slice(0, personalLimit)" :key="id" class="oracle-record oracle-fav-card">
          <RouterLink :to="{ path: '/oracle/entry', query: { id, n: '0', from: 'profile' } }" class="oracle-candidate-title">
            <OracleGlyphImage
              :src="oracleImage(id)"
              width="72"
              height="72"
              alt="字形记录"
              :fallback-text="store.profile.meta[id]?.display || '字'"
            />
            <div>
              <strong>{{ store.profile.meta[id]?.display || store.profile.reviews[id]?.question.reference || '未注字形' }}</strong>
              <small>{{ profileRecordSummary(id) }}</small>
              <small v-if="profileFilter === 'favorites'" class="oracle-fav-meta">
                {{ formatFavoriteTime(store.profile.favorited_at?.[id]) }}
              </small>
            </div>
          </RouterLink>
          <p v-if="store.profile.notes[id]">{{ store.profile.notes[id] }}</p>
          <p v-if="store.profile.dossiers[id]">
            {{ store.profile.dossiers[id].claim }} · {{ store.profile.dossiers[id].evidence.length }} 条证据
          </p>
          <p v-if="store.profile.reviews[id]" class="oracle-muted">
            已练 {{ store.profile.reviews[id].attempts }} 次 · 错 {{ store.profile.reviews[id].errors }} 次
          </p>
          <div v-if="profileFilter === 'favorites'" class="oracle-fav-card__foot">
            <span class="oracle-fav-id">{{ id }}</span>
            <PButton size="sm" variant="ghost" @click="unfavoriteEntry(id)">取消收藏</PButton>
          </div>
        </article>
      </div>
      <PButton v-if="personalLimit < personalIds.length" variant="secondary" @click="personalLimit += 24">
        加载更多
      </PButton>
      <PEmpty v-if="!personalIds.length" title="暂无记录" />
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useOracleStore } from '@/stores/oracle'
import PActionFeedback from '@/components/ui/PActionFeedback.vue'
import PButton from '@/components/ui/PButton.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PSearchInput from '@/components/ui/PSearchInput.vue'
import PSegmentedControl from '@/components/ui/PSegmentedControl.vue'
import PSelect from '@/components/ui/PSelect.vue'
import OracleGlyphImage from '@/components/oracle/OracleGlyphImage.vue'
import { oracleImage } from '@/api/oracle'
import {
  formatFavoriteTime,
  parsePlateNumber,
  toggleFavoriteEntry,
  toggleFavoritePlate,
} from './profileData'

const auth = useAuthStore()
const store = useOracleStore()

const fileInput = ref<HTMLInputElement | null>(null)
const feedback = ref('')
const profileFilter = ref('favorites')
const profileFavKind = ref<'glyphs' | 'plates'>('glyphs')
const profileFavSort = ref<'time_desc' | 'time_asc' | 'id_asc' | 'id_desc'>('time_desc')
const profileQuery = ref('')
const personalLimit = ref(24)

const profileFavKindOptions = [
  { value: 'glyphs' as const, label: '字形', testid: 'oracle-profile-fav-glyphs' },
  { value: 'plates' as const, label: '甲片', testid: 'oracle-profile-fav-plates' },
]
const profileFavSortOptions = [
  { value: 'time_desc', label: '收藏时间新到旧' },
  { value: 'time_asc', label: '收藏时间旧到新' },
  { value: 'id_asc', label: '编号正序' },
  { value: 'id_desc', label: '编号倒序' },
]

const reviewRows = computed(() => Object.values(store.profile.reviews))
const dueCount = computed(() => reviewRows.value.filter((r) => r.due <= Date.now()).length)
const wrongCount = computed(() => reviewRows.value.filter((r) => r.errors > 0).length)

const profileStatTiles = computed(() => [
  { value: 'favorites', label: '收藏', count: store.profile.favorites.length + (store.profile.favorite_plates?.length || 0) },
  { value: 'learned', label: '已学', count: store.profile.learned.length },
  { value: 'notes', label: '笔记', count: Object.keys(store.profile.notes).length },
  { value: 'wrong', label: '错题', count: wrongCount.value },
  { value: 'due', label: '待复习', count: dueCount.value },
  { value: 'research', label: '研究', count: Object.keys(store.profile.dossiers).length },
])

const favoritePlatesFiltered = computed(() => {
  const q = profileQuery.value.trim().toLowerCase()
  const list = [...(store.profile.favorite_plates || [])].filter((pl) => {
    if (!q) return true
    return [pl.document_id, pl.rubbing_name, pl.preview_gloss, formatFavoriteTime(pl.favorited_at)]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(q)
  })
  list.sort((a, b) => {
    if (profileFavSort.value === 'id_asc') {
      const diff = parsePlateNumber(a.rubbing_name) - parsePlateNumber(b.rubbing_name)
      return diff !== 0 ? diff : a.rubbing_name.localeCompare(b.rubbing_name)
    }
    if (profileFavSort.value === 'id_desc') {
      const diff = parsePlateNumber(b.rubbing_name) - parsePlateNumber(a.rubbing_name)
      return diff !== 0 ? diff : b.rubbing_name.localeCompare(a.rubbing_name)
    }
    const ta = a.favorited_at || 0
    const tb = b.favorited_at || 0
    if (profileFavSort.value === 'time_asc') {
      if (!ta && !tb) return a.rubbing_name.localeCompare(b.rubbing_name)
      if (!ta) return 1
      if (!tb) return -1
      return ta - tb
    }
    if (!ta && !tb) return a.rubbing_name.localeCompare(b.rubbing_name)
    if (!ta) return 1
    if (!tb) return -1
    return tb - ta
  })
  return list
})

const personalIds = computed(() => {
  const p = store.profile
  const f = profileFilter.value
  const ids =
    f === 'favorites'
      ? [...p.favorites]
      : f === 'learned'
        ? p.learned
        : f === 'notes'
          ? Object.keys(p.notes)
          : f === 'research'
            ? Object.keys(p.dossiers)
            : Object.keys(p.reviews).filter((id) =>
                f === 'wrong' ? p.reviews[id].errors > 0 : p.reviews[id].due <= Date.now(),
              )
  const q = profileQuery.value.trim().toLowerCase()
  const filtered = ids.filter((id) => {
    if (!q) return true
    const favTime = f === 'favorites' ? formatFavoriteTime(p.favorited_at?.[id]) : ''
    return [id, p.meta[id]?.display, p.notes[id], p.dossiers[id]?.claim, p.reviews[id]?.question.reference, favTime]
      .join(' ')
      .toLowerCase()
      .includes(q)
  })
  if (f === 'favorites') {
    filtered.sort((a, b) => {
      if (profileFavSort.value === 'id_asc') return a.localeCompare(b)
      if (profileFavSort.value === 'id_desc') return b.localeCompare(a)
      const ta = p.favorited_at?.[a] || 0
      const tb = p.favorited_at?.[b] || 0
      if (profileFavSort.value === 'time_asc') {
        if (!ta && !tb) return a.localeCompare(b)
        if (!ta) return 1
        if (!tb) return -1
        return ta - tb
      }
      if (!ta && !tb) return a.localeCompare(b)
      if (!ta) return 1
      if (!tb) return -1
      return tb - ta
    })
  }
  return filtered
})

watch([profileQuery, profileFilter, profileFavKind, profileFavSort], () => {
  personalLimit.value = 24
})

function profileRecordSummary(id: string): string {
  const tags: string[] = []
  if (store.profile.favorites.includes(id)) tags.push('已收藏')
  if (store.profile.learned.includes(id)) tags.push('已学')
  if (store.profile.notes[id]) tags.push('笔记')
  if (store.profile.dossiers[id]) tags.push('研究')
  return tags.join(' · ') || '学习记录'
}

function unfavoriteEntry(id: string) {
  store.edit((p) => {
    toggleFavoriteEntry(p, { id, display: p.meta[id]?.display || '' })
  })
}

function unfavoritePlate(documentId: string) {
  store.edit((p) => {
    toggleFavoritePlate(p, { document_id: documentId, rubbing_name: documentId })
  })
}

function exportProfile() {
  const blob = new Blob([JSON.stringify(store.profile, null, 2)], { type: 'application/json' })
  const u = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = u
  a.download = 'oracle-study-backup.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(u), 1000)
}

function errText(e: unknown) {
  return e instanceof Error ? e.message : '操作失败，请重试'
}

function importGuest() {
  try {
    store.importGuest()
    feedback.value = '访客档案已合并'
  } catch (e) {
    feedback.value = errText(e)
  }
}

async function importFile(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  if (!f) return
  try {
    if (f.size > 4 * 1024 * 1024) throw Error('备份超过 4 MB')
    store.importBackup(JSON.parse(await f.text()))
    feedback.value = '已合并备份，保留已有冲突记录'
  } catch (e) {
    feedback.value = errText(e)
  } finally {
    input.value = ''
  }
}
</script>

<style scoped>
.oracle-profile {
  display: grid;
  gap: 0.75rem;
}

.oracle-muted {
  color: var(--a-color-text-secondary);
  font-size: 0.85rem;
}

.oracle-profile-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.oracle-profile-bar__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.oracle-profile-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(100px, 1fr));
  gap: 0.6rem;
}

.oracle-stat-chip {
  display: grid;
  justify-items: start;
  gap: 0.2rem;
  padding: 0.7rem 0.8rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: var(--a-color-surface);
  cursor: pointer;
  text-align: left;
  transition: border-color var(--a-motion-micro, 0.15s) ease;
}

.oracle-stat-chip:hover {
  border-color: var(--a-color-fg);
}

.oracle-stat-chip.is-active {
  border-color: var(--a-color-fg);
  background: var(--a-color-bg);
}

.oracle-stat-chip span {
  font-size: 0.75rem;
  color: var(--a-color-muted);
}

.oracle-stat-chip strong {
  font-size: 1.25rem;
  font-weight: 500;
  color: var(--a-color-text);
}

.oracle-profile-fav-switch {
  display: flex;
  align-items: center;
}

.oracle-profile-controls {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.65rem;
  align-items: end;
}

.oracle-research-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
  gap: 0.75rem;
}

.oracle-record {
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  padding: 0.75rem;
  min-width: 0;
  overflow-wrap: anywhere;
  background: var(--a-color-bg);
}

.oracle-record p {
  white-space: pre-wrap;
  margin: 0.5rem 0;
}

.oracle-fav-card {
  display: grid;
  gap: 0.5rem;
}

.oracle-candidate-title {
  display: flex;
  gap: 0.75rem;
  align-items: center;
  color: inherit;
  text-decoration: none;
}

.oracle-candidate-title img {
  flex-shrink: 0;
}

.oracle-candidate-title small {
  display: block;
  color: var(--a-color-muted);
  font-size: 0.75rem;
}

.oracle-fav-meta {
  display: block;
  font-size: 0.75rem;
  color: var(--a-color-muted);
}

.oracle-fav-card__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-top: 0.35rem;
  border-top: 1px solid var(--a-color-border-soft);
}

.oracle-fav-id {
  font-size: 0.72rem;
  color: var(--a-color-muted);
  font-variant-numeric: tabular-nums;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 640px) {
  .oracle-profile-controls {
    grid-template-columns: 1fr;
  }
}
</style>
