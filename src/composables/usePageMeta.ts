import { onUnmounted } from 'vue'

export type PageMeta = {
  title: string
  description?: string
  canonical: string
  image?: string
  author?: string
  publishedAt?: string
  updatedAt?: string
  ogType?: string
  schemaType?: string
}

const DEFAULT_SITE_TITLE = 'Atoman | 订阅与内容｜求真与开放'
const DEFAULT_DESCRIPTION = 'Atoman 汇集可订阅的 RSS 内容与独立文章，并整理图书、音乐人、专辑、歌曲、播客和视频。通过公开目录发现感兴趣的作品，也可以参与论坛与辩论，围绕内容和证据继续讨论。'
const DEFAULT_IMAGE = 'https://www.atoman.org/atoman-share.png'

const defaultMeta = [
  ['name', 'description', DEFAULT_DESCRIPTION],
  ['property', 'og:type', 'website'],
  ['property', 'og:title', DEFAULT_SITE_TITLE],
  ['property', 'og:description', DEFAULT_DESCRIPTION],
  ['property', 'og:url', 'https://www.atoman.org/'],
  ['property', 'og:image', DEFAULT_IMAGE],
  ['name', 'twitter:card', 'summary_large_image'],
  ['name', 'twitter:title', DEFAULT_SITE_TITLE],
  ['name', 'twitter:description', DEFAULT_DESCRIPTION],
  ['name', 'twitter:image', DEFAULT_IMAGE],
] as const

let activeMetaSequence = 0
let routeFallbackTitle: string | null = null

export function buildCanonicalUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`
  const origin = typeof window !== 'undefined' && window.location?.origin
    ? window.location.origin
    : 'https://www.atoman.org'
  return `${origin}${normalized}`
}

export function buildMetaDescription(raw?: string | null, fallback = ''): string {
  const cleaned = String(raw || '')
    .replace(/[#*`>~_\[\]()!]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (cleaned) return cleaned.slice(0, 160)
  return fallback.trim().slice(0, 160) || DEFAULT_DESCRIPTION
}

function createMeta(attribute: 'name' | 'property', key: string) {
  const meta = document.createElement('meta')
  meta.setAttribute(attribute, key)
  document.head.append(meta)
  return meta
}

function restoreSiteDefaults(title = routeFallbackTitle ?? DEFAULT_SITE_TITLE) {
  document.head.querySelectorAll('[data-page-meta="article"]').forEach(element => {
    if (element.tagName === 'TITLE') {
      element.removeAttribute('data-page-meta')
    } else {
      element.remove()
    }
  })
  document.head.querySelectorAll('link[rel="canonical"], meta[property^="article:"]').forEach(element => element.remove())
  document.title = title

  for (const [attribute, key, content] of defaultMeta) {
    const selector = `meta[${attribute}="${key}"]`
    const meta = document.head.querySelector<HTMLMetaElement>(selector) || createMeta(attribute, key)
    meta.removeAttribute('data-page-meta')
    meta.dataset.defaultMeta = ''
    meta.content = content
  }
}

export function resetRoutePageMeta(fallbackTitle: string) {
  activeMetaSequence += 1
  routeFallbackTitle = fallbackTitle
  if (typeof document !== 'undefined') {
    restoreSiteDefaults(fallbackTitle)
  }
}

export function clearRouteFallbackTitle() {
  routeFallbackTitle = null
}

function upsertMeta(attribute: 'name' | 'property', key: string, content: string) {
  const selector = `meta[${attribute}="${key}"]`
  const meta = document.head.querySelector<HTMLMetaElement>(selector) || createMeta(attribute, key)
  meta.removeAttribute('data-default-meta')
  meta.dataset.pageMeta = 'article'
  meta.content = content
}

export function usePageMeta() {
  let ownedMetaSequence = 0

  const setPageMeta = (meta: PageMeta) => {
    if (typeof document === 'undefined') return
    ownedMetaSequence = ++activeMetaSequence
    const description = meta.description?.trim() || DEFAULT_DESCRIPTION
    const ogType = meta.ogType?.trim() || 'article'
    const schemaType = meta.schemaType?.trim() || 'BlogPosting'

    document.head.querySelectorAll('meta[property^="article:"]').forEach(element => element.remove())
    document.title = `${meta.title} | Atoman`
    document.querySelector('title')?.setAttribute('data-page-meta', 'article')
    upsertMeta('name', 'description', description)
    upsertMeta('property', 'og:type', ogType)
    upsertMeta('property', 'og:title', meta.title)
    upsertMeta('property', 'og:description', description)
    upsertMeta('property', 'og:url', meta.canonical)
    upsertMeta('name', 'twitter:card', meta.image ? 'summary_large_image' : 'summary')
    upsertMeta('name', 'twitter:title', meta.title)
    upsertMeta('name', 'twitter:description', description)
    if (meta.image) {
      upsertMeta('property', 'og:image', meta.image)
      upsertMeta('name', 'twitter:image', meta.image)
    } else {
      upsertMeta('property', 'og:image', DEFAULT_IMAGE)
      upsertMeta('name', 'twitter:image', DEFAULT_IMAGE)
    }
    if (meta.publishedAt) upsertMeta('property', 'article:published_time', meta.publishedAt)
    if (meta.updatedAt) upsertMeta('property', 'article:modified_time', meta.updatedAt)

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (!canonical) {
      canonical = document.createElement('link')
      canonical.rel = 'canonical'
      document.head.append(canonical)
    }
    canonical.dataset.pageMeta = 'article'
    canonical.href = meta.canonical

    let script = document.head.querySelector<HTMLScriptElement>('script[data-page-meta="article"][type="application/ld+json"]')
    if (!script) {
      script = document.createElement('script')
      script.type = 'application/ld+json'
      script.dataset.pageMeta = 'article'
      document.head.append(script)
    }
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': schemaType,
      name: meta.title,
      headline: meta.title,
      description,
      image: meta.image,
      author: meta.author ? { '@type': 'Person', name: meta.author } : undefined,
      datePublished: meta.publishedAt,
      dateModified: meta.updatedAt,
      mainEntityOfPage: meta.canonical,
      url: meta.canonical,
    }).replace(/</g, '\\u003c')
  }

  const restorePageMeta = () => {
    if (typeof document === 'undefined') return
    if (ownedMetaSequence === 0 || ownedMetaSequence !== activeMetaSequence) return
    ownedMetaSequence = 0
    restoreSiteDefaults()
  }

  onUnmounted(restorePageMeta)
  return { setPageMeta, restorePageMeta }
}
