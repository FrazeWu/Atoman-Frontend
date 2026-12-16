<template>
  <MSheet
    :model-value="modelValue"
    title="写短笺"
    :close-on-backdrop="!effectiveSubmitting"
    @update:model-value="handleSheetVisibilityChange"
  >
    <div class="short-note-composer" data-testid="short-note-composer-sheet">
      <p v-if="error" class="short-note-composer__error" role="alert">{{ error }}</p>
      <textarea
        v-model="content"
        class="short-note-composer__textarea"
        placeholder="记录当下闪现的灵感或思考..."
        rows="5"
        maxlength="500"
        data-testid="composer-textarea"
      />

      <div class="short-note-composer__tools">
        <label class="short-note-composer__tool-btn" :class="{ 'is-disabled': uploading || mediaUrls.length >= 9 }">
          <MIcon name="plus" size="sm" />
          <span>{{ uploading ? '上传中...' : `添加图片 (${mediaUrls.length}/9)` }}</span>
          <input
            type="file"
            accept="image/*"
            multiple
            class="sr-only"
            data-testid="composer-image-input"
            :disabled="uploading || mediaUrls.length >= 9 || effectiveSubmitting"
            @change="handleImageSelected"
          />
        </label>
        <span class="short-note-composer__counter">{{ content.length }}/500</span>
      </div>

      <p v-if="uploadError" class="short-note-composer__error" data-testid="composer-upload-error" role="alert">{{ uploadError }}</p>

      <!-- Preview Images if attached -->
      <div v-if="mediaUrls.length" class="short-note-composer__image-grid" data-testid="composer-image-grid">
        <div v-for="(url, index) in mediaUrls" :key="`${url}-${index}`" class="short-note-composer__image-preview">
          <img :src="resolveMediaImageURL(url)" :alt="`预览图片 ${index + 1}`" class="preview-img" />
          <button
            type="button"
            class="remove-image-btn"
            :aria-label="`移除图片 ${index + 1}`"
            @click="removeImage(index)"
          >
            <MIcon name="xmark" size="xs" />
          </button>
        </div>
      </div>

      <div class="short-note-composer__actions">
        <MButton
          variant="secondary"
          size="sm"
          :disabled="effectiveSubmitting || uploading"
          @click="handleCancel"
        >
          取消
        </MButton>
        <MButton
          variant="primary"
          size="sm"
          :disabled="!content.trim() || content.length > 500 || effectiveSubmitting || uploading"
          data-testid="composer-submit-btn"
          @click="handleSubmit"
        >
          {{ effectiveSubmitting ? '发布中...' : '发布短笺' }}
        </MButton>
      </div>
    </div>
  </MSheet>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getActivePinia } from 'pinia'
import MSheet from '@mobile/components/ui/MSheet.vue'
import MButton from '@mobile/components/ui/MButton.vue'
import MIcon from '@mobile/components/ui/MIcon.vue'
import { apiRequestResult } from '@/api/client'
import { useApi } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'
import { resolveMediaImageURL } from '@/utils/mediaUrl'

const props = withDefaults(defineProps<{
  modelValue: boolean
  initialContent?: string
  submitting?: boolean
  error?: string
}>(), {
  initialContent: undefined,
  submitting: undefined,
  error: '',
})

const emit = defineEmits<{
  (e: 'update:modelValue', val: boolean): void
  (e: 'submit', payload: { content: string; image?: string; mediaUrls?: string[] }): void
}>()

const api = useApi()
const authStore = getActivePinia() ? useAuthStore() : null

const content = ref('')
const mediaUrls = ref<string[]>([])
const uploading = ref(false)
const uploadError = ref('')
const localSubmitting = ref(false)
const effectiveSubmitting = computed(() => Boolean(props.submitting ?? localSubmitting.value))

watch(
  () => [props.modelValue, props.initialContent] as const,
  ([open, initial], prev) => {
    if (open && initial && !content.value) {
      content.value = initial
    } else if (!open && prev?.[0]) {
      content.value = ''
      mediaUrls.value = []
      uploadError.value = ''
    }
  },
  { immediate: true },
)

function handleSheetVisibilityChange(val: boolean) {
  if (!val && (effectiveSubmitting.value || uploading.value)) return
  emit('update:modelValue', val)
}

function handleCancel() {
  if (effectiveSubmitting.value || uploading.value) return
  emit('update:modelValue', false)
}

async function handleImageSelected(e: Event) {
  const input = e.target as HTMLInputElement
  const files = Array.from(input.files ?? []).slice(0, 9 - mediaUrls.value.length)
  input.value = ''
  if (!files.length || uploading.value) return
  uploading.value = true
  uploadError.value = ''
  try {
    for (const file of files) {
      const body = new FormData()
      body.append('image', file)
      const response = await apiRequestResult(api.blog.uploadImage, {
        method: 'POST',
        headers: authStore?.token ? { Authorization: `Bearer ${authStore.token}` } : {},
        body,
      })
      const payload = response.data as { data?: { url?: string }; url?: string; error?: string } | null
      const url = payload?.data?.url ?? payload?.url
      if (!response.ok || !url) {
        throw new Error(response.error?.message || payload?.error || '图片上传失败')
      }
      mediaUrls.value.push(url)
    }
  } catch (err) {
    uploadError.value = err instanceof Error ? err.message : '图片上传失败'
  } finally {
    uploading.value = false
  }
}

function removeImage(index: number) {
  mediaUrls.value = mediaUrls.value.filter((_, itemIndex) => itemIndex !== index)
}

function handleSubmit() {
  const normalized = content.value.trim()
  if (!normalized || normalized.length > 500 || effectiveSubmitting.value || uploading.value) return
  localSubmitting.value = true
  try {
    emit('submit', {
      content: normalized,
      image: mediaUrls.value[0] || undefined,
      ...(mediaUrls.value.length ? { mediaUrls: [...mediaUrls.value] } : {}),
    })
    if (props.submitting === undefined) {
      content.value = ''
      mediaUrls.value = []
      uploadError.value = ''
      emit('update:modelValue', false)
    }
  } finally {
    localSubmitting.value = false
  }
}
</script>

<style scoped>
.short-note-composer {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 4px 0 16px;
}

.short-note-composer__error {
  margin: 0;
  font-size: 13px;
  color: var(--a-color-danger, #dc2626);
}

.short-note-composer__textarea {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid var(--a-color-border-soft, #e4e4e7);
  border-radius: var(--a-radius-card, 4px);
  padding: 12px;
  font-size: 16px;
  font-size: max(16px, 1rem);
  line-height: 1.6;
  color: var(--a-color-text, #18181b);
  background: var(--a-color-bg, #ffffff);
  resize: none;
  outline: none;
  font-family: inherit;
}

.short-note-composer__textarea:focus {
  border-color: var(--a-color-primary, #10b981);
}

.short-note-composer__tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.short-note-composer__tool-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 500;
  color: var(--a-color-text-secondary, #71717a);
  cursor: pointer;
  padding: 4px 8px;
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-surface-hover, #f4f4f5);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  border: 0;
}

.short-note-composer__counter {
  font-size: 11px;
  color: var(--a-color-text-secondary, #a1a1aa);
}

.short-note-composer__tool-btn.is-disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.short-note-composer__image-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.short-note-composer__image-preview {
  position: relative;
  display: block;
  width: 100%;
  border-radius: var(--a-radius-card, 4px);
  overflow: hidden;
  border: 1px solid var(--a-color-border-soft, #e4e4e7);
}

.preview-img {
  width: 100%;
  height: 90px;
  object-fit: cover;
  display: block;
}

.remove-image-btn {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 20px;
  height: 20px;
  border-radius: var(--a-radius-control, 4px);
  background: rgba(0, 0, 0, 0.6);
  color: #ffffff;
  border: none;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.short-note-composer__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 8px;
  position: sticky;
  bottom: 0;
  background: var(--a-color-bg, #ffffff);
  z-index: 2;
}
</style>
