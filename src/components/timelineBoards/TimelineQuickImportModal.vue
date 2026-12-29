<template>
  <div v-if="open" class="tbq-backdrop" @click.self="emit('close')">
    <div class="tbq-modal" role="dialog" aria-label="文本快录">
      <header class="tbq-head">
        <h3>文本快录</h3>
        <button type="button" class="tbq-close" aria-label="关闭" @click="emit('close')">×</button>
      </header>
      <div class="tbq-body">
        <p class="tbq-hint">用 <code># 轨道名</code> 分组，<code>2024-03-15: 标题 #标签</code> 记节点，<code>2024-03 - 2024-06: 阶段</code> 记区间，缩进行作为正文。</p>
        <textarea
          v-model="text"
          rows="12"
          class="tbq-textarea"
          :placeholder="example"
        />
      </div>
      <footer class="tbq-foot">
        <button type="button" class="tbq-btn" @click="text = example">填入示例</button>
        <button type="button" class="tbq-btn" @click="emit('close')">取消</button>
        <button type="button" class="tbq-btn tbq-btn--primary" :disabled="saving || !text.trim()" @click="submit">
          {{ saving ? '导入中…' : '导入节点' }}
        </button>
      </footer>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

defineProps<{
  open: boolean
  saving?: boolean
}>()

const emit = defineEmits<{
  close: []
  submit: [text: string]
}>()

const text = ref('')
const example = `# 核心事件
2018-12-01: 关键节点启动 #转折
  补充背景说明
2019-05 - 2021-09: 持续推进阶段 #核心
# 各方回应
- 发布声明并回应关切 #待核`

function submit() {
  if (!text.value.trim()) return
  emit('submit', text.value)
}
</script>

<style scoped>
.tbq-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--a-z-modal);
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(15, 23, 42, 0.42);
  padding: 1rem;
}

.tbq-modal {
  width: min(640px, 100%);
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  overflow: hidden;
}

.tbq-head,
.tbq-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.85rem 1.15rem;
  border-bottom: 1px solid var(--a-color-border-soft);
}

.tbq-foot {
  border-bottom: 0;
  border-top: 1px solid var(--a-color-border-soft);
  justify-content: flex-end;
}

.tbq-head h3 {
  margin: 0;
  font-size: 1rem;
}

.tbq-body {
  padding: 1rem 1.15rem;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.tbq-hint {
  margin: 0;
  font-size: 0.8rem;
  color: var(--a-color-muted);
}

.tbq-textarea {
  width: 100%;
  padding: 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  font-family: var(--a-font-mono, monospace);
  font-size: 0.84rem;
  line-height: 1.55;
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
}

.tbq-btn {
  padding: 0.38rem 0.8rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control, 4px);
  background: var(--a-color-bg, #fff);
  color: var(--a-color-fg);
  font-size: 0.82rem;
  cursor: pointer;
}

.tbq-btn--primary {
  background: var(--a-color-fg);
  color: var(--a-color-bg, #fff);
  border-color: var(--a-color-fg);
}

.tbq-close {
  border: 0;
  background: transparent;
  font-size: 1.25rem;
  cursor: pointer;
}
</style>
