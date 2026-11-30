// Reference images are optional, session-only, and independent of catalog data.
// No TMDB API or third-party service request occurs until an administrator opts in.
import { computed, ref, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'

type Entry = { file: string; tmdb: number }
const entries = ref<Record<string, Entry>>({})
const enabledFor = ref('')
const pending = ref(false)
const error = ref('')
export function useReferenceCovers() {
  const auth = useAuthStore()
  const allowed = computed(() => auth.isAuthenticated && ['owner', 'admin'].includes(auth.user?.role || ''))
  const identity = computed(() => allowed.value ? auth.user?.uuid || '' : '')
  const active = computed(() => !!identity.value && enabledFor.value === identity.value)
  watch(identity, (now, previous) => { if (now !== previous) enabledFor.value = '' })
  async function setEnabled(value: boolean) {
    if (!value || !identity.value) { enabledFor.value = ''; return }
    const requestedFor = identity.value
    if (pending.value) return
    error.value = ''
    pending.value = true
    try {
      if (!Object.keys(entries.value).length) {
        entries.value = (await import('./referenceCoverIndex.json')).default
      }
      enabledFor.value = identity.value === requestedFor ? requestedFor : ''
    } catch { error.value = '参考海报索引加载失败，请重试。'; enabledFor.value = '' }
    finally { pending.value = false }
  }
  function entry(id: string | undefined) {
    if (!active.value || !id) return undefined
    return entries.value[id]
  }
  function url(id: string | undefined, local: string | undefined) {
    const row = local ? undefined : entry(id)
    return row && /^[A-Za-z0-9_-]+\.(?:jpg|jpeg|png)$/.test(row.file)
      ? 'https://image.tmdb.org/t/p/w342/' + row.file : ''
  }
  return { allowed, active, pending, error, setEnabled, url, count: computed(() => Object.keys(entries.value).length) }
}
