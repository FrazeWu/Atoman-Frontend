<template>
  <div class="oracle-catalog">
    <div class="oracle-catalog__top">
      <PSegmentedControl
        v-model="activeTab"
        :options="tabOptions"
        aria-label="字库视图"
      />
      <div class="oracle-catalog__top-actions">
        <PButton
          variant="secondary"
          size="sm"
          data-testid="oracle-catalog-export"
          @click="exportModalOpen = true"
        >
          <Download :size="13" aria-hidden="true" />
          <span>下载全库</span>
        </PButton>
        <PButton
          variant="secondary"
          size="sm"
          data-testid="oracle-catalog-random"
          @click="openRandomGlyph"
        >
          随机一字
        </PButton>
      </div>
    </div>

    <OracleExportModal v-model="exportModalOpen" />

    <template v-if="activeTab === 'glyphs'">
      <p v-if="stats" class="oracle-catalog__stats">
        收录 {{ stats.entries.toLocaleString() }} 条字形 · {{ stats.samples.toLocaleString() }} 个拓片字例
      </p>

      <PSearchInput
        v-model="query"
        placeholder="输入汉字或甲片著录号（如 H10038）"
        :loading="loading"
        @search="searchGlyphs"
        @clear="searchGlyphs"
      />

      <div class="oracle-catalog__filters">
        <PSelect v-model="status" :options="statusOptions" label="标注状态" @update:model-value="searchGlyphs" />
        <PSelect v-model="origin" :options="originOptions" label="来源" @update:model-value="searchGlyphs" />
        <PSelect v-model="sort" :options="sortOptions" label="排序" @update:model-value="searchGlyphs" />
      </div>

      <p v-if="downloadNotice" role="status" class="oracle-catalog__notice">{{ downloadNotice }}</p>
      <p v-if="error" class="oracle-catalog__error" role="alert">{{ error }}</p>
      <p v-else-if="loading" role="status" class="oracle-catalog__status">正在检索字形…</p>

      <div v-if="items.length" class="oracle-catalog__grid">
        <RouterLink
          v-for="(item, idx) in items"
          :key="item.id"
          class="oracle-glyph oracle-glyph-card"
          :to="entryLink(item.id)"
        >
          <span class="oracle-glyph-card__seq">#{{ (page - 1) * limit + idx + 1 }}</span>
          <span class="oracle-glyph-card__origin">{{ originTag(item.origin) }}</span>
          <div class="oracle-glyph-card__frame">
            <OracleGlyphImage
              :src="oracleImage(item.id)"
              :alt="`${item.display || item.label || '甲骨'} 字形`"
              width="100%"
              height="100%"
              :fallback-text="item.display || item.label"
            />
          </div>
          <strong class="oracle-glyph-card__char">{{ item.display || item.label }}</strong>
          <span class="oracle-glyph-card__gloss" :class="{ 'is-empty': !glossText(item) }">
            {{ glossText(item) || '暂无参考释文' }}
          </span>
          <span
            v-if="item.gloss"
            class="oracle-glyph-card__dict"
            :title="`${item.gloss.pinyin ? item.gloss.pinyin + ' · ' : ''}${item.gloss.gloss}（${oracleGlossSourceLabel(item.gloss.source)}）`"
          >
            {{ oracleGlossSourceLabel(item.gloss.source) }}：{{ item.gloss.gloss }}
          </span>
          <div class="oracle-glyph-card__foot">
            <small class="oracle-glyph-card__meta">
              {{ item.occurrence_count }} 字例<template v-if="item.document_count > 0"> · {{ item.document_count }} 版</template>
            </small>
            <div class="oracle-card-actions">
              <button
                type="button"
                class="oracle-download-icon oracle-fav-icon"
                :class="{ 'is-active': isGlyphFavorited(item.id) }"
                :aria-label="`${isGlyphFavorited(item.id) ? '取消收藏' : '收藏'} ${item.display || item.label}`"
                :aria-pressed="isGlyphFavorited(item.id)"
                :title="isGlyphFavorited(item.id) ? '取消收藏' : '收藏'"
                :disabled="!oracleStore.ready"
                data-testid="oracle-glyph-fav"
                @click.prevent.stop="toggleGlyphFav(item)"
              >
                <Bookmark :size="13" :fill="isGlyphFavorited(item.id) ? 'currentColor' : 'none'" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="oracle-download-icon"
                :aria-label="`下载 ${item.display || item.label} 图片`"
                title="下载"
                data-testid="oracle-glyph-download"
                @click.prevent.stop="downloadGlyph(item, (page - 1) * limit + idx + 1)"
              >
                <Download :size="13" aria-hidden="true" />
              </button>
            </div>
          </div>
        </RouterLink>
      </div>
      <PEmpty v-else-if="!loading && !error" title="未找到字形" description="试试更换现代汉字或甲片著录号。" />
      <PaginationBar :meta="pageMeta" :loading="loading" @change="changePage" />
    </template>

    <template v-else>
      <div class="oracle-plate-toolbar">
        <PSearchInput
          v-model="plateQuery"
          placeholder="输入甲片著录号（如 H10038）"
          :loading="plateLoading"
          @search="searchPlates"
          @clear="resetPlates"
        />
        <PSelect v-model="plateSort" :options="plateSortOptions" label="排序" @update:model-value="searchPlates" />
      </div>

      <p v-if="plateTotal > 0" class="oracle-catalog__stats">
        共 {{ plateTotal.toLocaleString() }} 块甲片
      </p>
      <p v-if="downloadNotice" role="status" class="oracle-catalog__notice">{{ downloadNotice }}</p>
      <p v-if="plateError" class="oracle-catalog__error" role="alert">{{ plateError }}</p>
      <p v-else-if="plateLoading && !plates.length" role="status" class="oracle-catalog__status">
        正在加载甲片…
      </p>

      <section v-if="selectedPlate" class="oracle-plate-preview" data-testid="oracle-plate-detail">
        <div class="oracle-plate-preview__head">
          <div>
            <h3 class="oracle-plate-preview__title">
              {{ selectedPlate.rubbing_name }}
            </h3>
            <p class="oracle-plate-preview__meta">
              {{ [selectedPlate.sentences[0]?.group_category, `${selectedPlate.sentences.length} 条卜辞`, `${selectedPlateTokenCount} 字`].filter(Boolean).join(' · ') }}
            </p>
          </div>
          <div class="oracle-plate-preview__actions">
            <PButton
              :variant="isPlateFavorited(selectedPlate.document_id) ? 'primary' : 'secondary'"
              size="sm"
              :disabled="!oracleStore.ready"
              data-testid="oracle-plate-detail-fav"
              @click="togglePlateFav(selectedPlate)"
            >
              <Bookmark :size="13" :fill="isPlateFavorited(selectedPlate.document_id) ? 'currentColor' : 'none'" aria-hidden="true" />
              <span>{{ isPlateFavorited(selectedPlate.document_id) ? '已收藏' : '收藏' }}</span>
            </PButton>
            <PButton
              variant="secondary"
              size="sm"
              data-testid="oracle-plate-download-gloss"
              @click="downloadPlateGloss(selectedPlate)"
            >
              <Download :size="13" aria-hidden="true" />
              <span>下载释文</span>
            </PButton>
            <PButton
              v-if="selectedPlate.entry_id"
              variant="secondary"
              size="sm"
              :to="entryLink(selectedPlate.entry_id, selectedPlate.sample_ordinal)"
            >
              查看首字档案
            </PButton>
            <PButton variant="ghost" size="sm" @click="selectedPlate = null">
              收起
            </PButton>
          </div>
        </div>

        <div v-if="selectedPlate.sentences.length" class="oracle-plate-preview__gloss">
          <span class="oracle-plate-preview__gloss-label">释文</span>
          <div class="oracle-plate-preview__sentences">
            <div v-for="sent in selectedPlate.sentences" :key="sent.sentence_id" class="oracle-plate-preview__tokens">
              <template v-for="tok in sent.tokens" :key="tok.token_id">
                <RouterLink
                  v-if="tok.entry_id"
                  :to="entryLink(tok.entry_id, tok.sample_ordinal ?? 0)"
                  class="oracle-token-chip"
                  :title="tok.reference_candidates?.join(' / ') || '查看字形'"
                >
                  {{ tok.reference_candidates?.[0] || '？' }}
                </RouterLink>
                <span v-else class="oracle-token-chip is-static">
                  {{ tok.reference_candidates?.[0] || '？' }}
                </span>
              </template>
            </div>
          </div>
        </div>

        <div class="oracle-plate-preview__images" :class="{ 'is-single': !selectedPlate.has_facsimile }">
          <div class="oracle-plate-preview__pane">
            <div class="oracle-plate-preview__pane-head">
              <span class="oracle-plate-preview__pane-label">整版拓片（按住 3× 放大）</span>
              <PButton
                v-if="selectedPlate.entry_id"
                variant="ghost"
                size="sm"
                data-testid="oracle-plate-download-rubbing"
                @click="downloadPlateImage(selectedPlate, 'rubbing')"
              >
                <Download :size="13" aria-hidden="true" />
                <span>下载拓片</span>
              </PButton>
            </div>
            <div class="oracle-plate-preview__frame">
              <OracleLoupeSurface
                :src="oracleImage(selectedPlate.entry_id, selectedPlate.sample_ordinal, 'rubbing', 'large', true)"
                :zoom-src="oracleImage(selectedPlate.entry_id, selectedPlate.sample_ordinal, 'rubbing', 'full', true)"
                :alt="`${selectedPlate.rubbing_name} 整版拓片`"
                :zoom="3"
                :fallback-text="selectedPlate.rubbing_name"
              />
            </div>
          </div>

          <div v-if="selectedPlate.has_facsimile" class="oracle-plate-preview__pane">
            <div class="oracle-plate-preview__pane-head">
              <span class="oracle-plate-preview__pane-label">整版摹本（按住 3× 放大）</span>
              <PButton
                v-if="selectedPlate.entry_id"
                variant="ghost"
                size="sm"
                data-testid="oracle-plate-download-facsimile"
                @click="downloadPlateImage(selectedPlate, 'facsimile')"
              >
                <Download :size="13" aria-hidden="true" />
                <span>下载摹本</span>
              </PButton>
            </div>
            <div class="oracle-plate-preview__frame">
              <OracleLoupeSurface
                :src="oracleImage(selectedPlate.entry_id, selectedPlate.sample_ordinal, 'facsimile', 'large', true)"
                :zoom-src="oracleImage(selectedPlate.entry_id, selectedPlate.sample_ordinal, 'facsimile', 'full', true)"
                :alt="`${selectedPlate.rubbing_name} 整版摹本`"
                :zoom="3"
                :fallback-text="selectedPlate.rubbing_name"
              />
            </div>
          </div>
        </div>
      </section>

      <div v-if="plates.length" class="oracle-plate-grid" data-testid="oracle-plate-grid">
        <article
          v-for="(plate, idx) in plates"
          :key="plate.document_id"
          class="oracle-plate-card"
          :class="{ 'is-active': selectedPlate?.document_id === plate.document_id }"
          role="button"
          tabindex="0"
          @click="openPlateDetail(plate)"
          @keydown.enter.prevent="openPlateDetail(plate)"
          @keydown.space.prevent="openPlateDetail(plate)"
        >
          <div class="oracle-plate-card__thumb">
            <OracleGlyphImage
              :src="plate.entry_id ? oracleImage(plate.entry_id, plate.sample_ordinal, 'rubbing', 'thumb', true) : ''"
              :alt="`${plate.rubbing_name} 整版拓片`"
              width="100%"
              height="100%"
              :fallback-text="plate.rubbing_name"
            />
          </div>
          <div class="oracle-plate-card__body">
            <div class="oracle-plate-card__head">
              <strong>
                <span class="oracle-plate-card__seq">#{{ (platePage - 1) * plateLimit + idx + 1 }}</span>
                {{ plate.rubbing_name }}
              </strong>
              <small>{{ plate.token_count }} 字</small>
            </div>
            <p class="oracle-plate-card__gloss">
              释文：{{ plate.preview_gloss || '暂无释文' }}
            </p>
            <div class="oracle-plate-card__foot">
              <small class="oracle-plate-card__cat">
                {{ [plate.group_category, plate.has_facsimile ? '含摹本' : ''].filter(Boolean).join(' · ') }}
              </small>
              <div class="oracle-card-actions">
                <button
                  type="button"
                  class="oracle-download-icon oracle-fav-icon"
                  :class="{ 'is-active': isPlateFavorited(plate.document_id) }"
                  :aria-label="`${isPlateFavorited(plate.document_id) ? '取消收藏' : '收藏'} ${plate.rubbing_name}`"
                  :aria-pressed="isPlateFavorited(plate.document_id)"
                  :title="isPlateFavorited(plate.document_id) ? '取消收藏' : '收藏'"
                  :disabled="!oracleStore.ready"
                  data-testid="oracle-plate-card-fav"
                  @click.stop="togglePlateFav(plate)"
                >
                  <Bookmark :size="13" :fill="isPlateFavorited(plate.document_id) ? 'currentColor' : 'none'" aria-hidden="true" />
                </button>
                <button
                  v-if="plate.entry_id"
                  type="button"
                  class="oracle-download-icon"
                  :aria-label="`下载 ${plate.rubbing_name} 拓片`"
                  title="下载拓片"
                  data-testid="oracle-plate-card-download"
                  @click.stop="downloadPlateImage(plate, 'rubbing')"
                >
                  <Download :size="13" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </article>
      </div>
      <PEmpty
        v-else-if="!plateLoading && !plateError"
        title="未找到甲片"
        description="试试更换甲片著录号。"
      />
      <PaginationBar
        v-if="plateTotal > plateLimit"
        :meta="platePageMeta"
        :loading="plateLoading"
        @change="changePlatePage"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Bookmark, Download } from 'lucide-vue-next'
import PButton from '@/components/ui/PButton.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PSearchInput from '@/components/ui/PSearchInput.vue'
import PSegmentedControl from '@/components/ui/PSegmentedControl.vue'
import PSelect from '@/components/ui/PSelect.vue'
import PaginationBar from '@/components/ui/PaginationBar.vue'
import OracleGlyphImage from '@/components/oracle/OracleGlyphImage.vue'
import OracleLoupeSurface from '@/components/oracle/OracleLoupeSurface.vue'
import OracleExportModal from '@/components/oracle/OracleExportModal.vue'
import { useAuthStore } from '@/stores/auth'
import { useOracleStore } from '@/stores/oracle'
import { toggleFavoriteEntry, toggleFavoritePlate } from '@/views/oracle/profileData'
import {
  oracleGet,
  oracleGlossSourceLabel,
  oracleImage,
  oracleLabels,
  type OracleEntry,
  type OraclePage,
  type OracleStats,
  type OracleToken,
} from '@/api/oracle'
import { fetchOracleStageEntries } from '@/views/oracle/oracleStageCache'

type CatalogTab = 'glyphs' | 'plates'

interface PlateSummary {
  document_id: string
  rubbing_name: string
  has_facsimile: boolean
  sentence_count: number
  token_count: number
  group_category: string
  preview_gloss: string
  entry_id: string
  sample_ordinal: number
}

interface PlateSentence {
  sentence_id: string
  document_id: string
  rubbing_name: string
  group_category: string
  token_count: number
  sample_ordinal: number
  tokens: OracleToken[]
}

interface PlateDetail {
  document_id: string
  rubbing_name: string
  has_facsimile: boolean
  document_width: number
  document_height: number
  entry_id: string
  sample_ordinal: number
  sentences: PlateSentence[]
}

const props = defineProps<{
  stats: OracleStats | null
}>()

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const oracleStore = useOracleStore()
const exportModalOpen = ref(false)
watch(
  () => auth.user?.uuid || '',
  (uid) => {
    void oracleStore.load(uid)
  },
  { immediate: true },
)

const favGlyphSet = computed(() => new Set(oracleStore.profile.favorites))
const favPlateSet = computed(() => new Set((oracleStore.profile.favorite_plates || []).map((p) => p.document_id)))
const isGlyphFavorited = (id: string) => favGlyphSet.value.has(id)
const isPlateFavorited = (docId: string) => favPlateSet.value.has(docId)

function toggleGlyphFav(item: OracleEntry) {
  if (!oracleStore.ready) return
  let added = false
  oracleStore.edit((p) => {
    added = toggleFavoriteEntry(p, { id: item.id, display: item.display || item.label })
  })
  flashNotice(added ? `已收藏：${item.display || item.label}` : `已取消收藏：${item.display || item.label}`)
}

function togglePlateFav(plate: {
  document_id: string
  rubbing_name: string
  entry_id?: string
  sample_ordinal?: number
  preview_gloss?: string
  sentences?: PlateSentence[]
}) {
  if (!oracleStore.ready) return
  const preview =
    plate.preview_gloss ||
    plate.sentences?.[0]?.tokens
      .map((t) => t.reference_candidates?.[0] || '？')
      .join(' ') ||
    ''
  let added = false
  oracleStore.edit((p) => {
    added = toggleFavoritePlate(p, {
      document_id: plate.document_id,
      rubbing_name: plate.rubbing_name,
      entry_id: plate.entry_id,
      sample_ordinal: plate.sample_ordinal,
      preview_gloss: preview,
    })
  })
  flashNotice(added ? `已收藏甲片：${plate.rubbing_name}` : `已取消收藏甲片：${plate.rubbing_name}`)
}

const tabOptions = [
  { label: '字形', value: 'glyphs' as CatalogTab, testid: 'oracle-catalog-tab-glyphs' },
  { label: '甲片', value: 'plates' as CatalogTab, testid: 'oracle-catalog-tab-plates' },
]

const statusOptions = [
  { value: 'all', label: '全部状态' },
  { value: 'has_reference', label: '有参考释文' },
  ...Object.entries(oracleLabels).map(([value, label]) => ({ value, label })),
]
const originOptions = [
  { value: 'all', label: '全部来源' },
  { value: 'obimd', label: 'OBIMD' },
  { value: 'hust', label: 'HUST-OBC' },
  { value: 'unlabeled', label: '其他未标' },
]
const sortOptions = [
  { value: 'popular', label: '出现频度' },
  { value: 'id', label: '序号排序' },
  { value: 'rare', label: '低频优先' },
  { value: 'alpha', label: '释文字序' },
]
const plateSortOptions = [
  { value: 'num_asc', label: '著录号升序' },
  { value: 'num_desc', label: '著录号降序' },
  { value: 'tokens_desc', label: '字数多到少' },
]

function normalizeTab(raw: unknown): CatalogTab {
  return raw === 'plates' ? 'plates' : 'glyphs'
}

const activeTab = ref<CatalogTab>(normalizeTab(route.query.tab))
const query = ref(String(route.query.q || ''))
const status = ref(String(route.query.status || 'all'))
const origin = ref('all')
const sort = ref('popular')
const page = ref(1)
const total = ref(0)
const limit = 24
const items = ref<OracleEntry[]>([])
const loading = ref(false)
const error = ref('')

const plateQuery = ref(String(route.query.pq || ''))
const plateSort = ref<'num_asc' | 'num_desc' | 'tokens_desc'>(
  route.query.psort === 'num_desc' || route.query.psort === 'tokens_desc'
    ? route.query.psort
    : 'num_asc',
)
const platePage = ref(Math.max(1, Number(route.query.ppage) || 1))
const plateLimit = 24
const plateTotal = ref(0)
const plates = ref<PlateSummary[]>([])
const selectedPlate = ref<PlateDetail | null>(null)
const plateLoading = ref(false)
const plateError = ref('')
const downloadNotice = ref('')
let noticeTimer: ReturnType<typeof setTimeout> | null = null

let listController: AbortController | null = null
let plateController: AbortController | null = null
let plateDetailController: AbortController | null = null

const platePageMeta = computed(() => ({
  page: platePage.value,
  page_size: plateLimit,
  total: plateTotal.value,
  has_more: platePage.value * plateLimit < plateTotal.value,
}))

const selectedPlateTokenCount = computed(() =>
  selectedPlate.value
    ? selectedPlate.value.sentences.reduce((sum, s) => sum + (s.token_count || s.tokens.length), 0)
    : 0,
)

function flashNotice(message: string) {
  downloadNotice.value = message
  if (noticeTimer !== null) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    downloadNotice.value = ''
    noticeTimer = null
  }, 2400)
}

function safeFilename(raw: string): string {
  return raw.replace(/[\\/:*?"<>|\s]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'oracle'
}

async function triggerBlobDownload(blob: Blob, filename: string) {
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

async function downloadFromUrl(url: string, filename: string, label: string) {
  try {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const blob = await res.blob()
    await triggerBlobDownload(blob, filename)
    flashNotice(`已开始下载：${label}`)
  } catch {
    flashNotice(`下载失败，请重试`)
  }
}

function requireDownloadAuth(): boolean {
  if (auth.isAuthenticated) return true
  flashNotice('请登录后下载')
  exportModalOpen.value = true
  return false
}

function downloadGlyph(item: OracleEntry, seq: number) {
  if (!requireDownloadAuth()) return
  const kind = item.origin === 'obimd' ? 'rubbing' : 'preview'
  const url = oracleImage(item.id, 0, kind, 'large')
  const name = safeFilename(`${String(seq).padStart(3, '0')}-${item.display || item.label}`)
  void downloadFromUrl(url, `${name}.jpg`, `${item.display || item.label}`)
}

function downloadPlateImage(plate: { entry_id: string; sample_ordinal: number; rubbing_name: string }, kind: 'rubbing' | 'facsimile') {
  if (!requireDownloadAuth()) return
  const url = oracleImage(plate.entry_id, plate.sample_ordinal, kind, 'full', true)
  const kindLabel = kind === 'facsimile' ? '摹本' : '拓片'
  const filename = safeFilename(`${plate.rubbing_name}-${kindLabel}`) + '.jpg'
  void downloadFromUrl(url, filename, `${plate.rubbing_name} ${kindLabel}`)
}

function downloadPlateGloss(plate: PlateDetail) {
  if (!requireDownloadAuth()) return
  const lines = plate.sentences.map((s) =>
    s.tokens.map((t) => t.reference_candidates?.[0] || '？').join(' '),
  )
  const text = [
    `著录号：${plate.rubbing_name}`,
    plate.sentences[0]?.group_category ? `分组：${plate.sentences[0].group_category}` : '',
    `字数：${selectedPlateTokenCount.value}`,
    `释文：\n${lines.join('\n')}`,
  ]
    .filter(Boolean)
    .join('\n')
  const blob = new Blob([text + '\n'], { type: 'text/plain;charset=utf-8' })
  void triggerBlobDownload(blob, `${safeFilename(plate.rubbing_name)}-释文.txt`)
  flashNotice(`已开始下载：${plate.rubbing_name} 释文`)
}

const pageMeta = computed(() => ({
  page: page.value,
  page_size: limit,
  total: total.value,
  has_more: page.value * limit < total.value,
}))

function originTag(val: string): string {
  if (val === 'obimd') return 'OBIMD'
  if (val === 'hust') return 'HUST'
  return '未标'
}

function glossText(item: OracleEntry): string {
  if (item.references?.length) {
    return `释：${item.references.join('、')}`
  }
  const raw = item.note?.trim() || ''
  if (raw && !raw.includes('编辑性映射') && !raw.includes('未逐字独立考释')) {
    return raw
  }
  return ''
}

function entryLink(id: string, ordinal = 0) {
  return {
    path: '/oracle/entry',
    query: { id, n: String(ordinal), from: 'catalog' },
  }
}

async function loadGlyphs() {
  listController?.abort()
  const controller = new AbortController()
  listController = controller
  loading.value = true
  error.value = ''
  try {
    const data = await oracleGet<OraclePage<OracleEntry>>(
      '/entries',
      {
        q: query.value,
        stage: 'all',
        origin: origin.value,
        status: status.value,
        sort: sort.value,
        page: page.value,
        limit,
      },
      controller.signal,
    )
    if (controller.signal.aborted) return
    items.value = data.items
    total.value = data.total
  } catch (err) {
    if (!controller.signal.aborted) {
      error.value = err instanceof Error ? err.message : '检索失败，请重试'
    }
  } finally {
    if (listController === controller) {
      loading.value = false
      listController = null
    }
  }
}

function searchGlyphs() {
  page.value = 1
  void loadGlyphs()
}

function changePage(next: number) {
  page.value = next
  void loadGlyphs()
}

async function loadPlates() {
  plateController?.abort()
  const controller = new AbortController()
  plateController = controller
  plateLoading.value = true
  plateError.value = ''
  try {
    const res = await oracleGet<OraclePage<PlateSummary>>(
      '/plates',
      {
        q: plateQuery.value.trim(),
        sort: plateSort.value,
        page: platePage.value,
        limit: plateLimit,
      },
      controller.signal,
    )
    if (controller.signal.aborted) return
    plates.value = res.items
    plateTotal.value = res.total
  } catch (err) {
    if (!controller.signal.aborted) {
      plateError.value = err instanceof Error ? err.message : '加载甲片失败，请重试'
    }
  } finally {
    if (plateController === controller) {
      plateLoading.value = false
      plateController = null
    }
  }
}

async function openPlateDetail(plate: PlateSummary) {
  plateDetailController?.abort()
  const controller = new AbortController()
  plateDetailController = controller
  try {
    const detail = await oracleGet<PlateDetail>(
      '/plate',
      { document_id: plate.document_id },
      controller.signal,
    )
    if (!controller.signal.aborted) {
      selectedPlate.value = detail
    }
  } catch {
    if (!controller.signal.aborted) {
      flashNotice('甲片详情加载失败，请重试')
    }
  }
}

function syncPlateQuery() {
  const nextQuery: Record<string, string> = { tab: 'plates' }
  if (plateQuery.value.trim()) nextQuery.pq = plateQuery.value.trim()
  if (plateSort.value !== 'num_asc') nextQuery.psort = plateSort.value
  if (platePage.value > 1) nextQuery.ppage = String(platePage.value)
  void router.replace({ path: route.path, query: nextQuery })
}

function searchPlates() {
  platePage.value = 1
  selectedPlate.value = null
  syncPlateQuery()
  void loadPlates()
}

function changePlatePage(next: number) {
  platePage.value = Math.max(1, next)
  selectedPlate.value = null
  syncPlateQuery()
  void loadPlates()
}

function resetPlates() {
  plateQuery.value = ''
  platePage.value = 1
  selectedPlate.value = null
  syncPlateQuery()
  void loadPlates()
}

async function openRandomGlyph() {
  const controller = new AbortController()
  try {
    const list = await fetchOracleStageEntries('essential', controller.signal)
    if (!list.length) return
    const pick = list[Math.floor(Math.random() * list.length)]
    void router.push(entryLink(pick.id))
  } catch {
    /* ignore transient random jump errors */
  }
}

watch(activeTab, (tab) => {
  if (tab === 'plates') {
    syncPlateQuery()
    if (!plates.value.length) void loadPlates()
    return
  }
  const nextQuery: Record<string, string> = {}
  if (query.value) nextQuery.q = query.value
  if (status.value !== 'all') nextQuery.status = status.value
  void router.replace({ path: route.path, query: nextQuery })
})

watch(
  () => [route.query.tab, route.query.q, route.query.status] as const,
  ([tab, q, st]) => {
    const nextTab = normalizeTab(tab)
    if (activeTab.value !== nextTab) activeTab.value = nextTab
    if (nextTab === 'glyphs') {
      const nextQ = String(q || '')
      const nextSt = String(st || 'all')
      if (nextQ !== query.value || nextSt !== status.value || !items.value.length) {
        query.value = nextQ
        status.value = nextSt
        page.value = 1
        void loadGlyphs()
      }
    } else if (!plates.value.length) {
      void loadPlates()
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  listController?.abort()
  plateController?.abort()
  plateDetailController?.abort()
  if (noticeTimer !== null) clearTimeout(noticeTimer)
})
</script>

<style scoped>
.oracle-catalog {
  display: grid;
  gap: 0.9rem;
}

.oracle-catalog__top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.oracle-catalog__top-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
}

.oracle-catalog__stats {
  margin: 0;
  color: var(--a-color-text-secondary);
  font-size: 0.85rem;
}

.oracle-catalog__filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: flex-end;
}

.oracle-catalog__filters :deep(.p-field) {
  min-width: 0;
  flex: 1 1 9rem;
  max-width: 16rem;
}

.oracle-catalog__status {
  margin: 0.25rem 0;
  color: var(--a-color-text-secondary);
  font-size: 0.85rem;
}

.oracle-catalog__error {
  margin: 0;
  color: var(--a-color-danger, #dc2626);
  font-size: 0.85rem;
}

.oracle-catalog__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 0.75rem;
}

.oracle-glyph-card {
  position: relative;
  display: grid;
  justify-items: center;
  gap: 0.3rem;
  padding: 0.7rem 0.65rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
  color: inherit;
  text-decoration: none;
  text-align: center;
  min-width: 0;
  overflow: hidden;
  transition: border-color var(--a-motion-micro, 0.15s) ease;
}

.oracle-glyph-card:hover {
  border-color: var(--a-color-fg);
}

.oracle-glyph-card__seq {
  position: absolute;
  top: 0.35rem;
  left: 0.4rem;
  font-size: 0.68rem;
  font-variant-numeric: tabular-nums;
  color: var(--a-color-muted);
}

.oracle-glyph-card__origin {
  position: absolute;
  top: 0.35rem;
  right: 0.4rem;
  padding: 1px 5px;
  border-radius: 3px;
  font-size: 0.65rem;
  color: var(--a-color-muted);
  background: var(--a-color-surface);
  border: 1px solid var(--a-color-border-soft);
}

.oracle-glyph-card__frame {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  aspect-ratio: 1;
  padding: 0.45rem;
  box-sizing: border-box;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 3px;
  background: #ffffff;
  overflow: hidden;
}

.oracle-glyph-card__char {
  font-size: 1.2rem;
  font-weight: 500;
  color: var(--a-color-text);
  line-height: 1.2;
}

.oracle-glyph-card__gloss {
  font-size: 0.78rem;
  color: var(--a-color-text-secondary);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.oracle-glyph-card__gloss.is-empty {
  color: var(--a-color-muted);
}

.oracle-glyph-card__dict {
  font-size: 0.72rem;
  color: var(--a-color-muted);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.oracle-glyph-card__foot,
.oracle-plate-card__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  width: 100%;
  min-width: 0;
}

.oracle-glyph-card__meta {
  flex: 1 1 auto;
  min-width: 0;
  text-align: left;
  font-size: 0.72rem;
  color: var(--a-color-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.oracle-card-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  flex-shrink: 0;
}

.oracle-fav-icon.is-active {
  border-color: var(--a-color-accent, #2563eb);
  color: var(--a-color-accent, #2563eb);
}

.oracle-download-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-text-secondary);
  cursor: pointer;
  flex-shrink: 0;
}

.oracle-download-icon:hover {
  border-color: var(--a-color-fg);
  color: var(--a-color-fg);
}

.oracle-catalog__notice {
  margin: 0;
  font-size: 0.8rem;
  color: var(--a-color-text-secondary);
}

.oracle-plate-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.75rem;
}

.oracle-plate-toolbar > :first-child {
  flex: 1 1 240px;
}

.oracle-plate-toolbar :deep(.p-field) {
  min-width: 0;
  flex: 0 0 11rem;
}

.oracle-plate-preview__pane-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.oracle-plate-card__seq {
  font-size: 0.75rem;
  font-weight: 400;
  color: var(--a-color-muted);
  margin-right: 0.3rem;
  font-variant-numeric: tabular-nums;
}

.oracle-plate-preview {
  display: grid;
  gap: 0.9rem;
  padding: 1rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
}

.oracle-plate-preview__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.oracle-plate-preview__title {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 500;
  color: var(--a-color-text);
}

.oracle-plate-preview__meta {
  margin: 0.15rem 0 0;
  font-size: 0.8rem;
  color: var(--a-color-text-secondary);
}

.oracle-plate-preview__actions {
  display: flex;
  align-items: center;
  gap: 0.45rem;
}

.oracle-plate-preview__gloss {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding: 0.6rem 0.75rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface);
}

.oracle-plate-preview__gloss-label {
  font-size: 0.78rem;
  font-weight: 500;
  color: var(--a-color-muted);
}

.oracle-plate-preview__tokens {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.oracle-token-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 2rem;
  padding: 0.2rem 0.45rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-text);
  text-decoration: none;
  font-size: 0.9rem;
}

.oracle-token-chip:not(.is-static):hover {
  border-color: var(--a-color-primary);
  color: var(--a-color-primary);
}

.oracle-plate-preview__sentences {
  display: grid;
  gap: 0.4rem;
  min-width: 0;
}

.oracle-plate-preview__images {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
}

.oracle-plate-preview__images.is-single {
  grid-template-columns: minmax(0, 1fr);
}

.oracle-plate-preview__pane {
  display: grid;
  gap: 0.35rem;
  min-width: 0;
}

.oracle-plate-preview__pane-label {
  font-size: 0.78rem;
  color: var(--a-color-text-secondary);
}

.oracle-plate-preview__frame {
  width: 100%;
  height: 360px;
  padding: 0.4rem;
  box-sizing: border-box;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: #ffffff;
}

.oracle-plate-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
  gap: 0.75rem;
}

.oracle-plate-card {
  display: grid;
  gap: 0.55rem;
  padding: 0.75rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color var(--a-motion-micro, 0.15s) ease;
}

.oracle-plate-card:hover,
.oracle-plate-card.is-active {
  border-color: var(--a-color-fg);
}

.oracle-plate-card__thumb {
  width: 100%;
  height: 160px;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 3px;
  background: #ffffff;
  overflow: hidden;
}

.oracle-plate-card__body {
  display: grid;
  gap: 0.25rem;
  min-width: 0;
}

.oracle-plate-card__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
}

.oracle-plate-card__head strong {
  font-size: 0.95rem;
  font-weight: 500;
  color: var(--a-color-text);
}

.oracle-plate-card__head small {
  font-size: 0.75rem;
  color: var(--a-color-muted);
}

.oracle-plate-card__gloss {
  margin: 0;
  font-size: 0.82rem;
  color: var(--a-color-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.oracle-plate-card__cat {
  font-size: 0.72rem;
  color: var(--a-color-muted);
}

@media (max-width: 640px) {
  .oracle-catalog__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.5rem;
  }

  .oracle-plate-preview__images {
    grid-template-columns: 1fr;
  }

  .oracle-plate-preview__frame {
    height: 260px;
  }

  .oracle-catalog__filters :deep(.p-field) {
    max-width: 100%;
  }
}
</style>
