<template>
  <PModal
    :model-value="modelValue"
    :title="title"
    size="sm"
    :above-player="abovePlayer"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="content-report-dialog">
      <PSelect
        v-model="reason"
        label="举报原因"
        :options="reasonOptions"
        :disabled="submitting"
      />
      <a class="content-report-dialog__rules" href="/guidelines" target="_blank" rel="noopener" data-test="report-guidelines-link">查看社区规范</a>
      <PTextarea
        v-model="note"
        label="补充说明"
        :placeholder="reason === 'other' ? '请描述具体问题（必填）' : '可填写补充说明'"
        :rows="3"
        :disabled="submitting"
        :maxlength="500"
      />
      <p v-if="error" class="content-report-dialog__error" role="alert">{{ error }}</p>
    </div>
    <template #footer>
      <div class="content-report-dialog__footer">
        <PButton
          type="button"
          variant="secondary"
          :disabled="submitting"
          @click="emit('update:modelValue', false)"
        >
          取消
        </PButton>
        <PButton
          type="button"
          data-testid="content-report-submit"
          :loading="submitting"
          loading-text="提交中..."
          @click="submit"
        >
          提交举报
        </PButton>
      </div>
    </template>
  </PModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import PButton from '@/components/ui/PButton.vue'
import PModal from '@/components/ui/PModal.vue'
import PSelect from '@/components/ui/PSelect.vue'
import PTextarea from '@/components/ui/PTextarea.vue'
import {
  ALL_CONTENT_REPORT_REASONS,
  CONTENT_REPORT_REASON_LABELS,
  formatContentReportError,
  type ContentReportReason,
  type SubmitReportReasonInput,
} from '@/api/reports'

defineOptions({ name: 'ContentReportDialog' })

const props = withDefaults(defineProps<{
  modelValue: boolean
  title?: string
  abovePlayer?: boolean
  reasons?: ContentReportReason[]
  onSubmit: (input: SubmitReportReasonInput) => Promise<void>
}>(), {
  title: '举报内容',
  abovePlayer: false,
  reasons: undefined,
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  submitted: []
}>()

const allowedReasons = computed<ContentReportReason[]>(() =>
  props.reasons && props.reasons.length ? props.reasons : ALL_CONTENT_REPORT_REASONS,
)

const reasonOptions = computed(() =>
  allowedReasons.value.map((value) => ({
    value,
    label: CONTENT_REPORT_REASON_LABELS[value],
  })),
)

const reason = ref<ContentReportReason>(allowedReasons.value[0] || 'spam')
const note = ref('')
const error = ref('')
const submitting = ref(false)

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    reason.value = allowedReasons.value[0] || 'spam'
    note.value = ''
    error.value = ''
  },
)

async function submit() {
  if (submitting.value) return
  const trimmedNote = note.value.trim()
  if (reason.value === 'other' && !trimmedNote) {
    error.value = '选择“其他原因”时请填写具体说明。'
    return
  }
  submitting.value = true
  error.value = ''
  try {
    await props.onSubmit({
      reason: reason.value,
      note: trimmedNote,
    })
    emit('submitted')
    emit('update:modelValue', false)
  } catch (err) {
    error.value = formatContentReportError(err)
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.content-report-dialog {
  display: grid;
  gap: 0.85rem;
}

.content-report-dialog__rules {
  justify-self: start;
  font-size: var(--a-text-sm);
  color: var(--a-color-text-secondary);
}

.content-report-dialog__error {
  margin: 0;
  color: var(--a-color-danger);
  font-size: var(--a-text-sm);
}

.content-report-dialog__footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
}
</style>
