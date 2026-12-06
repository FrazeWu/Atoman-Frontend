<template>
  <PModal
    :show="show"
    size="md"
    title="发起社区引用质询"
    :closable="!submitting"
    :close-on-backdrop="!submitting"
    @close="!submitting && $emit('close')"
  >
    <div class="challenge-modal" data-test="debate-challenge-modal">
      <div class="challenge-modal__target">
        <span class="challenge-modal__target-type">{{ targetTypeText }}</span>
        <strong class="challenge-modal__target-label">{{ targetLabel || targetId }}</strong>
      </div>

      <div class="challenge-modal__field">
        <span class="challenge-modal__label">质询原因</span>
        <div class="challenge-modal__reasons" role="radiogroup" aria-label="质询原因">
          <button
            v-for="option in reasonOptions"
            :key="option.value"
            type="button"
            class="challenge-modal__reason"
            :class="{ 'is-selected': reasonCode === option.value }"
            :data-test="`challenge-reason-${option.value}`"
            :aria-pressed="reasonCode === option.value"
            @click="reasonCode = option.value"
          >
            {{ option.label }}
          </button>
        </div>
      </div>

      <div class="challenge-modal__field">
        <div class="challenge-modal__rationale-head">
          <span class="challenge-modal__label">质询理由与说明</span>
          <button
            type="button"
            class="challenge-modal__picker-toggle"
            data-test="challenge-toggle-picker"
            @click="showPicker = !showPicker"
          >
            {{ showPicker ? '收起站内引用搜索' : '插入站内反证引用' }}
          </button>
        </div>

        <DebateReferencePicker
          v-if="showPicker"
          :exclude-debate-id="debateId"
          @select="appendReferenceToken"
        />

        <div
          v-if="attachedReferences.length > 0"
          class="challenge-modal__attached"
          aria-label="已附带反证引用"
        >
          <span class="challenge-modal__attached-label">已附带反证：</span>
          <span
            v-for="(item, idx) in attachedReferences"
            :key="`${item.raw}-${idx}`"
            class="challenge-modal__attached-chip"
          >
            <span class="challenge-modal__attached-kind">{{ item.kindLabel }}</span>
            <span class="challenge-modal__attached-title">{{ item.label }}</span>
            <button
              type="button"
              class="challenge-modal__attached-remove"
              :aria-label="`移除引用 ${item.label}`"
              @click="detachReference(item.raw)"
            >
              ×
            </button>
          </span>
        </div>

        <PReferenceField
          v-model="rationale"
          data-test="challenge-rationale"
          variant="textarea"
          :rows="4"
          placeholder="说明该引用或证据为何存疑，可点击右上角检索并附带站内反证资料..."
        />
      </div>

      <p v-if="localError || error" class="challenge-modal__error" data-test="challenge-error" role="alert">
        {{ localError || error }}
      </p>
    </div>

    <template #footer>
      <PButton type="button" variant="secondary" :disabled="submitting" @click="$emit('close')">
        取消
      </PButton>
      <PButton
        type="button"
        data-test="submit-challenge"
        :loading="submitting"
        :disabled="submitting || !rationale.trim()"
        @click="handleSubmit"
      >
        提交质询
      </PButton>
    </template>
  </PModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { ReferenceTarget } from '@/api/reference/references'
import DebateReferencePicker from '@/components/debate/DebateReferencePicker.vue'
import PReferenceField from '@/components/shared/PReferenceField.vue'
import PButton from '@/components/ui/PButton.vue'
import PModal from '@/components/ui/PModal.vue'
import type {
  DebateChallengeReasonCode,
  DebateChallengeTargetType,
} from '@/types'
import {
  hasInvalidDebateReferenceSyntax,
  removeReferenceToken,
  segmentTextWithReferences,
  type ReferenceDisplayInfo,
} from '@/utils/resourceReferences'

const props = withDefaults(defineProps<{
  show: boolean
  debateId: string
  targetType: DebateChallengeTargetType
  targetId: string
  targetLabel?: string
  referenceLookup?: ReadonlyMap<string, ReferenceDisplayInfo>
  submitting?: boolean
  error?: string
}>(), {
  targetLabel: '',
  referenceLookup: undefined,
  submitting: false,
  error: '',
})

const emit = defineEmits<{
  close: []
  submit: [payload: {
    target_type: DebateChallengeTargetType
    target_id: string
    reason_code: DebateChallengeReasonCode
    rationale: string
  }]
}>()

const reasonOptions: ReadonlyArray<{ value: DebateChallengeReasonCode; label: string }> = [
  { value: 'mismatch', label: '证据与结论不匹配' },
  { value: 'outdated', label: '依据已过时或修订' },
  { value: 'low_reliability', label: '来源可靠性存疑' },
  { value: 'irrelevant', label: '与当前论点无关' },
]

const reasonCode = ref<DebateChallengeReasonCode>('mismatch')
const rationale = ref('')
const showPicker = ref(false)
const localError = ref('')
const pickedLookup = ref<Map<string, ReferenceDisplayInfo>>(new Map())

const mergedLookup = computed(() => {
  const map = new Map<string, ReferenceDisplayInfo>(props.referenceLookup)
  for (const [key, info] of pickedLookup.value.entries()) {
    map.set(key, info)
  }
  return map
})

const attachedReferences = computed(() => (
  segmentTextWithReferences(rationale.value, mergedLookup.value)
    .filter((segment): segment is Extract<typeof segment, { type: 'reference' }> => segment.type === 'reference')
))

const targetTypeText = computed(() => {
  if (props.targetType === 'relation') return '跨辩题关系'
  if (props.targetType === 'reference') return '引用来源'
  return '结构化证据'
})

watch(
  () => [props.show, props.targetType, props.targetId] as const,
  ([visible]) => {
    if (!visible) return
    reasonCode.value = 'mismatch'
    rationale.value = ''
    showPicker.value = false
    localError.value = ''
    pickedLookup.value = new Map()
  },
)

function appendReferenceToken(token: string, target?: ReferenceTarget) {
  if (target) {
    const next = new Map(pickedLookup.value)
    next.set(`${target.type}:${target.id}`, { label: target.label, available: target.available })
    pickedLookup.value = next
  }
  const current = rationale.value.trimEnd()
  rationale.value = current ? `${current} ${token}` : token
  localError.value = ''
}

function detachReference(rawToken: string) {
  rationale.value = removeReferenceToken(rationale.value, rawToken)
}

function handleSubmit() {
  const trimmed = rationale.value.trim()
  if (!trimmed) {
    localError.value = '请填写质询理由'
    return
  }
  if (hasInvalidDebateReferenceSyntax(trimmed)) {
    localError.value = '包含无效的站内资源引用格式'
    return
  }
  localError.value = ''
  emit('submit', {
    target_type: props.targetType,
    target_id: props.targetId,
    reason_code: reasonCode.value,
    rationale: trimmed,
  })
}
</script>

<style scoped>
.challenge-modal {
  display: grid;
  gap: 16px;
}

.challenge-modal__target {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface-muted);
}

.challenge-modal__target-type {
  color: var(--a-color-muted);
  font-size: 12px;
}

.challenge-modal__target-label {
  min-width: 0;
  overflow-wrap: anywhere;
  color: var(--a-color-text);
  font-size: 13px;
  font-weight: 500;
}

.challenge-modal__field {
  display: grid;
  gap: 8px;
}

.challenge-modal__label {
  color: var(--a-color-text-secondary);
  font-size: 13px;
  font-weight: 500;
}

.challenge-modal__reasons {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.challenge-modal__reason {
  min-height: 40px;
  padding: 8px 10px;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: 13px;
  text-align: left;
}

.challenge-modal__reason.is-selected {
  border-color: var(--a-color-primary);
  background: color-mix(in srgb, var(--a-color-primary) 7%, var(--a-color-bg));
  color: var(--a-color-primary);
  font-weight: var(--a-font-weight-strong, 500);
}

.challenge-modal__rationale-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.challenge-modal__picker-toggle {
  min-height: 32px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: var(--a-radius-control);
  background: transparent;
  color: var(--a-color-primary);
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  font-weight: 500;
}

.challenge-modal__picker-toggle:hover {
  background: var(--a-color-surface-muted);
}

.challenge-modal__attached {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.challenge-modal__attached-label {
  color: var(--a-color-muted);
  font-size: 12px;
}

.challenge-modal__attached-chip {
  display: inline-flex;
  max-width: 100%;
  align-items: center;
  gap: 5px;
  padding: 2px 6px;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface-muted);
  font-size: 12px;
}

.challenge-modal__attached-kind {
  color: var(--a-color-muted);
  font-size: 11px;
  white-space: nowrap;
}

.challenge-modal__attached-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--a-color-text);
  font-weight: 500;
}

.challenge-modal__attached-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border: 0;
  border-radius: var(--a-radius-control);
  background: transparent;
  color: var(--a-color-muted);
  cursor: pointer;
  font: inherit;
  line-height: 1;
}

.challenge-modal__attached-remove:hover {
  color: var(--a-color-danger);
}

.challenge-modal__error {
  margin: 0;
  color: var(--a-color-danger);
  font-size: 13px;
}

@media (max-width: 480px) {
  .challenge-modal__reasons {
    grid-template-columns: 1fr;
  }
}
</style>
