export type BlogSeoPost = {
  id: string
  title: string
  description: string
  image_url: string
  author_name: string
  published_at: string | null
  updated_at: string
  path: string
}

export type SitemapItem = {
  path: string
  last_modified?: string
}

export type SeoFallbackOptions = {
  kind: string
  title: string
  description: string
  canonical: string
  imageUrl?: string
  mediaUrl?: string
}

const canonicalSitemapPathPatterns = [
  /^\/posts\/post\/[^/?#]+$/,
  /^\/books\/work\/[^/?#]+$/,
  /^\/movies\/(?:work|person|list)\/[0-9a-f-]+$/i,
  /^\/books\/edition\/[^/?#]+$/,
  /^\/books\/lists\/(?!new$)[^/?#]+$/,
  /^\/music\/(?:artist|album|song)\/[^/?#]+$/,
  /^\/forum\/topic\/[^/?#]+$/,
  /^\/debate\/(?!rules$)[^/?#]+$/,
  /^\/podcasts\/(?:show|episode)\/[^/?#]+$/,
  /^\/videos\/(?:watch|collections)\/[^/?#]+$/,
]

const trimTrailingSlash = (value: string) => value.replace(/\/+$/, '')

export function resolveApiBase(configuredUrl: string | undefined, origin: string) {
  const fallback = origin.includes('atoman.org')
    ? 'https://api.atoman.org/api'
    : `${origin}/api/v1`
  const base = trimTrailingSlash(configuredUrl?.trim() || fallback)
  return base.endsWith('/api') ? `${base}/v1` : base
}

export function isCanonicalSitemapPath(path: string) {
  return canonicalSitemapPathPatterns.some((pattern) => pattern.test(path))
}

const escapeHtml = (value: string) => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;')

const escapeXml = escapeHtml

// Real public navigation targets, independent of the entity ID or API data.
const publicDetailNavigation: ReadonlyArray<[RegExp, ReadonlyArray<{ href: string; label: string }>]> = [
  [/^\/posts\/post\//, [
    { href: "/posts", label: "博客首页" }, { href: "/posts/articles", label: "浏览全部公开博文" },
  ]],
  [/^\/music\/(?:artist|album|song)\//, [
    { href: "/music", label: "音乐档案" }, { href: "/music/songs", label: "歌曲目录" },
    { href: "/music/albums", label: "专辑目录" },
  ]],
  [/^\/books\/(?:work|edition|lists)\//, [
    { href: "/books", label: "图书馆" }, { href: "/books/lists", label: "公开书单" },
  ]],
  [/^\/movies\/(?:work|person|list)\//, [{href:"/movies",label:"影视目录"},{href:"/movies/film",label:"电影"},{href:"/movies/tv",label:"剧集"}]],
  [/^\/forum\/topic\//, [{ href: "/forum", label: "论坛首页" }]],
  [/^\/debate\//, [
    { href: "/debate", label: "辩题目录" }, { href: "/forum", label: "公开讨论" },
  ]],
  [/^\/podcasts\/(?:show|episode)\//, [{ href: "/podcasts", label: "播客首页" }]],
  [/^\/videos\/(?:watch|collections)\//, [{ href: "/videos", label: "视频首页" }]],
]

function detailNavigationHtml(canonical: string) {
  let path: string
  try { path = new URL(canonical).pathname.replace(/\/+$/, '') } catch { return '' }
  const links = publicDetailNavigation.find(([pattern]) => pattern.test(path))?.[1] || []
  const items = links.filter(link => link.href !== path)
    .map(link => '<li><a href="' + escapeHtml(link.href) + '">' + escapeHtml(link.label) + '</a></li>')
    .join('')
  return items ? '<nav aria-label="浏览更多公开内容"><h2>浏览更多公开内容</h2><ul>' + items + '</ul></nav>' : ''
}

export function injectSeoFallbackHtml(html: string, options: SeoFallbackOptions) {
  const media = options.mediaUrl
    ? `<video controls preload="metadata"${options.imageUrl ? ` poster="${escapeHtml(options.imageUrl)}"` : ""}><source src="${escapeHtml(options.mediaUrl)}"></video>`
    : ""
  const image = options.imageUrl
    ? `<img src="${escapeHtml(options.imageUrl)}" alt="${escapeHtml(options.title)}" loading="eager">`
    : ""
  const fallback = [
    `<main data-seo-fallback="${escapeHtml(options.kind)}">`,
    `<h1>${escapeHtml(options.title)}</h1>`,
    `<p>${escapeHtml(options.description)}</p>`,
    image,
    media,
    detailNavigationHtml(options.canonical),
    "</main>",
  ].join("")
  const cleanHtml = html.replace(
    /<!--\s*seo-prerender-start\s*-->[\s\S]*?<!--\s*seo-prerender-end\s*-->/gi,
    "",
  )
  const appMarker = /<div id=["']app["']>/i
  if (appMarker.test(cleanHtml)) return cleanHtml.replace(appMarker, (marker) => `${marker}${fallback}`)
  return cleanHtml.replace(/<\/body>/i, `${fallback}</body>`)
}

const articleUrl = (origin: string, id: string) => `${origin}/posts/post/${encodeURIComponent(id)}`

function metaTag(attribute: 'name' | 'property', key: string, value: string) {
  return `<meta data-page-meta="article" ${attribute}="${escapeHtml(key)}" content="${escapeHtml(value)}">`
}

export function buildArticleHtml(html: string, post: BlogSeoPost, origin: string) {
  const canonical = articleUrl(origin, post.id)
  const title = `${post.title} | Atoman`
  const image = post.image_url || `${origin}/atoman-share.png`
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.description,
    image,
    author: { '@type': 'Person', name: post.author_name },
    datePublished: post.published_at,
    dateModified: post.updated_at,
    mainEntityOfPage: canonical,
    url: canonical,
  }).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')

  const tags = [
    `<title data-page-meta="article">${escapeHtml(title)}</title>`,
    metaTag('name', 'description', post.description),
    `<link data-page-meta="article" rel="canonical" href="${escapeHtml(canonical)}">`,
    metaTag('property', 'og:type', 'article'),
    metaTag('property', 'og:title', post.title),
    metaTag('property', 'og:description', post.description),
    metaTag('property', 'og:url', canonical),
    metaTag('property', 'og:image', image),
    metaTag('name', 'twitter:card', 'summary_large_image'),
    metaTag('name', 'twitter:title', post.title),
    metaTag('name', 'twitter:description', post.description),
    metaTag('name', 'twitter:image', image),
    ...(post.published_at ? [metaTag('property', 'article:published_time', post.published_at)] : []),
    metaTag('property', 'article:modified_time', post.updated_at),
    `<script data-page-meta="article" type="application/ld+json">${jsonLd}</script>`,
  ].join('\n    ')

  const cleanHtml = html
    .replace(/<title[^>]*>[\s\S]*?<\/title>/i, '')
    .replace(/\s*<(?:meta|link)[^>]*data-default-meta[^>]*>/gi, '')
  const fallbackHtml = injectSeoFallbackHtml(cleanHtml, {
    kind: 'article',
    title: post.title,
    description: post.description,
    canonical,
    imageUrl: image,
  })
  return fallbackHtml.replace(/<\/head>/i, `    ${tags}\n  </head>`)
}

export function buildSitemapXml(items: SitemapItem[], origin: string) {
  const entries = items.map(item => {
    const path = item.path.startsWith('/') ? item.path : `/${item.path}`
    const lastModified = item.last_modified
      ? `\n    <lastmod>${escapeXml(item.last_modified)}</lastmod>`
      : ''
    return `  <url>\n    <loc>${escapeXml(`${origin}${path}`)}</loc>${lastModified}\n  </url>`
  }).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`
}

export function buildRobotsText(origin: string) {
  return `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\nSitemap: ${origin}/sitemap-songs.xml\n`
}
