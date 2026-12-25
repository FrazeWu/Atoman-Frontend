<template>
  <section class="oracle-page">
    <PPageHeader v-if="mode !== 'practice'" :title="title" :sub="subtitle" />
    <PActionFeedback :message="store.error || error" />

    <p v-if="!store.ready" class="oracle-muted">
      个人档案加载中。
      <PButton v-if="store.error" variant="secondary" size="sm" @click="reloadProfile">重试</PButton>
    </p>
    <p v-else-if="store.saving" role="status" class="oracle-muted">正在保存学习档案</p>
    <div v-else-if="store.dirty" class="oracle-toolbar">
      <span>存在尚未同步的记录，请先导出备份。</span>
      <PButton size="sm" variant="secondary" @click="exportProfile">导出</PButton>
      <PButton size="sm" variant="secondary" @click="store.flush">重试保存</PButton>
    </div>

    <OracleLearnView v-if="mode === 'learn'" />

    <OracleCatalogView v-else-if="mode === 'catalog'" :stats="stats" />

    <template v-else-if="mode === 'entry'">
      <div class="oracle-entry-nav">
        <PButton variant="ghost" size="sm" :to="entryBackTarget">{{ entryBackLabel }}</PButton>
      </div>

      <p v-if="loading && !entry" role="status" class="oracle-muted">正在加载字形…</p>

      <template v-if="entry">
        <div class="oracle-detail">
          <div class="oracle-detail__left">
            <OracleRubbingWorkbench
              class="oracle-detail__workbench"
              :entry-id="entry.id"
              :origin="entry.origin"
              :sample-index="ordinal"
              :rubbing-name="sample?.rubbing_name"
              :title="entry.display || entry.label || '甲骨字形'"
            />

            <div v-if="entry.image_count > 1 || samples.length" class="oracle-sample-strip-panel">
              <div class="oracle-sample-strip-head">
                <span class="oracle-muted">
                  字例 {{ ordinal + 1 }} / {{ entry.image_count }}
                  <template v-if="sample?.rubbing_name"> · {{ sample.rubbing_name }}</template>
                </span>
                <div class="oracle-sample-step-btns">
                  <PButton
                    v-if="entry.image_count > 12"
                    size="sm"
                    variant="ghost"
                    :disabled="ordinal < 12"
                    @click="selectSample(Math.max(0, ordinal - 12))"
                  >
                    上批
                  </PButton>
                  <PButton size="sm" variant="secondary" :disabled="ordinal <= 0" @click="selectSample(ordinal - 1)">
                    上一字例
                  </PButton>
                  <PButton
                    size="sm"
                    variant="secondary"
                    :disabled="ordinal >= entry.image_count - 1"
                    @click="selectSample(ordinal + 1)"
                  >
                    下一字例
                  </PButton>
                  <PButton
                    v-if="entry.image_count > 12"
                    size="sm"
                    variant="ghost"
                    :disabled="Math.floor(ordinal / 12) >= Math.floor((entry.image_count - 1) / 12)"
                    @click="selectSample(Math.min(entry.image_count - 1, ordinal + 12))"
                  >
                    下批
                  </PButton>
                </div>
              </div>

              <div class="oracle-samples">
                <button
                  v-for="s in samples"
                  :key="s.ordinal"
                  type="button"
                  class="oracle-sample-thumb"
                  :aria-label="'字例 ' + (s.ordinal + 1)"
                  :class="{ 'oracle-selected': s.ordinal === ordinal }"
                  @click="selectSample(s.ordinal)"
                >
                  <OracleGlyphImage
                    :src="oracleImage(entry.id, s.ordinal, entry.origin === 'obimd' ? 'rubbing' : 'preview')"
                    :alt="`字例 ${s.ordinal + 1}`"
                    width="56"
                    height="56"
                    :fallback-text="`#${s.ordinal + 1}`"
                  />
                </button>
              </div>
            </div>
          </div>

          <div class="oracle-detail__right">
            <header class="oracle-hero-card">
              <div class="oracle-hero-card__top">
                <div class="oracle-hero-card__glyph-group">
                  <h2 class="oracle-hero-glyph">{{ entry.display || entry.label }}</h2>
                  <div class="oracle-hero-meta">
                    <PBadge
                      :type="entry.status === 'editorial_reference' || entry.status === 'dataset_reference' ? 'success' : 'info'"
                      :label="oracleLabels[entry.status] || entry.status"
                    />
                    <span class="oracle-muted">
                      {{ entry.occurrence_count }} 字例 · {{ entry.document_count }} 块甲片著录
                    </span>
                  </div>
                </div>

                <div class="oracle-hero-actions">
                  <PButton
                    :disabled="!store.ready"
                    size="sm"
                    :variant="store.profile.favorites.includes(entry.id) ? 'primary' : 'secondary'"
                    @click="toggle('favorites')"
                  >
                    {{ store.profile.favorites.includes(entry.id) ? '已收藏' : '收藏' }}
                  </PButton>
                  <PButton
                    :disabled="!store.ready"
                    size="sm"
                    :variant="store.profile.learned.includes(entry.id) ? 'primary' : 'secondary'"
                    @click="toggle('learned')"
                  >
                    {{ store.profile.learned.includes(entry.id) ? '已学' : '标为已学' }}
                  </PButton>
                </div>
              </div>

              <p v-if="entry.references.length" class="oracle-hero-refs">
                参考对应字：<strong>{{ entry.references.join('、') }}</strong>
              </p>
              <div v-if="entryGlossList.length" class="oracle-gloss-list" data-testid="oracle-entry-glosses">
                <div v-for="g in entryGlossList" :key="g.char" class="oracle-gloss-row">
                  <div class="oracle-gloss-row__head">
                    <strong class="oracle-gloss-row__char">{{ g.char }}</strong>
                    <span v-if="g.pinyin" class="oracle-gloss-row__py">{{ g.pinyin }}</span>
                    <span v-if="g.fanqie" class="oracle-gloss-row__meta">{{ g.fanqie }}</span>
                    <span v-if="g.radical" class="oracle-gloss-row__meta">{{ g.radical }}部</span>
                    <span v-if="g.volume" class="oracle-gloss-row__meta">卷{{ g.volume }}</span>
                    <span v-if="g.variant_of" class="oracle-gloss-row__meta">见「{{ g.variant_of }}」</span>
                    <span class="oracle-gloss-row__src">
                      {{ g.source === 'shuowen' && g.license === 'CC0-1.0' ? '说文（康熙引）' : oracleGlossSourceLabel(g.source) }}
                    </span>
                  </div>
                  <p class="oracle-gloss-row__body">{{ g.full_text || g.gloss }}</p>
                  <p v-if="g.middle_chinese || g.phonology_pos || g.old_chinese" class="oracle-gloss-row__phon">
                    <span v-if="g.middle_chinese">中古 {{ g.middle_chinese }}</span>
                    <span v-if="g.phonology_pos">{{ g.phonology_pos }}</span>
                    <span v-if="g.old_chinese">上古 {{ g.old_chinese }}</span>
                  </p>
                </div>
                <p class="oracle-gloss-credit">释义来源：{{ glossCreditLine }}</p>
              </div>
              <p v-if="cleanEntryNote" class="oracle-hero-note">{{ cleanEntryNote }}</p>
            </header>

            <OracleEvolutionStrip
              class="oracle-detail__evolution"
              :entry="entry"
              :fallback-rubbing-src="oracleImage(entry.id, ordinal, entry.origin === 'obimd' ? 'rubbing' : 'preview', 'medium')"
            />

            <div class="oracle-note-card">
              <PTextarea
                v-model="note"
                label="观察笔记"
                placeholder="记录字形构造、异体区别或辨析心得"
                :rows="3"
                maxlength="1000"
                :disabled="!store.ready"
              />
              <div class="oracle-note-card__actions">
                <PButton :disabled="!store.ready" size="sm" @click="saveNote">保存笔记</PButton>
              </div>
            </div>
          </div>
        </div>

        <div v-if="entryTabs.length" class="oracle-section">
          <PSegmentedControl
            v-if="entryTabs.length > 1"
            v-model="entryLowerTab"
            :options="entryTabs"
            aria-label="字形延伸信息"
          />

          <OraclePlateViewer
            v-if="entryLowerTab === 'plate' && entry.origin !== 'hust'"
            :entry-id="entry.id"
            :sample-ordinal="ordinal"
            :rubbing-name="sample?.rubbing_name"
            :selected-display="entry.display"
            :inscription="inscription"
          />

          <div v-else-if="entryLowerTab === 'inscriptions'" class="oracle-ins-list" data-testid="oracle-entry-inscriptions">
            <p v-if="insListLoading" role="status" class="oracle-muted">正在加载卜辞…</p>
            <template v-else-if="insList.length">
              <article v-for="sent in insList" :key="sent.sentence_id" class="oracle-ins-item">
                <div class="oracle-ins-item__head">
                  <RouterLink
                    :to="{ path: '/oracle/catalog', query: { tab: 'plates', pq: sent.rubbing_name } }"
                    class="oracle-ins-item__plate"
                  >
                    {{ sent.rubbing_name || sent.document_id }}
                  </RouterLink>
                  <span class="oracle-muted">
                    {{ [sent.group_category, `${sent.token_count} 字`].filter(Boolean).join(' · ') }}
                  </span>
                </div>
                <div class="oracle-ins-item__tokens">
                  <template v-for="tok in sent.tokens" :key="tok.token_id">
                    <RouterLink
                      v-if="tok.entry_id"
                      :to="oracleEntryLink(tok.entry_id, tok.sample_ordinal ?? 0)"
                      class="oracle-ins-chip"
                      :class="{ 'is-current': tok.selected }"
                    >
                      {{ tok.selected ? (entry.display || tok.reference_candidates?.[0] || '？') : (tok.reference_candidates?.[0] || '？') }}
                    </RouterLink>
                    <span v-else class="oracle-ins-chip is-static">
                      {{ tok.reference_candidates?.[0] || '？' }}
                    </span>
                  </template>
                </div>
              </article>
              <PaginationBar
                v-if="insListTotal > 12"
                :meta="insListMeta"
                :loading="insListLoading"
                @change="changeInsPage"
              />
            </template>
            <PEmpty v-else title="暂无关联卜辞" />
          </div>

          <div v-else-if="entryLowerTab === 'research' && uncertain" class="oracle-research-panel">
            <PSectionHeader title="个人研究档案" />
            <p class="oracle-muted">
              个人研究草案与例证只保存在本人档案中，不改变公开参考标注。
            </p>
            <PSelect v-model="dossierState" label="研究进度" :options="dossierStates" />
            <PTextarea v-model="claim" label="候选假设 / 待验证问题" maxlength="1500" />
            <div>
              <PButton :disabled="!store.ready" @click="saveDossier(false)">保存草案</PButton>
            </div>
            <PTextarea v-model="evidenceNote" label="当前字例的观察或反证理由" maxlength="1000" />
            <div class="oracle-toolbar">
              <PSelect v-model="evidenceKind" label="证据类型" :options="evidenceKinds" />
              <PButton
                :disabled="!store.ready || !sample || !evidenceNote.trim()"
                @click="saveDossier(true)"
              >
                保存当前字例证据
              </PButton>
            </div>
            <article
              v-for="(ev, i) in store.profile.dossiers[entry.id]?.evidence || []"
              :key="i"
              class="oracle-record"
            >
              <strong>{{ evidenceKinds.find((x) => x.value === ev.kind)?.label }}</strong>
              <p>{{ ev.note }}</p>
              <RouterLink :to="oracleEntryLink(ev.id, ev.n)">{{ ev.source || '查看字例' }}</RouterLink>
            </article>
          </div>
        </div>
      </template>
    </template>

    <OracleStudyView v-else-if="mode === 'practice'" />

    <OracleResearchView v-else-if="mode === 'research'" />

    <OracleProfileView v-else />

    <footer class="oracle-attribution">
      拓片与摹本语料来源：HUST-OBC、OBIMD。古文字与演变矢量参考自
      <a :href="evolutionNoticeUrl" target="_blank" rel="noopener">hanzi-glyphs-svg</a>
      （金文/篆/隶 CC0 1.0，甲骨 JGW 轮廓 CC BY 4.0，正楷 Ma Shan Zheng / 行书 Zhi Mang Xing 遵循 SIL OFL 1.1）。参考标注仅作学习辅助，不代表定论考释。
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useOracleStore } from '@/stores/oracle'
import PActionFeedback from '@/components/ui/PActionFeedback.vue'
import PBadge from '@/components/ui/PBadge.vue'
import PButton from '@/components/ui/PButton.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PPageHeader from '@/components/ui/PPageHeader.vue'
import PSectionHeader from '@/components/ui/PSectionHeader.vue'
import PSegmentedControl from '@/components/ui/PSegmentedControl.vue'
import PSelect from '@/components/ui/PSelect.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import PaginationBar from '@/components/ui/PaginationBar.vue'
import OracleEvolutionStrip from '@/components/oracle/OracleEvolutionStrip.vue'
import OraclePlateViewer from '@/components/oracle/OraclePlateViewer.vue'
import OracleRubbingWorkbench from '@/components/oracle/OracleRubbingWorkbench.vue'
import OracleCatalogView from '@/views/oracle/OracleCatalogView.vue'
import OracleLearnView from '@/views/oracle/OracleLearnView.vue'
import OracleProfileView from '@/views/oracle/OracleProfileView.vue'
import OracleResearchView from '@/views/oracle/OracleResearchView.vue'
import OracleStudyView from '@/views/oracle/OracleStudyView.vue'
import {
  oracleEntryLink,
  oracleGet,
  oracleGlossSourceLabel,
  oracleImage,
  oracleLabels,
  type OracleDossier,
  type OracleEntry,
  type OracleEvidence,
  type OracleInscription,
  type OraclePage,
  type OracleSample,
  type OracleStats,
} from '@/api/oracle'
import { evolutionBaseUrl } from '@/utils/oracleEvolution'
import { toggleFavoriteEntry } from './profileData'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const store = useOracleStore()

const mode = computed(() => route.path.split('/')[2] || 'learn')
const titles: Record<string, string> = {
  learn: '分阶学习',
  catalog: '甲骨字库',
  entry: '字形档案',
  practice: '认读学习',
  research: '待核查字形',
  profile: '我的收藏',
}
const subtitles: Record<string, string> = {
  learn: '',
  catalog: '',
  entry: '',
  practice: '',
  research: '待核查字形样本与同版上下文对照',
  profile: '',
}
const title = computed(() => titles[mode.value] || titles.learn)
const subtitle = computed(() => subtitles[mode.value] ?? '')
const evolutionNoticeUrl = computed(() => `${evolutionBaseUrl()}/NOTICE.txt`)

const stats = ref<OracleStats | null>(null)
const entryBackTarget = computed(() => {
  if (route.query.from === 'learn') {
    const s = String(route.query.stage || 'intro')
    const validStage = s === 'essential' || s === 'frequent' || s === 'crack' ? s : 'intro'
    return { path: '/oracle', query: { stage: validStage } }
  }
  if (route.query.from === 'profile') {
    return { path: '/oracle/profile' }
  }
  return { path: '/oracle/catalog' }
})
const entryBackLabel = computed(() => {
  if (route.query.from === 'learn') return '返回分阶学习'
  if (route.query.from === 'profile') return '返回我的收藏'
  return '返回甲骨字库'
})

const loading = ref(false)
const error = ref('')

const entry = ref<OracleEntry | null>(null)
const samples = ref<OracleSample[]>([])
const ordinal = ref(0)
const inscription = ref<OracleInscription | null>(null)
const sample = computed(() => samples.value.find((x) => x.ordinal === ordinal.value))
const uncertain = computed(
  () => entry.value && !['editorial_reference', 'dataset_reference'].includes(entry.value.status),
)
const cleanEntryNote = computed(() => {
  const raw = entry.value?.note?.trim() || ''
  if (!raw || raw.includes('编辑性映射') || raw.includes('未逐字独立考释')) return ''
  return raw
})
const entryGlossList = computed(() => {
  const e = entry.value
  if (!e) return []
  if (e.glosses?.length) return e.glosses
  return e.gloss ? [e.gloss] : []
})
const glossCreditLine = computed(() => {
  const labels = new Set<string>()
  for (const g of entryGlossList.value) {
    if (g.source === 'shuowen' && g.license === 'CC0-1.0') labels.add('《说文解字》（据《康熙字典》引, CC0-1.0）')
    else if (g.source === 'shuowen') labels.add('《说文解字》(shuowen.org, Apache-2.0)')
    else if (g.source === 'kangxi') labels.add('《康熙字典》(CC0-1.0)')
    else if (g.source === 'unihan') labels.add('Unihan (Unicode-3.0)')
    if (g.middle_chinese || g.phonology_pos) labels.add('PHONO-ML (CC BY 4.0)')
    if (g.old_chinese) labels.add('Baxter-Sagart (CC BY 4.0)')
  }
  return Array.from(labels).join(' · ')
})

const entryLowerTab = ref<'plate' | 'inscriptions' | 'research'>('plate')
const insList = ref<Array<{
  sentence_id: string
  document_id: string
  rubbing_name: string
  group_category: string
  token_count: number
  sample_ordinal: number
  tokens: Array<{
    token_id: string
    reference_candidates: string[]
    selected: boolean
    entry_id?: string
    sample_ordinal?: number
  }>
}>>([])
const insListTotal = ref(0)
const insListPage = ref(1)
const insListLoading = ref(false)
const insListLoadedFor = ref('')
const insListMeta = computed(() => ({
  page: insListPage.value,
  page_size: 12,
  total: insListTotal.value,
  has_more: insListPage.value * 12 < insListTotal.value,
}))

async function loadEntryInscriptions(targetPage = 1) {
  const id = entry.value?.id
  if (!id) return
  insListLoading.value = true
  try {
    const res = await oracleGet<OraclePage<(typeof insList.value)[number]>>(
      '/entry/inscriptions',
      { id, page: targetPage, limit: 12 },
    )
    insList.value = res.items
    insListTotal.value = res.total
    insListPage.value = res.page
    insListLoadedFor.value = id
  } catch {
    insList.value = []
    insListTotal.value = 0
  } finally {
    insListLoading.value = false
  }
}

function changeInsPage(next: number) {
  void loadEntryInscriptions(next)
}

const entryTabs = computed(() => {
  const tabs: Array<{ label: string; value: 'plate' | 'inscriptions' | 'research' }> = []
  if (entry.value && entry.value.origin !== 'hust') {
    tabs.push({ label: '整版文例', value: 'plate' })
    tabs.push({ label: '全部卜辞', value: 'inscriptions' })
  }
  if (uncertain.value) {
    tabs.push({ label: '个人研究', value: 'research' })
  }
  return tabs
})
watch([entryLowerTab, () => entry.value?.id], ([tab, id]) => {
  if (tab === 'inscriptions' && id && insListLoadedFor.value !== id) {
    void loadEntryInscriptions(1)
  }
})
watch(entryTabs, (list) => {
  if (list.length && !list.some((t) => t.value === entryLowerTab.value)) {
    entryLowerTab.value = list[0].value
  }
}, { immediate: true })

const note = ref('')
const claim = ref('')
const dossierState = ref<OracleDossier['state']>('pending')
const evidenceNote = ref('')
const evidenceKind = ref<OracleEvidence['kind']>('neutral')
const dossierStates = [
  { value: 'pending', label: '待核查' },
  { value: 'investigating', label: '核查中' },
  { value: 'rejected', label: '暂不采纳' },
]
const evidenceKinds = [
  { value: 'neutral', label: '观察' },
  { value: 'support', label: '可能支持' },
  { value: 'counter', label: '可能反证' },
]

let request: AbortController | undefined
function errText(e: unknown) {
  return e instanceof Error ? e.message : '请求失败，请重试'
}
async function run(task: (signal: AbortSignal) => Promise<void>) {
  request?.abort()
  const a = new AbortController()
  request = a
  loading.value = true
  error.value = ''
  try {
    await task(a.signal)
  } catch (e) {
    if (!a.signal.aborted) error.value = errText(e)
  } finally {
    if (request === a) loading.value = false
  }
}

function userScope() {
  return auth.isAuthenticated ? auth.user?.uuid || auth.user?.username || '' : ''
}
function reloadProfile() {
  return store.load(userScope(), true)
}
watch(
  () => [auth.isAuthenticated, auth.user?.uuid, auth.user?.username],
  () => {
    void store.load(userScope())
  },
  { immediate: true },
)

function syncDraft() {
  const id = entry.value?.id
  if (!id) return
  note.value = store.profile.notes[id] || ''
  claim.value = store.profile.dossiers[id]?.claim || ''
  dossierState.value = store.profile.dossiers[id]?.state || 'pending'
  evidenceNote.value = ''
}
watch(
  () => [store.scope, store.ready],
  () => {
    if (store.ready) syncDraft()
  },
)

function selectSample(n: number) {
  if (entry.value && n >= 0 && n < entry.value.image_count) {
    void router.replace(oracleEntryLink(entry.value.id, n))
  }
}

async function loadEntry() {
  const id = String(route.query.id || '')
  const n = Number(route.query.n || 0)
  const old = entry.value?.id
  const sameEntry = old === id && entry.value !== null
  if (!sameEntry) {
    entry.value = null
    samples.value = []
  }
  inscription.value = null
  const prevBatch = Math.floor(ordinal.value / 12) + 1
  await run(async (signal) => {
    const e = sameEntry && entry.value ? entry.value : await oracleGet<OracleEntry>('/entry', { id }, signal)
    const o = Number.isSafeInteger(n) ? Math.max(0, Math.min(e.image_count - 1, n)) : 0
    const nextBatch = Math.floor(o / 12) + 1
    if (!sameEntry || nextBatch !== prevBatch || !samples.value.length) {
      const data = await oracleGet<OraclePage<OracleSample>>(
        '/samples',
        { id, page: nextBatch, limit: 12 },
        signal,
      )
      if (!signal.aborted) samples.value = data.items
    }
    if (signal.aborted) return
    entry.value = e
    ordinal.value = o
    if (!sameEntry) syncDraft()
    if (e.origin !== 'hust') {
      try {
        const r = await oracleGet<OracleInscription>('/inscription', { id, n: o }, signal)
        if (!signal.aborted) inscription.value = r
      } catch {
        /* Some source records lack a sentence. */
      }
    }
  })
}

function handleEntryKey(event: KeyboardEvent) {
  if (mode.value !== 'entry' || !entry.value) return
  const target = event.target as HTMLElement | null
  if (target && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(target.tagName)) return
  if (event.key === 'ArrowLeft' && ordinal.value > 0) {
    event.preventDefault()
    selectSample(ordinal.value - 1)
  } else if (event.key === 'ArrowRight' && ordinal.value < entry.value.image_count - 1) {
    event.preventDefault()
    selectSample(ordinal.value + 1)
  }
}

function toggle(key: 'favorites' | 'learned') {
  const e = entry.value
  if (!e) return
  store.edit((p) => {
    if (key === 'favorites') {
      toggleFavoriteEntry(p, { id: e.id, display: e.display })
    } else {
      p.learned = p.learned.includes(e.id) ? p.learned.filter((id) => id !== e.id) : [...p.learned, e.id]
      p.meta[e.id] = { display: e.display }
    }
  })
}

function saveNote() {
  const e = entry.value
  if (!e) return
  store.edit((p) => {
    if (note.value.trim()) p.notes[e.id] = note.value
    else delete p.notes[e.id]
    p.meta[e.id] = { display: e.display }
  })
}

function saveDossier(pin: boolean) {
  const e = entry.value
  if (!e) return
  const current = sample.value
  store.edit((p) => {
    const d: OracleDossier = {
      state: dossierState.value,
      claim: claim.value,
      evidence: [...(p.dossiers[e.id]?.evidence || [])],
    }
    if (pin && current && evidenceNote.value.trim() && d.evidence.length < 100) {
      const v: OracleEvidence = {
        id: e.id,
        n: current.ordinal,
        source: (current.token_id || current.member || current.rubbing_name).slice(0, 200),
        note: evidenceNote.value.trim(),
        kind: evidenceKind.value,
      }
      if (!d.evidence.some((x) => JSON.stringify(x) === JSON.stringify(v))) d.evidence.push(v)
      evidenceNote.value = ''
    }
    p.dossiers[e.id] = d
    p.meta[e.id] = { display: e.display }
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

watch(
  () => route.fullPath,
  () => {
    request?.abort()
    error.value = ''
    if (mode.value === 'entry') {
      void loadEntry()
    }
  },
  { immediate: true },
)

void oracleGet<OracleStats>('/stats')
  .then((v) => (stats.value = v))
  .catch(() => {})

onMounted(() => window.addEventListener('keydown', handleEntryKey))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleEntryKey)
  request?.abort()
})
</script>

<style scoped>
.oracle-page {
  min-width: 0;
  padding-bottom: calc(var(--a-content-bottom-offset, 0px) + 3.5rem);
}

.oracle-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: flex-end;
  margin: 1rem 0;
}

.oracle-toolbar :deep(.p-field) {
  min-width: 0;
  flex: 1 1 9rem;
  max-width: 20rem;
}

.oracle-muted,
.oracle-attribution {
  color: var(--a-color-text-secondary);
  font-size: 0.85rem;
  overflow-wrap: anywhere;
  line-height: 1.65;
}

.oracle-stats-line {
  margin: 0.5rem 0 0.75rem;
}

.oracle-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(126px, 1fr));
  gap: 0.75rem;
  margin: 1rem 0;
}

.oracle-glyph,
.oracle-record {
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  padding: 0.75rem;
  min-width: 0;
  overflow-wrap: anywhere;
  background: var(--a-color-bg);
}

.oracle-glyph {
  display: grid;
  justify-items: center;
  gap: 0.35rem;
  text-decoration: none;
  color: inherit;
  text-align: center;
  overflow: hidden;
  box-sizing: border-box;
  transition: border-color var(--a-motion-micro) ease;
}

.oracle-glyph:hover {
  border-color: var(--a-color-fg);
}

.oracle-glyph__frame {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-width: 0;
  min-height: 0;
  aspect-ratio: 1;
  padding: 0.5rem;
  overflow: hidden;
  box-sizing: border-box;
  border: 1px solid var(--a-color-border-soft);
  border-radius: 3px;
  background: #ffffff;
}

.oracle-glyph__frame :deep(img) {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

.oracle-glyph__char {
  font-size: 1.15rem;
  font-weight: 500;
  color: var(--a-color-text);
}

.oracle-glyph small,
.oracle-candidate-title small {
  display: block;
  color: var(--a-color-muted);
  font-size: 0.75rem;
}

.oracle-glyph__learned {
  color: var(--a-color-success);
}

.oracle-entry-nav {
  margin-bottom: 0.75rem;
}

.oracle-detail {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
  gap: 1.5rem;
  margin-top: 0.5rem;
  align-items: start;
}

.oracle-detail__left,
.oracle-detail__right {
  min-width: 0;
  display: grid;
  gap: 1rem;
}

.oracle-hero-card {
  display: grid;
  gap: 0.65rem;
  padding: 1rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
}

.oracle-hero-card__top {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
}

.oracle-hero-card__glyph-group {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  min-width: 0;
}

.oracle-hero-glyph {
  margin: 0;
  font-size: 2.25rem;
  line-height: 1.1;
  font-weight: 500;
  color: var(--a-color-text);
}

.oracle-hero-meta {
  display: grid;
  gap: 0.25rem;
}

.oracle-hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.oracle-hero-refs {
  margin: 0;
  font-size: 0.9rem;
  color: var(--a-color-text-secondary);
}

.oracle-hero-refs strong {
  color: var(--a-color-text);
  font-weight: 500;
}

.oracle-hero-note {
  margin: 0;
  font-size: 0.82rem;
  color: var(--a-color-muted);
}

.oracle-gloss-list {
  display: grid;
  gap: 0.55rem;
  margin-top: 0.25rem;
  padding-top: 0.55rem;
  border-top: 1px solid var(--a-color-border-soft);
}

.oracle-gloss-row {
  display: grid;
  gap: 0.2rem;
}

.oracle-gloss-row__head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.4rem;
}

.oracle-gloss-row__char {
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--a-color-text);
}

.oracle-gloss-row__py {
  font-size: 0.82rem;
  color: var(--a-color-text-secondary);
}

.oracle-gloss-row__meta {
  font-size: 0.78rem;
  color: var(--a-color-muted);
}

.oracle-gloss-row__src {
  padding: 0.05rem 0.3rem;
  border: 1px solid var(--a-color-border);
  border-radius: 3px;
  font-size: 0.68rem;
  color: var(--a-color-text-secondary);
}

.oracle-gloss-row__body {
  margin: 0;
  font-size: 0.84rem;
  line-height: 1.55;
  color: var(--a-color-text);
  max-height: 7.5rem;
  overflow-y: auto;
  white-space: pre-line;
}

.oracle-gloss-row__phon {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  font-size: 0.76rem;
  color: var(--a-color-muted);
}

.oracle-gloss-credit {
  margin: 0;
  font-size: 0.72rem;
  color: var(--a-color-muted);
}

.oracle-note-card {
  display: grid;
  gap: 0.6rem;
  padding: 1rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
}

.oracle-note-card__actions {
  display: flex;
  justify-content: flex-end;
}

.oracle-sample-strip-panel {
  display: grid;
  gap: 0.6rem;
  padding: 0.85rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
}

.oracle-sample-strip-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.oracle-sample-step-btns {
  display: flex;
  gap: 0.4rem;
}

.oracle-samples {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.oracle-sample-thumb {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 60px;
  height: 60px;
  padding: 4px;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-control);
  background: #ffffff;
  cursor: pointer;
}

.oracle-sample-thumb:hover {
  border-color: var(--a-color-fg);
}

.oracle-sample-thumb.oracle-selected {
  outline: 2px solid var(--a-color-primary);
  outline-offset: 1px;
  border-color: var(--a-color-primary);
}

.oracle-section {
  border-top: 1px solid var(--a-color-border);
  margin-top: 1.5rem;
  padding-top: 1.5rem;
  display: grid;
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

.oracle-ins-list {
  display: grid;
  gap: 0.65rem;
  margin-top: 0.75rem;
}

.oracle-ins-item {
  display: grid;
  gap: 0.45rem;
  padding: 0.75rem 0.9rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
}

.oracle-ins-item__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.oracle-ins-item__plate {
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--a-color-primary);
  text-decoration: none;
}

.oracle-ins-item__tokens {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.oracle-ins-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.9rem;
  padding: 0.2rem 0.4rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface);
  color: var(--a-color-text);
  text-decoration: none;
  font-size: 0.9rem;
}

.oracle-ins-chip.is-current {
  border-color: var(--a-color-primary);
  color: var(--a-color-primary);
  font-weight: 600;
}

.oracle-research-panel {
  display: grid;
  gap: 0.75rem;
  margin-top: 0.75rem;
}


.oracle-attribution {
  margin-top: 2rem;
  border-top: 1px solid var(--a-color-border);
  padding-top: 1rem;
  padding-right: 4rem;
}

.oracle-attribution a {
  color: var(--a-color-primary);
  text-decoration: underline;
}

@media (max-width: 900px) {
  .oracle-detail {
    grid-template-columns: 1fr;
  }

  .oracle-detail__left,
  .oracle-detail__right {
    display: contents;
  }

  .oracle-hero-card {
    order: 1;
  }

  .oracle-detail__workbench {
    order: 2;
  }

  .oracle-detail__evolution {
    order: 3;
  }

  .oracle-sample-strip-panel {
    order: 4;
  }

  .oracle-note-card {
    order: 5;
  }
}

@media (max-width: 640px) {
  .oracle-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.5rem;
  }

  .oracle-glyph {
    padding: 0.55rem;
  }

  .oracle-toolbar :deep(.p-field) {
    max-width: 100%;
  }

  .oracle-hero-card__top {
    flex-direction: column;
  }

  .oracle-samples {
    flex-wrap: nowrap;
    overflow-x: auto;
    padding-bottom: 0.25rem;
  }

  .oracle-sample-thumb {
    flex: 0 0 56px;
  }
}

</style>
