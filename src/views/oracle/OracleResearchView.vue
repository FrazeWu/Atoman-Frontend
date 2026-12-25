<template>
  <section class="oracle-research">
    <p class="oracle-muted">
      收录 30 个待核查字例样本与同版上下文对照，供对比邻近字境与形体异同。
    </p>
    <p v-if="error" class="oracle-error" role="alert">{{ error }}</p>
    <p v-else-if="loading && !candidates.length" role="status" class="oracle-muted">正在加载待核查字形…</p>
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
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import PButton from '@/components/ui/PButton.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PSearchInput from '@/components/ui/PSearchInput.vue'
import OracleGlyphImage from '@/components/oracle/OracleGlyphImage.vue'
import { oracleEntryLink, oracleGet, oracleImage, type OracleCandidate } from '@/api/oracle'

const candidates = ref<OracleCandidate[]>([])
const researchQuery = ref('')
const researchLimit = ref(12)
const loading = ref(false)
const error = ref('')
let controller: AbortController | null = null

const filteredCandidates = computed(() => {
  const q = researchQuery.value.trim().toLowerCase()
  return candidates.value.filter((c) => c.label.toLowerCase().includes(q))
})

watch(researchQuery, () => {
  researchLimit.value = 12
})

async function load() {
  controller?.abort()
  const ac = new AbortController()
  controller = ac
  loading.value = true
  error.value = ''
  try {
    const result = await oracleGet<OracleCandidate[]>('/research', {}, ac.signal)
    if (!ac.signal.aborted) candidates.value = result
  } catch (e) {
    if (!ac.signal.aborted) {
      error.value = e instanceof Error ? e.message : '加载失败，请重试'
    }
  } finally {
    if (controller === ac) {
      loading.value = false
      controller = null
    }
  }
}

onMounted(() => {
  void load()
})

onBeforeUnmount(() => {
  controller?.abort()
})
</script>

<style scoped>
.oracle-research {
  display: grid;
  gap: 0.75rem;
}

.oracle-muted {
  margin: 0;
  color: var(--a-color-text-secondary);
  font-size: 0.85rem;
  overflow-wrap: anywhere;
  line-height: 1.65;
}

.oracle-error {
  margin: 0;
  color: var(--a-color-danger, #dc2626);
  font-size: 0.85rem;
}

.oracle-research-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
  gap: 0.75rem;
  margin: 0.25rem 0;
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

.oracle-record details {
  font-size: 0.85rem;
}

.oracle-record summary {
  cursor: pointer;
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
</style>
