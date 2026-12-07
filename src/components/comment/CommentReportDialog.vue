<template>
  <PModal :model-value="modelValue" title="举报" size="sm" :above-player="abovePlayer" :closable="!pending" :close-on-backdrop="!pending" @update:model-value="!pending && $emit('update:modelValue', $event)">
    <form class="comment-report" @submit.prevent>
      <label>
        <span>原因</span>
        <select v-model="reason" required>
          <option value="spam">垃圾信息</option>
          <option value="harassment">骚扰或攻击</option>
          <option value="hate">仇恨内容</option>
          <option value="sexual">色情内容</option>
          <option value="violence">暴力内容</option>
          <option value="misinformation">虚假信息</option>
          <option value="other">其他</option>
        </select>
      </label>
      <PTextarea v-model="note" label="补充说明" :rows="3" placeholder="输入详细说明" />
      <p v-if="error" class="comment-report__error" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <PButton type="button" size="sm" variant="secondary" :disabled="pending" @click="$emit('update:modelValue', false)">取消</PButton>
      <PButton
        type="button"
        size="sm"
        data-test="submit-report"
        :disabled="pending"
        :loading="pending"
        loading-text="提交中…"
        @click="submit"
      >
        提交
      </PButton>
    </template>
  </PModal>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'

import type { CommentReportReason, ReportCommentInput } from '@/api/comments'
import PButton from '@/components/ui/PButton.vue'
import PModal from '@/components/ui/PModal.vue'
import PTextarea from '@/components/ui/PTextarea.vue'

defineOptions({ name: 'CommentReportDialog' })

const props = withDefaults(defineProps<{
  modelValue: boolean
  onSubmit?: (input: ReportCommentInput) => Promise<unknown>
  abovePlayer?: boolean
}>(), {
  abovePlayer: false,
})
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  submit: [input: ReportCommentInput]
}>()

const reason = ref<CommentReportReason>('spam')
const note = ref('')
const error = ref('')
const pending = ref(false)

function reset() {
  reason.value = 'spam'
  note.value = ''
  error.value = ''
}

watch(() => props.modelValue, (visible, previous) => {
  if (visible && !previous) reset()
})

async function submit() {
  if (pending.value) return
  if (reason.value === 'other' && !note.value.trim()) {
    error.value = '请填写补充说明'
    return
  }
  error.value = ''
  const input = { reason: reason.value, note: note.value.trim() }
  if (!props.onSubmit) {
    emit('submit', input)
    return
  }
  pending.value = true
  try {
    await props.onSubmit(input)
    reset()
    emit('update:modelValue', false)
  } catch {
    error.value = '举报失败，请重试'
  } finally {
    pending.value = false
  }
}
</script>

<style scoped>
.comment-report { display: grid; gap: 1rem; }
.comment-report label { display: grid; gap: 0.45rem; color: var(--a-color-muted); font-size: var(--a-text-sm); font-weight: 500; }
.comment-report select { min-height: 42px; padding: 0 0.65rem; border: 1px solid var(--a-color-border); border-radius: var(--a-radius-control); background: var(--a-color-bg); color: var(--a-color-text); font: inherit; }
.comment-report__actions { display: flex; justify-content: flex-end; gap: 0.5rem; }
.comment-report__submit { min-height: 32px; padding: 0 14px; border: 1px solid var(--a-color-text); border-radius: var(--a-radius-control); background: var(--a-color-text); color: var(--a-color-bg); font: inherit; font-size: 0.72rem; font-weight: 600; cursor: pointer; }
.comment-report__error { margin: 0; color: var(--a-color-danger); font-size: var(--a-text-sm); }
</style>
