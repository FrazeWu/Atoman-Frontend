<template>
  <div ref="editorPageRef" class="editor-page">
    <div class="editor-shell">
      <div v-if="error && !editorLoadFailed" class="editor-error a-error" role="alert">
        <span>{{ error }}</span>
        <PButton v-if="hasPostConflict" type="button" size="sm" variant="ghost" @click="openConflictModal">刷新文章</PButton>
      </div>
      <div v-if="editorLoadFailed" class="editor-load-failure" role="alert">
        <p>{{ error || '编辑器加载失败，请刷新重试' }}</p>
        <PButton type="button" variant="secondary" @click="void initializeEditor()">重试</PButton>
      </div>
      <section v-if="markdownImportDiagnostics.length" class="import-diagnostics" aria-label="导入提示">
        <p v-for="diagnostic in markdownImportDiagnostics" :key="`${diagnostic.code}-${diagnostic.line}`">
          {{ diagnostic.line ? `第 ${diagnostic.line} 行：` : '' }}{{ diagnostic.message }}
        </p>
      </section>

      <div
        v-if="!editorLoadFailed"
        class="editor-layout"
      >
        <main class="col-center">
          <template v-if="contentReady">
            <PostEditorTopbar
              :is-edit="isEdit"
              :draft-status="draftStatus"
              :content-source="contentSource"
              :saving="saving"
              :exporting="exporting"
              :content-mode="contentMode"
              :preview-open="previewOpen"
              :publication-open="publicationReviewVisible"
              :publication-can-confirm="canConfirmPublication"
              :publication-busy="Boolean(saving) || scheduling || coverUploading"
              :publication-intent="publicationIntent || undefined"
              @import-file="handleFileUpload"
              @open-draft-manager="openDraftManager"
              @export-markdown="handleMarkdownExport"
              @go-back="goBack"
              @toggle-preview="togglePreview"
              @update:content-mode="contentMode = $event"
              @open-version-history="versionHistoryOpen = true"
              @save-draft="saveDraft"
              @save-published="handlePublishAction"
            />

            <div ref="publicationSheetTopAnchor" class="editor-top-info" role="status" aria-live="polite">
              <div class="editor-top-info__group">
                <span>{{ editorCharacterCount }} 字</span>
                <span class="editor-top-info__sep" aria-hidden="true">·</span>
                <span>{{ editorReadingTime }}</span>
                <template v-if="outlineHeadings.length > 0">
                  <span class="editor-top-info__sep" aria-hidden="true">·</span>
                  <button
                    type="button"
                    class="editor-outline-pill-btn"
                    :class="{ 'is-active': outlineOpen }"
                    aria-label="查看文章大纲"
                    @click="outlineOpen = !outlineOpen"
                  >
                    <ListTree :size="12" aria-hidden="true" />
                    <span>{{ outlineHeadings.length }} 节大纲</span>
                  </button>
                </template>
              </div>
              <div class="editor-top-info__group editor-top-info__group--secondary">
                <span>{{ contentMode === 'markdown' ? 'Markdown' : 'Visual' }}</span>
                <template v-if="contentMode !== 'visual'">
                  <span class="editor-top-info__sep" aria-hidden="true">·</span>
                  <span>{{ lineNumbersVisible ? '行号已开启' : '行号已关闭' }}</span>
                </template>
              </div>
            </div>

            <div class="editor-format-row">
              <PostEditorFormattingToolbar
                :line-numbers="contentMode === 'visual' ? false : lineNumbersVisible"
                :hide-line-numbers="contentMode === 'visual'"
                :outline-open="outlineOpen"
                :outline-count="outlineHeadings.length"
                @command="executeFormattingCommand"
                @update:line-numbers="lineNumbersVisible = $event"
                @toggle-outline="outlineOpen = !outlineOpen"
              />
            </div>

            <div class="editor-workspace">
              <section class="editor-canvas" :class="{ 'is-preview-open': previewOpen }">
                <div class="editor-body">
                  <PEditor
                    ref="editorRef"
                    v-model="editorBody"
                    :mode="previewOpen ? 'split' : 'normal'"
                    :live-preview="contentMode === 'visual'"
                    :no-border="true"
                    :enable-embeds="true"
                    :enable-mentions="true"
                    :enable-collab="shouldEnableCollab"
                    :collab-room-id="collabRoomId"
                    :protect-first-line="true"
                    :show-mode-toggle="false"
                    :show-sync-scroll-toggle="false"
                    :show-toolbar="false"
                    :show-reference-trigger="false"
                    :line-numbers="contentMode === 'visual' ? false : lineNumbersVisible"
                    :show-whitespace="true"
                    @update:line-numbers="lineNumbersVisible = $event"
                    @collab-ready="handleCollabReady"
                    @active-heading-change="activeHeadingLine = $event"
                  />
                </div>

                <PostEditorOutlinePanel
                  :show="outlineOpen"
                  :headings="outlineHeadings"
                  :active-line="outlineActiveLine"
                  @close="outlineOpen = false"
                  @select-heading="handleSelectHeading"
                />
              </section>
            </div>
          </template>

          <div v-else class="editor-loading">加载中…</div>
        </main>
      </div>
    </div>

    <PostPublicationSheet
      :show="publicationReviewVisible"
      :intent="publicationIntent || 'publish'"
      :above-player="true"
      :partial-top-anchor="publicationSheetTopAnchor"
      :channel-name="studio.currentChannel?.name || ''"
      :channel-collections="channelCollections"
      :selected-collection-id="primaryCollectionId"
      :summary="form.summary"
      :visibility="form.visibility"
      :tags="form.tags"
      :cover-url="form.cover_url"
      :cover-uploading="coverUploading"
      :cover-upload-error="coverUploadError"
      :scheduled-at="scheduledAt"
      :scheduling="scheduling"
      :saving="saving"
      :schedule="scheduleInfo"
      :warnings="publicationWarnings"
      :blocking-errors="publicationBlockingErrors"
      :error="error"
      @close="closePublicationReview"
      @update:intent="publicationIntent = $event"
      @select-collection="onCollectionSelect"
      @update:summary="form.summary = $event"
      @update:visibility="form.visibility = $event"
      @update:tags="form.tags = $event"
      @cover-upload="handleCoverUpload"
      @remove-cover="removeCover"
      @update:scheduled-at="scheduledAt = $event"
    />

    <PostEditorDraftRecoveryModal
      v-if="recoveryModalVisible && pendingDraftCandidate"
      :title="recoveryModalTitle"
      :label="recoveryModalLabel"
      :message="recoveryModalText"
      :draft-title="pendingDraftCandidate.payload.title"
      :preview="draftRecoveryPreview"
      :keep-label="keepCurrentContentLabel"
      :above-player="true"
      :collab-conflict="isCollabConflict"
      @keep="keepCurrentContent"
      @discard="discardPendingDraft"
      @restore="restorePendingDraft"
    />

    <PostEditorConflictModal
      :show="conflictModalVisible"
      :local-title="form.title"
      :local-content="form.content"
      :remote-title="remotePostData?.title || ''"
      :remote-content="remotePostData?.content || ''"
      :remote-updated-at="remotePostData?.updated_at || ''"
      :loading-remote="loadingRemotePost"
      :saving="resolvingConflict"
      :above-player="true"
      @close="!resolvingConflict && (conflictModalVisible = false)"
      @overwrite="handleConflictOverwrite"
      @discard="handleConflictDiscard"
    />

    <PModal :show="draftManagerVisible" above-player title="草稿管理" size="md" @close="closeDraftManager">
      <div class="draft-manager-body">
        <div class="draft-manager-grid">
          <div class="draft-manager-card a-card-sm">
            <span class="a-label">本地草稿</span>
            <strong>{{ localDraftStatusText }}</strong>
            <p class="a-muted">保存在当前浏览器中，刷新页面后仍可恢复。</p>
          </div>

          <div class="draft-manager-card a-card-sm">
            <span class="a-label">云端草稿</span>
            <strong>{{ cloudDraftStatusText }}</strong>
            <p class="a-muted">登录状态下自动同步，可在其他会话中继续写作。</p>
          </div>
        </div>

        <div v-if="deferredDraftCandidate" class="draft-manager-card draft-manager-card-accent a-card-sm">
          <span class="a-label">待恢复草稿</span>
          <strong>{{ deferredDraftCandidate.payload.title || '未命名草稿' }}</strong>
          <p class="a-muted">{{ deferredDraftCandidate.source === 'server' ? '云端' : '本地' }}版本，保存于 {{ formatSavedTime(deferredDraftCandidate.savedAt) }}</p>
          <p class="draft-manager-preview">{{ deferredDraftSummary }}</p>
        </div>

        <div v-if="serverDraftState === 'error'" class="draft-manager-warning">
          云端草稿同步失败，当前变更仍保存在本地。你可以稍后重试同步，或继续在当前会话中编辑。
        </div>
      </div>

      <template #footer>
        <div class="draft-recovery-actions">
          <PButton type="button" variant="secondary" @click="closeDraftManager">关闭</PButton>
          <PButton
            v-if="authStore.token && hasMeaningfulDraft(draftPayload)"
            type="button"
            variant="secondary"
            @click="syncDraftNow"
          >
            立即同步
          </PButton>
          <PButton
            v-if="hasDraftManagerAccess"
            type="button"
            variant="ghost"
            @click="clearSavedDrafts"
          >
            清除已保存草稿
          </PButton>
          <PButton
            v-if="deferredDraftCandidate"
            type="button"
            variant="primary"
            @click="restoreDeferredFromManager"
          >
            恢复最新草稿
          </PButton>
        </div>
      </template>
    </PModal>

    <PModal :show="leaveConfirmVisible" above-player title="草稿仍在同步" size="sm" @close="cancelLeave">
      <div class="leave-confirm-body">
        <p class="leave-confirm-text">{{ leaveConfirmText }}</p>
        <p class="a-muted">继续离开会中断当前这次保存或同步，最新改动可能无法写入草稿。</p>
      </div>

      <template #footer>
        <div class="draft-recovery-actions">
          <PButton type="button" variant="secondary" @click="cancelLeave">留在此页</PButton>
          <PButton type="button" variant="primary" @click="confirmLeave">继续离开</PButton>
        </div>
      </template>
    </PModal>

    <PostVersionHistoryModal
      v-if="versionHistoryOpen && isEdit"
      :post-id="String(route.params.id || '')"
      above-player
      @close="versionHistoryOpen = false"
      @restored="handleVersionRestored"
    />
  </div>
</template>

<script setup lang="ts">
import { apiRequestResult } from '@/api/client'
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { closeOverlayWithHistoryFallback, STUDIO_EDITOR_OVERLAY_PATTERNS } from '@/router/overlayHistory'
import { studioContentLocation } from '@/router/studioEditor'

import { ListTree } from 'lucide-vue-next'
import PEditor from '@/components/shared/PEditor.vue'
import PostEditorFormattingToolbar from '@/components/blog/PostEditorFormattingToolbar.vue'
import type { PostEditorCommand } from '@/components/blog/postEditorCommands'
import PostEditorTopbar from '@/components/blog/PostEditorTopbar.vue'
import PButton from '@/components/ui/PButton.vue'
import PModal from '@/components/ui/PModal.vue'
import PostEditorDraftRecoveryModal from '@/components/blog/PostEditorDraftRecoveryModal.vue'
import PostEditorConflictModal from '@/components/blog/PostEditorConflictModal.vue'
import PostEditorOutlinePanel from '@/components/blog/PostEditorOutlinePanel.vue'
import PostVersionHistoryModal from '@/components/blog/PostVersionHistoryModal.vue'
import { useApi } from '@/composables/useApi'
import type { BlogScheduleStatus } from '@/composables/useContentLifecycle'
import { useAuthStore } from '@/stores/auth'
import { useStudioStore } from '@/stores/studio'
import PostPublicationSheet from '@/components/blog/PostPublicationSheet.vue'
import { usePostEditorCollections } from '@/composables/blog/usePostEditorCollections'
import { usePostEditorPublication } from '@/composables/blog/usePostEditorPublication'
import { usePostEditorOutline } from '@/composables/blog/usePostEditorOutline'
import { useEditorVirtualKeyboard } from '@/composables/blog/useEditorVirtualKeyboard'
import { evaluateBlogPublicationQuality } from '@/utils/blogPublicationQuality'
import {
  parseDraftTimestamp,
  usePostEditorDraftSession,
  type BlogVisibility,
  type EditorDraftPayload,
  type PostEditorContentSource,
  type PostEditorDraftForm,
  type SaveTarget,
} from '@/composables/blog/usePostEditorDraftSession'
import { formatDiscussionQuote, useDraftStagingStore } from '@/stores/draftStaging'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const api = useApi()
const studio = useStudioStore()
const draftStagingStore = useDraftStagingStore()
const emit = defineEmits<{
  'title-change': [title: string]
}>()

const editorRef = ref<InstanceType<typeof PEditor> | null>(null)
const publicationSheetTopAnchor = ref<HTMLElement | null>(null)
const lineNumbersVisible = ref(true)
const previewOpen = ref(false)
const contentMode = ref<'markdown' | 'visual'>('markdown')
const exporting = ref(false)
const markdownImportID = ref<string | null>(null)
const markdownImportDiagnostics = ref<Array<{ code: string; line: number; message: string }>>([])

const executeFormattingCommand = (command: PostEditorCommand) => {
  editorRef.value?.executeCommand(command)
}

const togglePreview = () => {
  previewOpen.value = !previewOpen.value
}

const goBack = () => {
  const fallback = route.path.startsWith('/studio/manage/')
    ? '/studio/manage/calendar'
    : studioContentLocation('blog', route.query)
  closeOverlayWithHistoryFallback(router, fallback, STUDIO_EDITOR_OVERLAY_PATTERNS)
}

const saving = ref<SaveTarget | null>(null)
const preferredPublishStatus = ref<SaveTarget>('published')
const savedPostId = ref<string | null>(null)
const scheduling = ref(false)
const scheduledAt = ref('')
const scheduleInfo = ref<BlogScheduleStatus | null>(null)
const versionHistoryOpen = ref(false)

// ── 状态 ─────────────────────────────────────────────────
const isEdit = computed(() => !!route.params.id)
const collabRoomId = computed(() => {
  if (!isEdit.value) return undefined
  const postId = String(route.params.id || '').trim()
  return postId || undefined
})
const shouldEnableCollab = computed(() => Boolean(collabRoomId.value))
const contentReady = ref(!route.params.id)
const editorLoadFailed = ref(false)
const uploading = ref(false)
const coverUploading = ref(false)
const error = ref('')
const coverUploadError = ref('')
const contentSource = ref<PostEditorContentSource>('empty')
const loadedPostUpdatedAt = ref(0)
const loadedPostUpdatedAtRaw = ref('')
const hasPostConflict = ref(false)
const publicationReviewVisible = ref(false)
const publicationIntent = ref<'publish' | 'schedule' | null>(null)

const form = ref<PostEditorDraftForm>({
  title: '',
  content: '',
  summary: '',
  cover_url: '',
  visibility: 'public' as BlogVisibility,
  tags: [],
})

const editorPageRef = ref<HTMLElement | null>(null)
const outlineOpen = ref(false)
const activeHeadingLine = ref<number | null>(null)
const { headings: outlineHeadings } = usePostEditorOutline(computed(() => form.value.content))

useEditorVirtualKeyboard(editorPageRef, {
  onKeyboardOpen: () => {
    if (typeof window !== 'undefined' && window.innerWidth <= 640) {
      outlineOpen.value = false
    }
  },
})

// 编辑器文档第一行固定是 `# ${title}`，大纲行号只统计正文。
const outlineActiveLine = computed(() => {
  const line = activeHeadingLine.value
  if (line == null || line <= 1) return null
  return line - 1
})

const handleSelectHeading = (lineNumber: number) => {
  editorRef.value?.scrollToHeadingLine(lineNumber + 1)
}

const publicationWarnings = computed(() => evaluateBlogPublicationQuality({
  title: form.value.title,
  summary: form.value.summary,
  coverUrl: form.value.cover_url,
  content: form.value.content,
}))

const cleanCharCount = computed(() => (
  (form.value.title + form.value.content).replace(/\s/g, '').length
))

const editorCharacterCount = computed(() => (
  `${cleanCharCount.value.toLocaleString('zh-CN')}`
))

const editorReadingTime = computed(() => (
  `预计阅读 ${Math.max(1, Math.ceil(cleanCharCount.value / 400))} 分钟`
))

// ── Title-in-editor binding ──────────────────────────────
const editorBody = computed({
  get: () => `# ${form.value.title}\n${form.value.content}`,
  set: (val: string) => {
    if (!val || val === '# ' || val === '# \n') {
      form.value.title = ''
      form.value.content = ''
      return
    }
    const nl = val.indexOf('\n')
    const firstLine = nl >= 0 ? val.slice(0, nl) : val
    const titleMatch = firstLine.match(/^#+\s*(.*)$/)
    if (titleMatch) {
      form.value.title = titleMatch[1]
    } else {
      form.value.title = firstLine
    }
    const rawContent = nl >= 0 ? val.slice(nl + 1) : ''
    form.value.content = rawContent === '\n' ? '' : rawContent
  },
})

const replaceCollaborativeDocumentFromForm = () => {
  if (!shouldEnableCollab.value) return
  editorRef.value?.replaceDocument(`# ${form.value.title}\n${form.value.content}`)
}

const {
  channelCollections,
  selectedCollectionIds,
  existingCollectionIds,
  currentChannelId,
  selectedNonDefaultCollectionId,
  primaryCollectionId,
  derivedChannelId,
  authHeaders,
  ensureDefaultSelection,
  loadChannelCollections,
  onCollectionSelect,
} = usePostEditorCollections({
  isEdit,
  form,
  preferredPublishStatus,
  error,
})

const publicationBlockingErrors = computed(() => {
  const errors: string[] = []
  if (!form.value.title.trim()) errors.push('请输入文章标题')
  if (!form.value.content.trim()) errors.push('请输入文章内容')
  if (!currentChannelId.value) errors.push('请先创建频道')
  if (!selectedCollectionIds.value.length) errors.push('请选择一个合集')
  if (publicationIntent.value === 'schedule') {
    const publishAt = new Date(scheduledAt.value)
    if (!Number.isFinite(publishAt.getTime()) || publishAt.getTime() <= Date.now()) {
      errors.push('请选择未来的发布时间')
    }
  }
  return errors
})

const canConfirmPublication = computed(() => (
  publicationBlockingErrors.value.length === 0
  && contentReady.value
  && !uploading.value
  && !coverUploading.value
))

const applyEditorModeSetting = () => {
  contentMode.value = studio.settings.blog?.editor_mode || 'markdown'
}

const draftContextKey = computed(() => isEdit.value ? `blog:post:${String(route.params.id || '')}` : 'blog:new')
const draftPayload = computed<EditorDraftPayload>(() => ({
  context_key: draftContextKey.value,
  source_content_id: isEdit.value ? String(route.params.id || '') : undefined,
  title: form.value.title,
  content: form.value.content,
  summary: form.value.summary,
  cover_url: form.value.cover_url,
  visibility: form.value.visibility,
  tags: form.value.tags,
  channel_id: currentChannelId.value || derivedChannelId.value || undefined,
  collection_id: primaryCollectionId.value || undefined,
}))

const {
  recoveryModalVisible,
  pendingDraftCandidate,
  deferredDraftCandidate,
  draftManagerVisible,
  leaveConfirmVisible,
  serverDraftState,
  draftStatus,
  draftRecoveryPreview,
  deferredDraftSummary,
  hasDraftManagerAccess,
  localDraftStatusText,
  cloudDraftStatusText,
  leaveConfirmText,
  isCollabConflict,
  recoveryModalTitle,
  recoveryModalLabel,
  recoveryModalText,
  keepCurrentContentLabel,
  hasMeaningfulDraft,
  formatSavedTime,
  openDraftManager,
  keepCurrentContent,
  closeDraftManager,
  restorePendingDraft,
  discardPendingDraft,
  restoreDeferredFromManager,
  syncDraftNow,
  handleCollabReady,
  clearSavedDrafts,
  cancelLeave,
  confirmLeave,
  clearAllDrafts,
  allowNextRouteLeave,
  startDraftSession,
} = usePostEditorDraftSession({
  isEdit,
  draftContextKey,
  draftPayload,
  form,
  contentSource,
  channelCollections,
  selectedCollectionIds,
  loadedPostUpdatedAt,
  contentReady,
  saving,
  ensureDefaultSelection,
  getReplaceEditorDocument: () => {
    const replaceDocument = editorRef.value?.replaceDocument
    if (typeof replaceDocument !== 'function') {
      throw new Error('协作编辑器尚未就绪，暂时不能恢复草稿到共享文档')
    }
    return replaceDocument.bind(editorRef.value)
  },
})

const {
  loadPost,
  fetchRemotePost,
  save,
  schedulePublish,
  retrySchedule,
  conflictSaveTarget,
} = usePostEditorPublication({
  isEdit,
  form,
  contentSource,
  contentReady,
  loadedPostUpdatedAt,
  loadedPostUpdatedAtRaw,
  hasPostConflict,
  saving,
  savedPostId,
  markdownImportID,
  scheduling,
  scheduledAt,
  scheduleInfo,
  error,
  currentChannelId,
  primaryCollectionId,
  selectedNonDefaultCollectionId,
  selectedCollectionIds,
  existingCollectionIds,
  clearAllDrafts,
  allowNextRouteLeave,
})

const retryFailedSchedule = async () => {
  await retrySchedule()
}

const requestPublication = (intent: 'publish' | 'schedule') => {
  error.value = ''
  publicationIntent.value = intent
  publicationReviewVisible.value = true
}

const handlePublishAction = () => {
  if (publicationReviewVisible.value) {
    confirmPublication()
    return
  }
  requestPublication('publish')
}

const closePublicationReview = () => {
  publicationReviewVisible.value = false
  publicationIntent.value = null
}

const confirmPublication = () => {
  const intent = publicationIntent.value
  if (!intent || !canConfirmPublication.value) return
  if (intent === 'schedule') {
    void schedulePublish()
    return
  }
  if (intent === 'publish') void save('published')
}

const saveDraft = () => {
  void save('draft', false, true)
}

const conflictModalVisible = ref(false)
const loadingRemotePost = ref(false)
const resolvingConflict = ref(false)
const remotePostData = ref<{
  title: string
  content: string
  updated_at: string
  base_updated_at: string
} | null>(null)

const openConflictModal = async () => {
  conflictModalVisible.value = true
  loadingRemotePost.value = true
  try {
    const remote = await fetchRemotePost()
    if (remote) {
      remotePostData.value = {
        title: remote.title,
        content: remote.content,
        updated_at: remote.updated_at,
        base_updated_at: remote.updated_at,
      }
    }
  } finally {
    loadingRemotePost.value = false
  }
}

const handleConflictOverwrite = async () => {
  if (resolvingConflict.value) return
  resolvingConflict.value = true
  try {
    if (remotePostData.value?.base_updated_at) {
      loadedPostUpdatedAtRaw.value = remotePostData.value.base_updated_at
      loadedPostUpdatedAt.value = parseDraftTimestamp(remotePostData.value.base_updated_at)
    }
    const saved = await save(conflictSaveTarget.value, false, true)
    if (saved) {
      hasPostConflict.value = false
      conflictModalVisible.value = false
      remotePostData.value = null
    }
  } finally {
    resolvingConflict.value = false
  }
}

const handleConflictDiscard = async () => {
  conflictModalVisible.value = false
  remotePostData.value = null
  await refreshAfterConflict()
}

const refreshAfterConflict = async () => {
  error.value = ''
  hasPostConflict.value = false
  conflictModalVisible.value = false
  savedPostId.value = null
  const loaded = await loadPost()
  if (!loaded) {
    editorLoadFailed.value = true
    return
  }
  replaceCollaborativeDocumentFromForm()
}

watch(hasPostConflict, (isConflict) => {
  if (isConflict) {
    void openConflictModal()
  }
})

const handleVersionRestored = async () => {
  versionHistoryOpen.value = false
  savedPostId.value = null
  contentReady.value = false
  await clearAllDrafts()
  const loaded = await loadPost()
  if (!loaded) {
    contentReady.value = false
    editorLoadFailed.value = true
    return
  }
  replaceCollaborativeDocumentFromForm()
}

const uploadCoverFile = async (file: File) => {
  if (!authStore.token) {
    coverUploadError.value = '请先登录后再上传封面'
    return
  }

  const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp'])
  const maxSize = 5 * 1024 * 1024

  if (!allowedTypes.has(file.type)) {
    coverUploadError.value = '只支持 JPEG、PNG、GIF、WebP 格式的图片'
    return
  }
  if (file.size > maxSize) {
    coverUploadError.value = '图片不能超过 5MB'
    return
  }

  coverUploading.value = true
  coverUploadError.value = ''

  try {
    const formData = new FormData()
    formData.append('image', file)

    const res = await apiRequestResult(api.blog.uploadImage, {
      method: 'POST',
      headers: authHeaders.value,
      body: formData,
    })

    const data = await Promise.resolve(res.data).catch(() => null)
    if (!res.ok) {
      throw new Error(data?.error || '封面上传失败')
    }
    if (!data?.url) {
      throw new Error('服务器没有返回封面地址')
    }

    form.value.cover_url = data.url
    if (contentSource.value === 'empty') {
      contentSource.value = 'manual'
    }
  } catch (e) {
    coverUploadError.value = e instanceof Error ? e.message : '封面上传失败'
  } finally {
    coverUploading.value = false
  }
}

const handleCoverUpload = async (eventOrFile: Event | File) => {
  let file: File | undefined
  if (eventOrFile instanceof File) {
    file = eventOrFile
  } else if (eventOrFile && 'target' in eventOrFile) {
    const input = eventOrFile.target as HTMLInputElement
    file = input.files?.[0]
    input.value = ''
  }
  if (!file) return
  await uploadCoverFile(file)
}

const removeCover = () => {
  form.value.cover_url = ''
  coverUploadError.value = ''
}

// ── 导入 Markdown ─────────────────────────────────────────
const handleFileUpload = async (event: Event) => {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  if (!file) return
  uploading.value = true
  try {
    const formData = new FormData()
    formData.append('file', file)
    const res = await apiRequestResult(api.blog.markdownImport, {
      method: 'POST',
      headers: authHeaders.value,
      body: formData,
    })
    const data = await Promise.resolve(res.data).catch(() => null)
    if (!res.ok || !data) {
      throw new Error(data?.error || '导入 Markdown 失败')
    }
    const payload = data.data || data
    form.value.title = payload.title || file.name.replace(/\.(md|markdown|txt)$/i, '')
    form.value.summary = payload.summary || ''
    form.value.content = payload.content || ''
    markdownImportID.value = payload.import_id || null
    markdownImportDiagnostics.value = Array.isArray(payload.diagnostics) ? payload.diagnostics : []
    contentSource.value = 'imported'
    await nextTick()
    replaceCollaborativeDocumentFromForm()
  } catch (e) {
    error.value = '读取文件失败'
  } finally {
    uploading.value = false
    target.value = ''
  }
}

const handleMarkdownExport = async () => {
  const contentID = String(route.params.id || '')
  if (!contentID || exporting.value) return
  exporting.value = true
  try {
    const response = await fetch(api.blog.postExport(contentID), { headers: authHeaders.value })
    if (!response.ok) throw new Error('导出 Markdown 失败')
    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `blog-${contentID}.zip`
    link.click()
    URL.revokeObjectURL(url)
  } catch {
    error.value = '导出 Markdown 失败'
  } finally {
    exporting.value = false
  }
}

// ── 内容变化检测 ─────────────────────────────────────────
watch(() => form.value.title, (nv, ov) => {
  if (!ov && nv && contentSource.value === 'empty') contentSource.value = 'manual'
  emit('title-change', nv.trim())
})

watch(() => currentChannelId.value, async () => {
  await loadChannelCollections()
  applyEditorModeSetting()
})

const resetEditorStateForRoute = () => {
  form.value = { title: '', content: '', summary: '', cover_url: '', visibility: 'public', tags: [] }
  contentMode.value = 'markdown'
  contentSource.value = 'empty'
  loadedPostUpdatedAt.value = 0
  loadedPostUpdatedAtRaw.value = ''
  hasPostConflict.value = false
  conflictModalVisible.value = false
  remotePostData.value = null
  publicationReviewVisible.value = false
  publicationIntent.value = null
  outlineOpen.value = false
  activeHeadingLine.value = null
  scheduledAt.value = ''
  savedPostId.value = null
  markdownImportID.value = null
  markdownImportDiagnostics.value = []
  error.value = ''
  editorLoadFailed.value = false
  selectedCollectionIds.value = []
  existingCollectionIds.value = []
  channelCollections.value = []
  contentReady.value = !isEdit.value
}

let initializeSequence = 0
const initializeEditor = async () => {
  const sequence = ++initializeSequence
  const routePostID = String(route.params.id || '')
  resetEditorStateForRoute()
  try {
    await studio.loadState()
    if (sequence !== initializeSequence) return
    const loaded = await loadPost(routePostID)
    if (sequence !== initializeSequence) return
    if (!loaded) {
      contentReady.value = false
      editorLoadFailed.value = true
      return
    }
    if (!isEdit.value) contentReady.value = true
    await loadChannelCollections()
    if (sequence !== initializeSequence) return
    applyEditorModeSetting()
    await startDraftSession()
    await ingestPendingBookQuote()
  } catch {
    contentReady.value = false
    editorLoadFailed.value = true
    error.value = '编辑器加载失败，请刷新重试'
  }
}

const ingestPendingBookQuote = async () => {
  const staged = draftStagingStore.consumePendingQuote('blog_post')
  if (!staged) return
  if (staged.mode === 'append' && pendingDraftCandidate.value) {
    await restorePendingDraft()
  } else if (staged.mode === 'replace') {
    recoveryModalVisible.value = false
    pendingDraftCandidate.value = null
  }
  const formatted = formatDiscussionQuote(staged)
  if (staged.mode === 'append') {
    form.value.content = form.value.content?.trim()
      ? `${form.value.content.trim()}\n\n${formatted.content}`
      : formatted.content
  } else {
    if (!form.value.title?.trim() && formatted.title) {
      form.value.title = formatted.title
    }
    form.value.content = formatted.content
  }
  replaceCollaborativeDocumentFromForm()
  void syncDraftNow()
}

watch(() => route.params.id, () => { void initializeEditor() }, { immediate: true })
</script>

<style scoped>
@import "./postEditor.css";

/* Contract rules verified by tests/unit/views/blog/PostEditorView.layout.spec.ts */
.editor-page {
  height: calc(100dvh - var(--a-topbar-height, 3.5rem) - 0.75rem);
}

.editor-layout {
  grid-template-columns: minmax(0, 1fr);
}

.col-center {
  display: flex;
  min-width: 0;
}

.editor-workspace {
  flex: 1;
}

.editor-canvas {
  flex: 1;
}

.editor-body :deep(.cm-scroller) {
  overflow-y: auto !important;
}
</style>
