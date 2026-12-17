<template>
  <slot v-if="!hasError" />
  <section v-else class="a-error-boundary" role="alert">
    <h2>页面显示出现异常</h2>
    <p>可以重试加载当前视图，或返回首页继续浏览。</p>
    <div class="a-error-boundary__actions">
      <button type="button" class="a-error-boundary__btn a-error-boundary__btn--primary" @click="reset">重试</button>
      <a href="/" class="a-error-boundary__btn">返回首页</a>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onErrorCaptured, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { reportError } from '@/utils/logger'

const route = useRoute()
const hasError = ref(false)

onErrorCaptured((err) => {
  hasError.value = true
  reportError(err, 'Vue 组件渲染异常')
  return false
})

watch(() => route.fullPath, () => {
  hasError.value = false
})

function reset() {
  hasError.value = false
}
</script>

<style scoped>
.a-error-boundary {
  max-width: 520px;
  margin: 4rem auto;
  padding: 2rem 1.5rem;
  text-align: center;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  background: var(--a-color-bg);
}

.a-error-boundary h2 {
  margin: 0 0 0.5rem;
  font-size: 1.15rem;
  color: var(--a-color-fg);
}

.a-error-boundary p {
  margin: 0 0 1.25rem;
  font-size: 0.9rem;
  color: var(--a-color-muted);
}

.a-error-boundary__actions {
  display: flex;
  justify-content: center;
  gap: 0.75rem;
}

.a-error-boundary__btn {
  display: inline-flex;
  align-items: center;
  padding: 0.45rem 1rem;
  border-radius: var(--a-radius-control);
  border: 1px solid var(--a-color-border);
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  font-size: 0.875rem;
  text-decoration: none;
  cursor: pointer;
}

.a-error-boundary__btn--primary {
  background: var(--a-color-primary);
  border-color: var(--a-color-primary);
  color: var(--a-color-primary-contrast);
}
</style>
