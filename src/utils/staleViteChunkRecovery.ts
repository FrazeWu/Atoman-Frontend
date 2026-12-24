import { reportError } from '@/utils/logger'

export const CHUNK_RECOVERY_TIME_KEY = 'atoman_chunk_load_recovery_time'
export const CHUNK_RECOVERY_ATTEMPT_KEY = 'atoman_chunk_load_recovery_attempts'
const maxRecoveryAttempts = 1

const staleChunkErrorPattern = new RegExp([
  'failed to fetch dynamically imported module',
  'error loading dynamically imported module',
  'importing a module script failed',
  'unable to preload css',
  'disallowed mime type',
  'mime type',
  'failed to load module script',
  'loading failed for the module',
  'loading module from',
  'networkerror when attempting to fetch resource',
  'fetch dynamically imported module',
  'loading chunk',
  'dynamically imported module',
  'expected a javascript-or-wasm module script',
].join('|'), 'i')

let installed = false

export function triggerChunkRecoveryReload(targetUrl?: string): boolean {
  const now = Date.now()
  const attempts = Number.parseInt(sessionStorage.getItem(CHUNK_RECOVERY_ATTEMPT_KEY) ?? '0', 10)
  if (Number.isFinite(attempts) && attempts >= maxRecoveryAttempts) return false

  sessionStorage.setItem(CHUNK_RECOVERY_TIME_KEY, String(now))
  sessionStorage.setItem(CHUNK_RECOVERY_ATTEMPT_KEY, String((Number.isFinite(attempts) ? attempts : 0) + 1))
  try {
    const urlObj = new URL(targetUrl || window.location.href, window.location.origin)
    urlObj.searchParams.set('_cc_refresh', String(now))
    window.location.replace(urlObj.toString())
  } catch {
    window.location.reload()
  }
  return true
}

function reloadOnce() {
  return triggerChunkRecoveryReload()
}

export function recoverStaleViteChunk(error: unknown) {
  if (!error) return false
  const message = error instanceof Error ? error.message : String(error ?? '')
  const stack = error instanceof Error ? (error.stack || '') : ''
  if (!staleChunkErrorPattern.test(message) && !staleChunkErrorPattern.test(stack)) return false
  return reloadOnce()
}

export function installStaleViteChunkRecovery() {
  if (installed) return
  installed = true

  window.addEventListener('vite:preloadError', (event) => {
    const payload = event instanceof CustomEvent ? event.payload : event
    if (reloadOnce()) {
      event.preventDefault()
      return
    }
    reportError(payload, '静态资源加载错误: vite preload')
  })
}
