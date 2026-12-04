<template>
  <div class="a-page-xl person-list-view">
    <PPageHeader title="历史人物" mb="1.25rem">
      <template #action>
        <PButton v-if="authStore.isAuthenticated" @click="showForm = true">新建人物</PButton>
      </template>
    </PPageHeader>

    <!-- Search -->
    <div class="person-search-bar">
      <PInput v-model="searchText" :disabled="deleting || !!deletingPerson" placeholder="按姓名、字、号或谥号检索…" class="person-search-input" @keyup.enter="doSearch" />
      <PButton variant="secondary" :disabled="deleting || !!deletingPerson" @click="doSearch">搜索</PButton>
    </div>

    <!-- Content list with PContentProgress -->
    <PContentProgress
      :loading="loading"
      :error="error"
      :retry="() => store.fetchPersons({ page: currentPage, limit, search: appliedSearch })"
    >
      <template #skeleton>
        <div class="person-list">
          <div v-for="i in 6" :key="i" style="padding:1rem 0;border-bottom:1px solid var(--a-color-border-soft)">
            <PSkeleton width="30%" height="20px" style="margin-bottom:8px" />
            <PSkeleton width="70%" height="16px" />
          </div>
        </div>
      </template>

      <!-- Empty -->
      <PEmpty v-if="persons.length === 0" text="暂无历史人物" title="暂无历史人物" description="建立人物档案与地图轨迹。" />

      <!-- List -->
      <div v-else class="person-list">
      <PContentCard
        v-for="person in persons"
        :key="person.id"
        force-show-actions
        @click="router.push(`/timeline/person/${person.id}`)"
      >
        <!-- Meta -->
        <template #meta>
          <span v-if="person.matched_alias" class="person-matched-alias">匹配别名：{{ person.matched_alias }}</span>
          <span v-if="person.tags?.length" class="a-badge">{{ person.tags[0] }}</span>
          <span v-if="personLifespan(person)" class="person-dates" style="margin-left:0.5rem">
            {{ personLifespan(person) }}
          </span>
        </template>

        <!-- Name -->
        <template #title>
          <span>{{ person.name }}</span>
          <span v-if="person.aliases?.length" class="person-alias-inline">
            （{{ person.aliases.slice(0, 3).map((a) => a.alias).join(' / ') }}）
          </span>
        </template>

        <!-- Biography -->
        <template #summary>
          {{ person.bio }}
        </template>

        <!-- Always-visible quick links -->
        <template #footer>
          <div class="person-card-links">
            <RouterLink :to="`/timeline/person/${person.id}`" class="person-link" @click.stop>
              查看档案与行迹 →
            </RouterLink>
            <RouterLink :to="`/timeline/map?person_ids=${person.id}`" class="person-link" @click.stop>
              地球看行迹 →
            </RouterLink>
          </div>
        </template>

        <!-- Management Actions -->
        <template v-if="canManage(person)" #actions>
          <div style="display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap">
            <button class="card-action-btn" @click.stop="startEdit(person)" title="编辑">✎ 编辑</button>
            <button
              class="card-action-btn card-action-danger"
              :disabled="loading || deleting || !!deletingPerson"
              @click.stop="startDelete(person)"
              title="删除"
            >✕ 删除</button>
          </div>
        </template>
      </PContentCard>
    </div>
    </PContentProgress>

    <div v-if="persons.length > 0 && (paginationInvalidated || persons.length < personsTotal)" style="margin-top:1.5rem;text-align:center">
      <PButton
        variant="secondary"
        :loading="loading"
        :disabled="loading || deleting || !!deletingPerson"
        :label="error || paginationInvalidated ? '加载失败，请重试' : '加载更多'"
        loading-text="加载中..."
        @click="loadMore"
      />
    </div>

    <!-- Create/Edit Person Modal -->
    <PModal v-if="showForm" size="md" :title="editingPerson ? '编辑人物' : '新建人物'" @close="closeForm">
      <div class="form-group">
        <label class="form-label">姓名 *</label>
        <PInput v-model="form.name" placeholder="历史人物姓名" />
      </div>
      <div class="form-row">
        <div class="form-group" style="flex:1">
          <label class="form-label">出生日期</label>
          <PInput v-model="form.birth_date" placeholder="yyyy/mm/dd" />
        </div>
        <div class="form-group" style="flex:1">
          <label class="form-label">去世日期</label>
          <PInput v-model="form.death_date" placeholder="yyyy/mm/dd" />
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">简介</label>
        <PTextarea v-model="form.bio" :rows="4" placeholder="人物生平简介" />
      </div>
      <div class="form-group">
        <label class="form-label">标签 (逗号分隔)</label>
        <PInput v-model="tagsInput" placeholder="政治家, 军事家, 哲学家" />
      </div>
      <template #footer>
        <PButton variant="secondary" @click="closeForm">取消</PButton>
        <PButton :disabled="submitting" @click="submitForm">
          {{ submitting ? '保存中...' : (editingPerson ? '保存' : '创建') }}
        </PButton>
      </template>
    </PModal>

    <!-- Confirm Delete -->
    <PConfirm
      :show="!!deletingPerson"
      title="删除人物"
      :message="deletingPerson ? `确定要删除「${deletingPerson.name}」及其所有地点记录吗？此操作不可撤销。` : ''"
      :danger="true"
      :loading="deleting"
      loading-text="删除中..."
      @confirm="doDelete"
      @cancel="cancelDelete"
    />
  </div>
</template>

<script setup lang="ts">
import { reportError } from '@/utils/logger'
import { ref, onMounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useRouter } from 'vue-router'
import { useTimelineStore } from '@/stores/timeline'
import { useAuthStore } from '@/stores/auth'
import { isAdminRole } from '@/utils/roles'
import PButton from '@/components/ui/PButton.vue'
import PContentProgress from '@/components/ui/PContentProgress.vue'
import PSkeleton from '@/components/ui/PSkeleton.vue'
import PModal from '@/components/ui/PModal.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PPageHeader from '@/components/ui/PPageHeader.vue'
import PInput from '@/components/ui/PInput.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import PConfirm from '@/components/ui/PConfirm.vue'
import type { TimelinePerson } from '@/types'
import PContentCard from '@/components/ui/PContentCard.vue'
import TimelinePersonEditorSheet from '@/components/timeline/TimelinePersonEditorSheet.vue'
import { formatHistoricalYear } from '@/utils/historicalDate'

const store = useTimelineStore()
const authStore = useAuthStore()
const router = useRouter()

const {
  persons,
  personsTotal,
  personsLoading: loading,
  personsError: error,
} = storeToRefs(store)

const searchText = ref('')
const appliedSearch = ref('')
const currentPage = ref(1)
const paginationInvalidated = ref(false)
const invalidatedSearch = ref('')
const limit = 20
const showForm = ref(false)
const editingPerson = ref<TimelinePerson | null>(null)
const deletingPerson = ref<TimelinePerson | null>(null)
const deleting = ref(false)
const submitting = ref(false)

const form = ref({ name: '', bio: '', birth_date: '', death_date: '' })
const tagsInput = ref('')

const canManage = (p: TimelinePerson) =>
  authStore.isAuthenticated &&
  (p.user_id === authStore.user?.uuid || isAdminRole(authStore.user?.role))

const formatYear = (d?: string) => {
  if (!d) return ''
  return d.slice(0, 4)
}

const personLifespan = (p: TimelinePerson) => {
  const b = p.birth_year ? formatHistoricalYear(p.birth_year, Boolean(p.birth_circa)) : formatYear(p.birth_date)
  const d = p.death_year ? formatHistoricalYear(p.death_year, Boolean(p.death_circa)) : formatYear(p.death_date)
  if (b && d) return `${b} — ${d}`
  return b || d || ''
}

const doSearch = async () => {
  if (deleting.value || deletingPerson.value) return
  const requestedSearch = searchText.value.trim()
  const succeeded = await store.fetchPersons({
    search: requestedSearch || undefined,
    page: 1,
    limit,
  })
  if (succeeded) {
    appliedSearch.value = requestedSearch
    currentPage.value = 1
    paginationInvalidated.value = false
  }
}

const reloadFirstPage = async (search = appliedSearch.value) => {
  const succeeded = await store.fetchPersons({
    search: search || undefined,
    page: 1,
    limit,
  })
  if (succeeded) {
    appliedSearch.value = search
    currentPage.value = 1
    paginationInvalidated.value = false
  }
}

const loadMore = async () => {
  if (loading.value || deleting.value || deletingPerson.value) return
  if (paginationInvalidated.value) {
    await reloadFirstPage(invalidatedSearch.value)
    return
  }
  const nextPage = currentPage.value + 1
  const succeeded = await store.fetchPersons({
    search: appliedSearch.value || undefined,
    page: nextPage,
    limit,
  })
  if (succeeded) currentPage.value = nextPage
}

const startEdit = (p: TimelinePerson) => {
  editingPerson.value = p
  form.value = {
    name: p.name,
    bio: p.bio || '',
    birth_date: p.birth_date ? p.birth_date.slice(0, 10) : '',
    death_date: p.death_date ? p.death_date.slice(0, 10) : '',
  }
  tagsInput.value = (p.tags || []).join(', ')
  showForm.value = true
}

const startDelete = (p: TimelinePerson) => {
  if (loading.value || deleting.value || deletingPerson.value) return
  deletingPerson.value = p
}

const cancelDelete = () => {
  if (!deleting.value) deletingPerson.value = null
}

const doDelete = async () => {
  if (!deletingPerson.value || deleting.value || loading.value) return
  const personId = deletingPerson.value.id
  const searchAtDelete = appliedSearch.value
  deleting.value = true
  try {
    await store.deletePerson(personId)
    deletingPerson.value = null
    invalidatedSearch.value = searchAtDelete
    paginationInvalidated.value = true
    await reloadFirstPage(searchAtDelete)
  } catch (error) {
    reportError(error)
  } finally {
    deleting.value = false
  }
}

const closeForm = () => {
  showForm.value = false
  editingPerson.value = null
  form.value = { name: '', bio: '', birth_date: '', death_date: '' }
  tagsInput.value = ''
}

const submitForm = async () => {
  if (!form.value.name) return
  submitting.value = true
  try {
    const tags = tagsInput.value
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
    const payload = { ...form.value, tags }
    if (editingPerson.value) {
      await store.updatePerson(editingPerson.value.id, payload)
    } else {
      const created = await store.createPerson(payload)
      // Navigate to map view for newly created person
      router.push(`/timeline/person/${created.id}`)
    }
    closeForm()
  } catch (e) {
    reportError(e)
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  void doSearch()
})
</script>

<style scoped>
.card-action-btn {
  background: none;
  border: none;
  cursor: pointer;
  font-size: 0.8rem;
  color: var(--a-color-muted-soft);
  padding: 2px 5px;
  transition: color 0.15s;
  line-height: 1;
}
.card-action-btn:hover { color: var(--a-color-fg); }
.card-action-danger:hover { color: var(--a-color-danger); }

.person-dates {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--a-color-muted);
  margin-bottom: 0.5rem;
}
.person-card-links {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
  margin-top: 0.45rem;
}
.person-link {
  font-size: 0.78rem;
  font-weight: 500;
  letter-spacing: 0;
  color: var(--a-color-fg);
  text-decoration: underline;
}

.form-group { margin-bottom: 1rem; }
.form-row { display: flex; gap: 1rem; margin-bottom: 1rem; }
.form-label {
  display: block;
  font-size: 0.75rem;
  font-weight: 500;
  letter-spacing: 0;
  margin-bottom: 0.4rem;
}

.person-search-bar {
  display: flex;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.person-search-input {
  flex: 1;
  min-width: 14rem;
  max-width: 24rem;
}

.person-matched-alias {
  display: inline-block;
  margin-right: 0.4rem;
  padding: 1px 6px;
  border: 1px solid #b4842a;
  border-radius: var(--a-radius-control);
  background: #fdf8ec;
  color: #854d0e;
  font-size: 0.72rem;
  font-weight: 500;
}

.person-alias-inline {
  font-size: 0.78rem;
  color: var(--a-color-muted);
  font-weight: 400;
}
</style>
