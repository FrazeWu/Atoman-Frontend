import { createSeoApiFetcher, type SeoOriginBinding } from "../../_lib/seoOriginFetcher";
import { shouldServeClientFallbackOnRetryableSeo } from "../../_lib/seoClientFallback";
import { buildArticleHtml, resolveApiBase, type BlogSeoPost } from '../../_lib/blogSeo'

type ArticleContext = {
  request: Request
  env: { VITE_API_URL?: string; SEO_ORIGIN?: SeoOriginBinding }
  params: { id?: string | string[] }
  next: () => Promise<Response>
}

function isBlogSeoPost(value: unknown): value is BlogSeoPost {
  if (!value || typeof value !== 'object') return false
  const post = value as Partial<BlogSeoPost>
  return typeof post.id === 'string' && post.id.length > 0
    && typeof post.title === 'string'
    && typeof post.description === 'string'
    && typeof post.image_url === 'string'
    && typeof post.author_name === 'string'
    && (post.published_at === null || typeof post.published_at === 'string')
    && typeof post.updated_at === 'string'
    && typeof post.path === 'string'
}

function unavailableArticleResponse() {
  return new Response(
    '<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="robots" content="noindex, nofollow"><title>文章不可用 | Atoman</title></head><body></body></html>',
    {
      status: 404,
      headers: {
        'content-type': 'text/html; charset=UTF-8',
        'cache-control': 'no-store',
        'x-robots-tag': 'noindex, nofollow',
      },
    },
  )
}

async function retryableArticleResponse(request: Request, shell: Response) {
  let html = (await shell.text()).replace(
    /\s*<link(?=[^>]*data-default-meta)(?=[^>]*rel=["']canonical["'])[^>]*>/gi,
    '',
  )
  const headers = new Headers(shell.headers)
  headers.set('content-type', 'text/html; charset=UTF-8')
  headers.set('cache-control', 'no-store')
  headers.delete('content-length')
  headers.delete('content-encoding')
  headers.delete('etag')
  headers.delete('last-modified')
  if (shouldServeClientFallbackOnRetryableSeo(request)) {
    if (!/<meta[^>]*name=["']robots["']/i.test(html)) {
      html = html.replace('</head>', '<meta name="robots" content="noindex, nofollow"></head>')
    }
    headers.set('x-robots-tag', 'noindex, nofollow')
    return new Response(html, { status: 200, statusText: 'OK', headers })
  }
  headers.set('retry-after', '60')
  return new Response(html, { status: 503, statusText: 'Service Unavailable', headers })
}

export async function onRequest(context: ArticleContext) {
  const shell = await context.next()
  const fallback = shell.clone()
  const id = Array.isArray(context.params.id) ? context.params.id[0] : context.params.id
  if (!id) return shell

  try {
    const requestUrl = new URL(context.request.url)
    const apiBase = resolveApiBase(context.env.VITE_API_URL, requestUrl.origin)
    const seoFetcher = createSeoApiFetcher(context.env.SEO_ORIGIN)
    const response = await seoFetcher(`${apiBase}/blog/seo/posts/${encodeURIComponent(id)}`, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Atoman-Edge-SSR/1.0 (+https://www.atoman.org)',
      },
      signal: typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(7000) : undefined,
    })
    if (!response.ok) {
      if ([403, 404, 410].includes(response.status)) return unavailableArticleResponse()
      return retryableArticleResponse(context.request, fallback)
    }

    const payload = await response.json() as { data?: BlogSeoPost }
    if (!isBlogSeoPost(payload.data)) return unavailableArticleResponse()
    const html = buildArticleHtml(await shell.text(), payload.data, requestUrl.origin)
    const headers = new Headers(shell.headers)
    headers.set('content-type', 'text/html; charset=UTF-8')
    headers.set('x-atoman-seo', 'hit')
    headers.delete('content-length')
    headers.delete('content-encoding')
    return new Response(html, { status: 200, statusText: 'OK', headers })
  } catch {
    return retryableArticleResponse(context.request, fallback)
  }
}
