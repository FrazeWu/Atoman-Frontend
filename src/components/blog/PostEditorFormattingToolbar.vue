<template>
  <div class="post-format-toolbar" role="toolbar" aria-label="文章格式">
    <button
      v-for="tool in tools"
      :key="tool.command"
      type="button"
      class="post-format-toolbar__button"
      :class="{ 'is-active': activeCommands.includes(tool.command) }"
      :disabled="readonly"
      :aria-label="tool.label"
      :title="tool.label"
      @click="$emit('command', tool.command)"
    >
      <component v-if="tool.icon" :is="tool.icon" :size="15" aria-hidden="true" />
      <span v-else>{{ tool.text }}</span>
    </button>

    <template v-if="!hideLineNumbers">
      <span class="post-format-toolbar__separator" aria-hidden="true" />
      <button
        type="button"
        class="post-format-toolbar__button"
        :class="{ 'is-active': lineNumbers }"
        :aria-pressed="lineNumbers"
        aria-label="显示行号"
        title="显示行号"
        @click="$emit('update:line-numbers', !lineNumbers)"
      >
        <Hash :size="15" aria-hidden="true" />
      </button>
    </template>
    <button
      type="button"
      class="post-format-toolbar__button"
      :class="{ 'is-active': outlineOpen }"
      :aria-pressed="outlineOpen"
      aria-label="文章大纲"
      title="文章大纲"
      @click="$emit('toggle-outline')"
    >
      <ListTree :size="15" aria-hidden="true" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { AtSign, Bold, BookMarked, BookOpen, Code2, Headphones, Hash, Image, Italic, Link, List, ListOrdered, ListTree, Minus, Quote, Redo2, Sigma, Strikethrough, Superscript, Table, Undo2, Video, type LucideIcon } from 'lucide-vue-next'

import type { PostEditorCommand } from './postEditorCommands'

withDefaults(defineProps<{
  activeCommands?: PostEditorCommand[]
  lineNumbers: boolean
  hideLineNumbers?: boolean
  outlineOpen?: boolean
  outlineCount?: number
  readonly?: boolean
}>(), {
  activeCommands: () => [],
  hideLineNumbers: false,
  outlineOpen: false,
  outlineCount: 0,
  readonly: false,
})

defineEmits<{
  (e: 'command', command: PostEditorCommand): void
  (e: 'update:line-numbers', value: boolean): void
  (e: 'toggle-outline'): void
}>()

type Tool = {
  command: PostEditorCommand
  label: string
  text?: string
  icon?: LucideIcon
}

const tools: Tool[] = [
  { command: 'undo', label: '撤销', icon: Undo2 },
  { command: 'redo', label: '重做', icon: Redo2 },
  { command: 'heading2', label: '二级标题', text: 'H2' },
  { command: 'heading3', label: '三级标题', text: 'H3' },
  { command: 'heading4', label: '四级标题', text: 'H4' },
  { command: 'bold', label: '粗体', icon: Bold },
  { command: 'italic', label: '斜体', icon: Italic },
  { command: 'strike', label: '删除线', icon: Strikethrough },
  { command: 'blockquote', label: '引用', icon: Quote },
  { command: 'bulletList', label: '无序列表', icon: List },
  { command: 'orderedList', label: '有序列表', icon: ListOrdered },
  { command: 'link', label: '链接', icon: Link },
  { command: 'image', label: '图片', icon: Image },
  { command: 'table', label: '表格', icon: Table },
  { command: 'codeBlock', label: '代码块', icon: Code2 },
  { command: 'horizontalRule', label: '分割线', icon: Minus },
  { command: 'math', label: '数学公式', icon: Sigma },
  { command: 'postEmbed', label: '文章嵌入', icon: BookOpen },
  { command: 'musicEmbed', label: '音乐嵌入', icon: Headphones },
  { command: 'videoEmbed', label: '视频嵌入', icon: Video },
  { command: 'footnote', label: '插入脚注', icon: Superscript },
  { command: 'bibliography', label: '导入参考文献', icon: BookMarked },
  { command: 'reference', label: '添加引用', icon: AtSign },
]
</script>

<style scoped>
.post-format-toolbar {
  display: flex;
  min-height: 2.35rem;
  height: 2.35rem;
  align-items: center;
  align-content: center;
  flex-wrap: nowrap;
  overflow-x: auto;
  gap: 0.2rem;
  padding: 0 0.75rem;
  border-bottom: 1px solid var(--a-color-border-soft);
  background: var(--a-color-bg);
  scrollbar-width: none;
}

.post-format-toolbar::-webkit-scrollbar {
  display: none;
}

.post-format-toolbar__button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.85rem;
  height: 1.85rem;
  flex: 0 0 1.85rem;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--a-radius-control, 4px);
  background: transparent;
  color: var(--a-color-muted);
  cursor: pointer;
  font: inherit;
  font-size: 0.72rem;
  font-weight: 600;
  transition: background-color 0.12s ease, color 0.12s ease;
}

.post-format-toolbar__button:hover:not(:disabled) {
  background: var(--a-color-surface-muted);
  color: var(--a-color-text);
}

.post-format-toolbar__button.is-active {
  background: var(--a-color-surface-muted);
  color: var(--a-color-primary, #007aff);
}

.post-format-toolbar__button:focus-visible {
  outline: 2px solid var(--a-color-primary);
  outline-offset: 1px;
}

.post-format-toolbar__button:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.post-format-toolbar__separator {
  width: 1px;
  height: 1.1rem;
  flex: 0 0 1px;
  margin-inline: 0.15rem;
  background: var(--a-color-border-soft);
}

@media (max-width: 960px) {
  .post-format-toolbar {
    min-height: 2.5rem;
    height: 2.5rem;
    padding-inline: 0.5rem;
  }

  .post-format-toolbar__button {
    width: 2rem;
    height: 2rem;
    flex-basis: 2rem;
  }
}
</style>
