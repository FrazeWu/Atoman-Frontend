<template>
  <PModal :title="title" :above-player="abovePlayer" size="md" @close="emit('keep')">
    <div class="draft-recovery-body">
      <span class="a-label">{{ label }}</span>
      <p class="draft-recovery-text">{{ message }}</p>
      <div class="draft-recovery-preview a-card-sm">
        <strong>{{ draftTitle || '未命名草稿' }}</strong>
        <p class="a-muted">{{ preview }}</p>
      </div>
    </div>
    <template #footer>
      <div class="draft-recovery-actions">
        <PButton type="button" variant="secondary" @click="emit('keep')">{{ keepLabel }}</PButton>
        <PButton v-if="!collabConflict" type="button" variant="ghost" @click="emit('discard')">丢弃草稿</PButton>
        <PButton type="button" variant="primary" @click="emit('restore')">恢复草稿</PButton>
      </div>
    </template>
  </PModal>
</template>

<script setup lang="ts">
import PButton from '@/components/ui/PButton.vue'
import PModal from '@/components/ui/PModal.vue'

defineProps<{ title: string; label: string; message: string; draftTitle: string; preview: string; keepLabel: string; collabConflict: boolean; abovePlayer?: boolean }>()
const emit = defineEmits<{ keep: []; discard: []; restore: [] }>()
</script>

<style scoped>
.draft-recovery-body {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.draft-recovery-text {
  margin: 0;
  color: var(--a-color-muted);
  font-size: 0.875rem;
  line-height: 1.5;
}

.draft-recovery-preview {
  display: grid;
  gap: 0.35rem;
  padding: 0.75rem 0.9rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface-muted);
}

.draft-recovery-preview p {
  margin: 0;
  font-size: 0.82rem;
  line-height: 1.5;
}

.draft-recovery-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  flex-wrap: wrap;
}
</style>
