<template>
  <section class="oracle-page">
    <PPageHeader :title="title" :sub="subtitle" />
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

    <template v-if="mode === 'learn' || mode === 'catalog'">
      <div v-if="mode === 'learn'" class="oracle-toolbar oracle-stage-bar">
        <div class="oracle-stage-pills" role="group" aria-label="学习阶段">
          <PButton
            v-for="s in stages"
            :key="s.value"
            :variant="stage === s.value ? 'primary' : 'secondary'"
            @click="setStage(s.value)"
          >
            {{ s.label }}
          </PButton>
        </div>
        <PButton :to="{ path: '/oracle/practice', query: { stage } }" variant="secondary">
          开始练习
        </PButton>
      </div>

      <p v-if="stats" class="oracle-muted oracle-stats-line">
        收录 {{ stats.entries.toLocaleString() }} 条字形 · {{ stats.samples.toLocaleString() }} 个拓片字例
        <template v-if="mode === 'learn'">
          · 本阶段已学 {{ learnedCount }} / {{ stage === 'all' ? stats.entries : stageSize }}
        </template>
      </p>

      <PSearchInput
        v-model="query"
        placeholder="输入汉字或甲片著录号（如 H20332）"
        :loading="loading"
        @search="search"
        @clear="search"
      />

      <div v-if="mode === 'catalog'" class="oracle-toolbar">
        <PSelect v-model="status" :options="statusOptions" label="标注状态" @update:model-value="resetList" />
        <PSelect v-model="origin" :options="originOptions" label="来源" @update:model-value="resetList" />
        <PSelect v-model="sort" :options="sortOptions" label="排序" @update:model-value="resetList" />
      </div>

      <p v-if="loading" role="status" class="oracle-muted">正在检索字形…</p>

      <div v-if="items.length" class="oracle-grid">
        <RouterLink
          v-for="item in items"
          :key="item.id"
          class="oracle-glyph"
          :to="oracleEntryLink(item.id)"
        >
          <div class="oracle-glyph__frame">
            <OracleGlyphImage
              :src="oracleImage(item.id)"
              :alt="`${item.display || item.label || '甲骨'} 字形`"
              width="100%"
              height="100%"
              :fallback-text="item.display || item.label"
            />
          </div>
          <strong class="oracle-glyph__char">{{ item.display || item.label }}</strong>
          <small>{{ oracleLabels[item.status] || item.status }}</small>
          <small>
            {{ item.occurrence_count }} 字例
            <span v-if="store.profile.learned.includes(item.id)" class="oracle-glyph__learned">· 已学</span>
          </small>
        </RouterLink>
      </div>
      <PEmpty v-else-if="!loading && !error" title="未找到字形" description="试试更换现代汉字或甲片著录号。" />
      <PaginationBar :meta="pageMeta" :loading="loading" @change="changePage" />
    </template>

    <template v-else-if="mode === 'entry'">
      <div class="oracle-entry-nav">
        <PButton variant="ghost" size="sm" :to="{ path: '/oracle/catalog' }">返回字形库</PButton>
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
              <p v-if="entry.note" class="oracle-hero-note">{{ entry.note }}</p>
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

        <div v-if="entry.origin !== 'hust'" class="oracle-section">
          <OraclePlateViewer
            :entry-id="entry.id"
            :sample-ordinal="ordinal"
            :rubbing-name="sample?.rubbing_name"
            :inscription="inscription"
          />
        </div>

        <div v-if="uncertain" class="oracle-section">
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
      </template>
    </template>

    <template v-else-if="mode === 'practice'">
      <div class="oracle-toolbar">
        <PSelect v-model="quizStage" label="练习范围" :options="stages" />
        <PButton :disabled="!store.ready || loading" @click="startQuiz('normal')">开始练习</PButton>
        <PButton
          variant="secondary"
          :disabled="!store.ready || !dueCount || loading"
          @click="startQuiz('due')"
        >
          到期复习 ({{ dueCount }})
        </PButton>
        <PButton
          variant="secondary"
          :disabled="!store.ready || !wrongCount || loading"
          @click="startQuiz('wrong')"
        >
          错题专项 ({{ wrongCount }})
        </PButton>
      </div>
      <p class="oracle-muted">
        依据参考标注字表随机出题；答错 10 分钟后复测，答对逐步拉长复习间隔。
      </p>

      <div v-if="question" class="oracle-quiz">
        <p class="oracle-quiz__progress">
          第 {{ questionIndex + 1 }} / {{ questions.length }} 题 · 已答对 {{ correct }}
        </p>
        <div class="oracle-quiz__frame">
          <OracleGlyphImage
            :src="oracleImage(question.id, 0, 'preview', 'medium')"
            alt="请选择此字形的对应现代字"
            width="100%"
            height="100%"
            loading="eager"
            :fallback-text="question.reference || '字形'"
          />
        </div>
        <div class="oracle-options">
          <PButton
            v-for="opt in question.options"
            :key="opt"
            variant="secondary"
            :class="{
              'is-quiz-correct': answer !== null && opt === question.reference,
              'is-quiz-wrong': answer === opt && opt !== question.reference,
            }"
            :disabled="answer !== null || !store.ready"
            @click="chooseAnswer(opt)"
          >
            {{ opt }}
          </PButton>
        </div>
        <p
          v-if="answer !== null"
          role="status"
          class="oracle-quiz__result"
          :class="answer === question.reference ? 'is-correct' : 'is-wrong'"
        >
          {{ answer === question.reference ? '回答正确' : '参考对应字：' + question.reference }}
        </p>
        <div v-if="answer !== null" class="oracle-quiz__next">
          <PButton @click="advanceQuiz">{{ questionIndex + 1 === questions.length ? '完成' : '下一题' }}</PButton>
          <PButton variant="ghost" size="sm" :to="oracleEntryLink(question.id)">查看字形档案</PButton>
        </div>
      </div>
      <div v-else-if="questions.length" class="oracle-quiz">
        <h2>完成练习</h2>
        <p>本轮答对 {{ correct }} / {{ questions.length }} 题</p>
        <PButton @click="startQuiz(quizMode)">再来一轮</PButton>
      </div>
      <PEmpty v-else-if="!loading" title="选择范围开始练习" />
    </template>

    <template v-else-if="mode === 'research'">
      <p class="oracle-muted">
        收录 30 个待核查字例样本与同版上下文对照，供对比邻近字境与形体异同。
      </p>
      <PSearchInput v-model="researchQuery" placeholder="按参考标签关键词筛选" :show-action-button="false" />
      <div class="oracle-research-grid">
        <article v-for="c in filteredCandidates.slice(0, researchLimit)" :key="c.id" class="oracle-record">
          <RouterLink :to="oracleEntryLink(c.id)" class="oracle-candidate-title">
            <OracleGlyphImage :src="oracleImage(c.id)" width="76" height="76" alt="待核查字形" :fallback-text="c.label" />
            <div>
              <strong>#{{ c.rank }} · {{ c.label }}</strong>
              <small>待核查</small>
            </div>
          </RouterLink>
          <p>{{ c.documents }} 块甲片 · {{ c.occurrences }} 字例 · {{ c.sentences }} 条文例</p>
          <p class="oracle-muted">入框图像 {{ c.in_bounds }}/{{ c.sampled }} · 对照样本 {{ c.comparison_count }}</p>
          <details v-if="c.pairs?.length">
            <summary>{{ c.pairs.length }} 组上下文对照</summary>
            <div v-for="p in c.pairs" :key="p.comparison_token" class="oracle-record">
              <p>{{ p.references?.join('、') || '暂无参考对应字' }} · {{ p.patterns }} 组同境</p>
              <RouterLink :to="oracleEntryLink(c.id, p.target_ordinal)">目标字例 #{{ p.target_ordinal + 1 }}</RouterLink>
              <span> · </span>
              <RouterLink :to="oracleEntryLink(p.comparison_id, p.comparison_ordinal)">
                对照字例 #{{ p.comparison_ordinal + 1 }}
              </RouterLink>
            </div>
          </details>
        </article>
      </div>
      <PButton v-if="researchLimit < filteredCandidates.length" variant="secondary" @click="researchLimit += 12">
        加载更多
      </PButton>
      <PEmpty v-if="!loading && !filteredCandidates.length && !error" title="没有匹配候选" />
    </template>

    <template v-else>
      <p class="oracle-muted">
        {{ auth.isAuthenticated ? '学习档案已同步至当前账号。' : '当前为访客状态，档案保存在本地浏览器。' }}
      </p>
      <div class="oracle-toolbar">
        <PButton v-if="!auth.isAuthenticated" :to="{ path: '/login', query: { redirect: '/oracle/profile' } }">
          登录同步
        </PButton>
        <PButton v-else :disabled="!store.ready" variant="secondary" @click="importGuest">合并访客记录</PButton>
        <PButton :disabled="!store.ready" variant="secondary" @click="exportProfile">导出备份</PButton>
        <PButton :disabled="!store.ready" variant="secondary" @click="fileInput?.click()">导入备份</PButton>
        <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="importFile" />
      </div>
      <p class="oracle-muted">支持导入 JSON 备份；合并时优先保留已有笔记。</p>
      <PActionFeedback :message="feedback" />

      <div class="oracle-profile-stats">
        <div class="oracle-stat-chip">
          <span>已学</span>
          <strong>{{ store.profile.learned.length }}</strong>
        </div>
        <div class="oracle-stat-chip">
          <span>收藏</span>
          <strong>{{ store.profile.favorites.length }}</strong>
        </div>
        <div class="oracle-stat-chip">
          <span>笔记</span>
          <strong>{{ Object.keys(store.profile.notes).length }}</strong>
        </div>
        <div class="oracle-stat-chip">
          <span>答题正确率</span>
          <strong>{{ attempts ? Math.round(((attempts - errors) * 100) / attempts) + '%' : '—' }}</strong>
        </div>
        <div class="oracle-stat-chip">
          <span>待复习</span>
          <strong>{{ dueCount }}</strong>
        </div>
      </div>

      <div class="oracle-toolbar">
        <PSelect v-model="profileFilter" :options="profileOptions" label="档案类别" />
        <PSearchInput v-model="profileQuery" placeholder="搜索释字或笔记内容" :show-action-button="false" />
      </div>

      <div class="oracle-research-grid">
        <article v-for="id in personalIds.slice(0, personalLimit)" :key="id" class="oracle-record">
          <RouterLink :to="oracleEntryLink(id)" class="oracle-candidate-title">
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
            </div>
          </RouterLink>
          <p v-if="store.profile.notes[id]">{{ store.profile.notes[id] }}</p>
          <p v-if="store.profile.dossiers[id]">
            {{ store.profile.dossiers[id].claim }} · {{ store.profile.dossiers[id].evidence.length }} 条证据
          </p>
          <p v-if="store.profile.reviews[id]" class="oracle-muted">
            已练 {{ store.profile.reviews[id].attempts }} 次 · 错 {{ store.profile.reviews[id].errors }} 次
          </p>
        </article>
      </div>
      <PButton v-if="personalLimit < personalIds.length" variant="secondary" @click="personalLimit += 24">
        加载更多
      </PButton>
      <PEmpty v-if="!personalIds.length" title="暂无记录" />
    </template>

    <footer class="oracle-attribution">
      拓片与摹本语料来源：HUST-OBC、OBIMD。古文字与演变矢量参考自
      <a :href="evolutionNoticeUrl" target="_blank" rel="noopener">hanzi-glyphs-svg</a>
      （金文/篆/隶 CC0 1.0，甲骨 JGW 轮廓 CC BY 4.0，正楷 Ma Shan Zheng / 行书 Zhi Mang Xing 遵循 SIL OFL 1.1）。参考标注仅作学习辅助，不代表定论考释。
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useOracleStore } from '@/stores/oracle'
import PPageHeader from '@/components/ui/PPageHeader.vue'
import PSectionHeader from '@/components/ui/PSectionHeader.vue'
import PButton from '@/components/ui/PButton.vue'
import PBadge from '@/components/ui/PBadge.vue'
import PSearchInput from '@/components/ui/PSearchInput.vue'
import PSelect from '@/components/ui/PSelect.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PActionFeedback from '@/components/ui/PActionFeedback.vue'
import PaginationBar from '@/components/ui/PaginationBar.vue'
import OracleGlyphImage from '@/components/oracle/OracleGlyphImage.vue'
import OracleRubbingWorkbench from '@/components/oracle/OracleRubbingWorkbench.vue'
import OracleEvolutionStrip from '@/components/oracle/OracleEvolutionStrip.vue'
import OraclePlateViewer from '@/components/oracle/OraclePlateViewer.vue'
import {
  oracleGet,
  oracleImage,
  oracleEntryLink,
  oracleLabels,
  type OracleEntry,
  type OraclePage,
  type OracleStats,
  type OracleSample,
  type OracleInscription,
  type OracleQuestion,
  type OracleCandidate,
  type OracleDossier,
  type OracleEvidence,
} from '@/api/oracle'
import { evolutionBaseUrl } from '@/utils/oracleEvolution'
import { nextReview } from './profileData'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const store = useOracleStore()

const mode = computed(() => route.path.split('/')[2] || 'learn')
const titles: Record<string, string> = {
  learn: '甲骨文学习',
  catalog: '全量字形库',
  entry: '字形档案',
  practice: '识字练习',
  research: '待核查字形',
  profile: '我的学习档案',
}
const subtitles: Record<string, string> = {
  learn: '按频次分阶认读甲骨拓片字形',
  catalog: '检索现代对应字、字形分类与甲片著录',
  entry: '',
  practice: '看拓片识现代字，按间隔安排复习',
  research: '待核查字形样本与同版上下文对照',
  profile: '个人收藏、笔记、错题与研究记录',
}
const title = computed(() => titles[mode.value] || titles.learn)
const subtitle = computed(() => subtitles[mode.value] ?? '')
const evolutionNoticeUrl = computed(() => `${evolutionBaseUrl()}/NOTICE.txt`)

const stages = [
  { value: 'intro', label: '入门字 · 13' },
  { value: 'essential', label: '核心字 · 120' },
  { value: 'frequent', label: '常用字 · 500' },
  { value: 'all', label: '全部字形' },
]
const statusOptions = [
  { value: 'all', label: '全部状态' },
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
  { value: 'rare', label: '低频优先' },
  { value: 'alpha', label: '释文字序' },
]

const query = ref('')
const status = ref('all')
const origin = ref('all')
const sort = ref('popular')
const stage = ref('intro')
const page = ref(1)
const total = ref(0)
const limit = 24
const items = ref<OracleEntry[]>([])
const stats = ref<OracleStats | null>(null)
const pageMeta = computed(() => ({
  page: page.value,
  page_size: limit,
  total: total.value,
  has_more: page.value * limit < total.value,
}))
const stageSize = computed(
  () => (({ intro: 13, essential: 120, frequent: 500 } as Record<string, number>)[stage.value] || 0),
)
const stageIds = ref<string[]>([])
const learnedCount = computed(() =>
  stage.value === 'all'
    ? store.profile.learned.length
    : stageIds.value.filter((id) => store.profile.learned.includes(id)).length,
)

const loading = ref(false)
const error = ref('')
const feedback = ref('')

const entry = ref<OracleEntry | null>(null)
const samples = ref<OracleSample[]>([])
const ordinal = ref(0)
const inscription = ref<OracleInscription | null>(null)
const sample = computed(() => samples.value.find((x) => x.ordinal === ordinal.value))
const uncertain = computed(
  () => entry.value && !['editorial_reference', 'dataset_reference'].includes(entry.value.status),
)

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

const quizStage = ref('intro')
const questions = ref<OracleQuestion[]>([])
const questionIndex = ref(0)
const answer = ref<string | null>(null)
const correct = ref(0)
const quizMode = ref<'normal' | 'due' | 'wrong'>('normal')
const question = computed(() => questions.value[questionIndex.value])
const reviewRows = computed(() => Object.values(store.profile.reviews))
const dueCount = computed(() => reviewRows.value.filter((r) => r.due <= Date.now()).length)
const wrongCount = computed(() => reviewRows.value.filter((r) => r.errors > 0).length)
const attempts = computed(() => reviewRows.value.reduce((n, r) => n + r.attempts, 0))
const errors = computed(() => reviewRows.value.reduce((n, r) => n + r.errors, 0))

const candidates = ref<OracleCandidate[]>([])
const researchQuery = ref('')
const researchLimit = ref(12)
const filteredCandidates = computed(() =>
  candidates.value.filter((c) => c.label.toLowerCase().includes(researchQuery.value.trim().toLowerCase())),
)

const fileInput = ref<HTMLInputElement | null>(null)
const profileFilter = ref('favorites')
const profileQuery = ref('')
const personalLimit = ref(24)
const profileOptions = [
  { value: 'favorites', label: '收藏' },
  { value: 'learned', label: '已学' },
  { value: 'notes', label: '笔记' },
  { value: 'wrong', label: '错题本' },
  { value: 'due', label: '到期复习' },
  { value: 'research', label: '研究档案' },
]

const personalIds = computed(() => {
  const p = store.profile
  const f = profileFilter.value
  const ids =
    f === 'favorites'
      ? p.favorites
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
  return ids.filter((id) =>
    [id, p.meta[id]?.display, p.notes[id], p.dossiers[id]?.claim, p.reviews[id]?.question.reference]
      .join(' ')
      .toLowerCase()
      .includes(q),
  )
})

function profileRecordSummary(id: string): string {
  const tags: string[] = []
  if (store.profile.favorites.includes(id)) tags.push('已收藏')
  if (store.profile.learned.includes(id)) tags.push('已学')
  if (store.profile.notes[id]) tags.push('笔记')
  if (store.profile.dossiers[id]) tags.push('研究')
  return tags.join(' · ') || '学习记录'
}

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

async function loadList() {
  const learning = mode.value === 'learn'
  const selectedStage = learning ? stage.value : 'all'
  await run(async (signal) => {
    const data = await oracleGet<OraclePage<OracleEntry>>(
      '/entries',
      {
        q: query.value,
        stage: selectedStage,
        origin: learning ? 'all' : origin.value,
        status: learning ? 'all' : status.value,
        sort: learning ? 'popular' : sort.value,
        page: page.value,
        limit,
      },
      signal,
    )
    if (signal.aborted) return
    items.value = data.items
    total.value = data.total
    if (learning && selectedStage !== 'all') {
      const ids: string[] = []
      const pages = Math.ceil(stageSize.value / 60)
      for (let n = 1; n <= pages; n++) {
        const group = await oracleGet<OraclePage<OracleEntry>>(
          '/entries',
          { stage: selectedStage, page: n, limit: 60 },
          signal,
        )
        ids.push(...group.items.map((e) => e.id))
      }
      if (!signal.aborted) stageIds.value = ids
    }
  })
}

function search() {
  page.value = 1
  void loadList()
}
function resetList() {
  search()
}
function changePage(p: number) {
  page.value = p
  void loadList()
}
function setStage(s: string) {
  stage.value = s
  search()
}
function selectSample(n: number) {
  if (entry.value && n >= 0 && n < entry.value.image_count) {
    void router.replace(oracleEntryLink(entry.value.id, n))
  }
}

async function loadEntry() {
  const id = String(route.query.id || '')
  const n = Number(route.query.n || 0)
  const old = entry.value?.id
  if (old !== id) {
    entry.value = null
  }
  inscription.value = null
  samples.value = []
  await run(async (signal) => {
    const e = await oracleGet<OracleEntry>('/entry', { id }, signal)
    const o = Number.isSafeInteger(n) ? Math.max(0, Math.min(e.image_count - 1, n)) : 0
    const data = await oracleGet<OraclePage<OracleSample>>(
      '/samples',
      { id, page: Math.floor(o / 12) + 1, limit: 12 },
      signal,
    )
    if (signal.aborted) return
    entry.value = e
    ordinal.value = o
    samples.value = data.items
    if (old !== id) syncDraft()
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

function toggle(key: 'favorites' | 'learned') {
  const e = entry.value
  if (!e) return
  store.edit((p) => {
    p[key] = p[key].includes(e.id) ? p[key].filter((id) => id !== e.id) : [...p[key], e.id]
    p.meta[e.id] = { display: e.display }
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

function shuffle<T>(arr: T[]) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

async function startQuiz(m: 'normal' | 'due' | 'wrong') {
  quizMode.value = m
  questions.value = []
  questionIndex.value = 0
  answer.value = null
  correct.value = 0
  if (m !== 'normal') {
    questions.value = reviewRows.value
      .filter((r) => (m === 'due' ? r.due <= Date.now() : r.errors > 0))
      .sort((a, b) => a.due - b.due)
      .slice(0, 8)
      .map((r) => ({ ...r.question, options: shuffle(r.question.options) }))
    if (!questions.value.length) error.value = '暂无符合条件的复习题'
    return
  }
  await run(async (signal) => {
    const data = await oracleGet<{ items: OracleQuestion[] }>(
      '/quiz',
      { stage: quizStage.value, count: 8 },
      signal,
    )
    if (!signal.aborted) questions.value = data.items
  })
}

function chooseAnswer(opt: string) {
  const q = question.value
  if (!q || answer.value !== null || !store.ready) return
  answer.value = opt
  const ok = opt === q.reference
  if (ok) correct.value++
  store.edit((p) => {
    p.reviews[q.id] = nextReview(q, p.reviews[q.id], ok)
    p.meta[q.id] = { display: q.reference }
  })
}

function advanceQuiz() {
  questionIndex.value++
  answer.value = null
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

watch([researchQuery], () => (researchLimit.value = 12))
watch([profileQuery, profileFilter], () => (personalLimit.value = 24))
watch(
  () => route.fullPath,
  () => {
    request?.abort()
    error.value = ''
    if (mode.value === 'learn' || mode.value === 'catalog') {
      query.value = String(route.query.q || '')
      status.value = String(route.query.status || 'all')
      page.value = 1
      void loadList()
    } else if (mode.value === 'entry') {
      void loadEntry()
    } else if (mode.value === 'research') {
      void run(async (signal) => {
        const result = await oracleGet<OracleCandidate[]>('/research', {}, signal)
        if (!signal.aborted) candidates.value = result
      })
    } else if (mode.value === 'practice') {
      quizStage.value = String(route.query.stage || 'intro')
      questions.value = []
      questionIndex.value = 0
      answer.value = null
    }
  },
  { immediate: true },
)

void oracleGet<OracleStats>('/stats')
  .then((v) => (stats.value = v))
  .catch(() => {})

onBeforeUnmount(() => request?.abort())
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

.oracle-stage-bar {
  align-items: center;
  justify-content: space-between;
}

.oracle-stage-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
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

.oracle-quiz {
  display: grid;
  justify-items: center;
  gap: 1rem;
  margin: 1.5rem auto;
  max-width: 34rem;
  text-align: center;
}

.oracle-quiz__progress {
  margin: 0;
  font-size: 0.9rem;
  color: var(--a-color-text-secondary);
}

.oracle-quiz__frame {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 240px;
  height: 240px;
  padding: 0.75rem;
  overflow: hidden;
  box-sizing: border-box;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: #ffffff;
}

.oracle-quiz__frame :deep(.oracle-glyph-img-wrap) {
  background: #ffffff;
}

.oracle-quiz__frame :deep(img) {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

.oracle-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(5rem, 1fr));
  gap: 0.75rem;
  width: 100%;
}

.oracle-options :deep(.p-button) {
  min-height: 44px;
  font-size: 1.3rem;
}

.oracle-options :deep(.p-button.is-quiz-correct),
.oracle-options :deep(.p-button.is-quiz-correct:disabled) {
  border-color: var(--a-color-success);
  background: color-mix(in srgb, var(--a-color-success) 12%, var(--a-color-bg));
  color: var(--a-color-success);
  opacity: 1;
}

.oracle-options :deep(.p-button.is-quiz-wrong),
.oracle-options :deep(.p-button.is-quiz-wrong:disabled) {
  border-color: var(--a-color-danger, #dc2626);
  background: color-mix(in srgb, var(--a-color-danger, #dc2626) 10%, var(--a-color-bg));
  color: var(--a-color-danger, #dc2626);
  opacity: 1;
}

.oracle-quiz__result {
  margin: 0;
  font-weight: 500;
}

.oracle-quiz__result.is-correct {
  color: var(--a-color-success);
}

.oracle-quiz__result.is-wrong {
  color: var(--a-color-danger, #dc2626);
}

.oracle-quiz__next {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.oracle-research-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
  gap: 0.75rem;
  margin: 1rem 0;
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

.oracle-record p {
  white-space: pre-wrap;
  margin: 0.5rem 0;
}

.oracle-record details {
  font-size: 0.85rem;
}

.oracle-record summary {
  cursor: pointer;
}

.oracle-profile-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: 0.6rem;
  margin: 1rem 0;
}

.oracle-stat-chip {
  display: grid;
  gap: 0.2rem;
  padding: 0.75rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-card);
  background: var(--a-color-surface);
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

.oracle-attribution {
  margin-top: 2rem;
  border-top: 1px solid var(--a-color-border);
  padding-top: 1rem;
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
