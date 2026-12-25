<template>
  <PModal
    v-model="visible"
    title="下载全字库"
    size="md"
    data-testid="oracle-export-modal"
  >
    <div v-if="!auth.isAuthenticated" class="oracle-export-guest">
      <p class="oracle-export-guest__text">请登录后下载全字库索引与原图包。</p>
      <div class="oracle-export-packages is-locked">
        <div v-for="pkg in packages" :key="pkg.scope" class="oracle-export-row is-disabled">
          <div class="oracle-export-row__info">
            <strong>{{ pkg.title }}</strong>
            <small>{{ pkg.description }}</small>
          </div>
          <span class="oracle-export-row__size">{{ formatSize(pkg.size_bytes) }}</span>
        </div>
      </div>
      <div class="oracle-export-guest__actions">
        <PButton
          variant="primary"
          size="sm"
          :to="{ path: '/login', query: { redirect: route.fullPath } }"
          data-testid="oracle-export-login-btn"
        >
          前往登录
        </PButton>
      </div>
    </div>

    <div v-else class="oracle-export-auth">
      <p v-if="notice" role="status" class="oracle-export-notice">{{ notice }}</p>
      <div class="oracle-export-packages">
        <div v-for="pkg in packages" :key="pkg.scope" class="oracle-export-row">
          <div class="oracle-export-row__info">
            <strong>{{ pkg.title }}</strong>
            <small>{{ pkg.description }}</small>
          </div>
          <div class="oracle-export-row__actions">
            <span class="oracle-export-row__size">{{ formatSize(pkg.size_bytes) }}</span>
            <a
              v-if="pkg.available"
              class="oracle-export-btn"
              :href="exportUrl(pkg.scope)"
              :download="pkg.filename"
              :data-testid="`oracle-export-download-${pkg.scope}`"
            >
              <Download :size="13" aria-hidden="true" />
              <span>下载</span>
            </a>
            <span v-else class="oracle-export-unavail">暂不可用</span>
          </div>
        </div>
      </div>
    </div>
  </PModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Download } from 'lucide-vue-next'
import PButton from '@/components/ui/PButton.vue'
import PModal from '@/components/ui/PModal.vue'
import { useAuthStore } from '@/stores/auth'
import { useApiUrl } from '@/composables/useApiUrl'
import { oracleGet } from '@/api/oracle'

interface ExportPackage {
  scope: string
  title: string
  description: string
  filename: string
  size_bytes?: number
  available: boolean
}

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const auth = useAuthStore()
const route = useRoute()

const visible = computed({
  get: () => props.modelValue,
  set: (v: boolean) => emit('update:modelValue', v),
})

const defaultPackages: ExportPackage[] = [
  {
    scope: 'metadata',
    title: '全库索引与释文',
    description: '字形条目、甲片索引与卜辞参考释文（JSONL ZIP）',
    filename: 'oracle-corpus-metadata.zip',
    available: true,
  },
  {
    scope: 'rubbing',
    title: 'OBIMD 拓片原图包',
    description: '包含 OBIMD 整版甲骨拓片原始图像',
    filename: 'oracle-obimd-rubbing.zip',
    size_bytes: 558891008,
    available: true,
  },
  {
    scope: 'facsimile',
    title: 'OBIMD 摹本原图包',
    description: '包含 OBIMD 整版甲骨摹本原始图像',
    filename: 'oracle-obimd-facsimile.zip',
    size_bytes: 211812352,
    available: true,
  },
  {
    scope: 'hust',
    title: 'HUST-OBC 字形图包',
    description: '包含 HUST-OBC 单字甲骨字形图像',
    filename: 'oracle-hust-obc.zip',
    size_bytes: 608174080,
    available: true,
  },
]

const packages = ref<ExportPackage[]>(defaultPackages)
const notice = ref('')

function exportUrl(scope: string): string {
  return `${useApiUrl()}/oracle/export?scope=${encodeURIComponent(scope)}`
}

function formatSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '约 5–10 MB'
  const mb = bytes / (1024 * 1024)
  return `${mb >= 100 ? Math.round(mb) : mb.toFixed(1)} MB`
}

async function refreshPackages() {
  if (!auth.isAuthenticated) return
  notice.value = ''
  try {
    const list = await oracleGet<ExportPackage[]>('/export/packages')
    if (Array.isArray(list) && list.length) {
      packages.value = list
    }
  } catch {
    notice.value = '下载包信息加载失败，可稍后重试。'
  }
}

watch(
  () => [visible.value, auth.isAuthenticated] as const,
  ([open, authed]) => {
    if (open && authed) {
      void refreshPackages()
    }
  },
  { immediate: true },
)
</script>

<style scoped>
.oracle-export-guest,
.oracle-export-auth {
  display: grid;
  gap: 1rem;
}

.oracle-export-guest__text {
  margin: 0;
  font-size: 0.9rem;
  color: var(--a-color-text-secondary);
}

.oracle-export-guest__actions {
  display: flex;
  justify-content: flex-end;
}

.oracle-export-notice {
  margin: 0;
  font-size: 0.82rem;
  color: var(--a-color-muted);
}

.oracle-export-packages {
  display: grid;
  gap: 0.6rem;
}

.oracle-export-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.75rem 0.85rem;
  border: 1px solid var(--a-color-border);
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface);
}

.oracle-export-row.is-disabled {
  opacity: 0.72;
}

.oracle-export-row__info {
  display: grid;
  gap: 0.2rem;
  min-width: 0;
}

.oracle-export-row__info strong {
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--a-color-text);
}

.oracle-export-row__info small {
  font-size: 0.78rem;
  color: var(--a-color-muted);
}

.oracle-export-row__actions {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-shrink: 0;
}

.oracle-export-row__size {
  font-size: 0.78rem;
  color: var(--a-color-text-secondary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.oracle-export-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  min-height: 30px;
  padding: 0.25rem 0.65rem;
  border: 1px solid var(--a-color-fg);
  border-radius: var(--a-radius-control);
  background: var(--a-color-fg);
  color: var(--a-color-bg);
  font-size: 0.78rem;
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
}

.oracle-export-btn:hover {
  opacity: 0.9;
}

.oracle-export-unavail {
  font-size: 0.78rem;
  color: var(--a-color-muted);
}
</style>
