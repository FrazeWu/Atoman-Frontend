function trimLeadingWww(hostname: string): string {
  return hostname.replace(/^www\./i, '')
}

function parseSourceUrl(value: string): URL | null {
  try {
    return new URL(value)
  } catch {
    if (!/^[^/?#]+\.[^/?#]+(?:[/?#]|$)/.test(value)) return null

    try {
      return new URL(`https://${value}`)
    } catch {
      return null
    }
  }
}

export function normalizeSourceUrlForCard(url?: string, fallbackTitle?: string): string {
  const value = url?.trim()
  if (!value) return fallbackTitle?.trim() ?? ''

  const parsed = parseSourceUrl(value)
  if (!parsed) return value

  const pathname = parsed.pathname === '/' ? '' : parsed.pathname
  return `${trimLeadingWww(parsed.hostname)}${pathname}${parsed.search}`
}

const FEED_PROXY_FAVICON_DENYLIST = new Set([
  'feeds.feedburner.com',
  'feeds2.feedburner.com',
  'feedburner.com',
  'rsshub.app',
])

const FAILED_MEDIA_URL_LIMIT = 500
const failedMediaUrls = new Set<string>()

export function isMediaUrlFailed(url?: string): boolean {
  const key = url?.trim()
  if (!key) return false
  return failedMediaUrls.has(key)
}

export function markMediaUrlFailed(url?: string): void {
  const key = url?.trim()
  if (!key) return
  if (failedMediaUrls.size >= FAILED_MEDIA_URL_LIMIT) {
    const oldest = failedMediaUrls.values().next().value
    if (oldest) failedMediaUrls.delete(oldest)
  }
  failedMediaUrls.add(key)
}

export function resetFailedMediaUrls(): void {
  failedMediaUrls.clear()
}

export function buildSourceFaviconURL(sourceURL?: string): string {
  const parsed = parseSourceUrl(sourceURL?.trim() || '')
  if (!parsed || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')) return ''
  if (FEED_PROXY_FAVICON_DENYLIST.has(parsed.hostname.toLowerCase())) return ''
  // Favicons are passive images: always request them over https so an
  // http:// source URL cannot trigger mixed-content warnings on the page.
  parsed.protocol = 'https:'
  return `${parsed.origin}/favicon.ico`
}

export function buildSourceAvatarLabel(title?: string): string {
  const value = title?.trim()
  if (!value) return '?'
  return value[0].toUpperCase()
}

export function buildSourceColor(seed?: string): string {
  const value = seed?.trim() || 'feed-source'
  let hash = 0

  for (const char of value) {
    hash = (hash * 31 + char.charCodeAt(0)) % 360
  }

  return `hsl(${hash} 62% 52%)`
}
