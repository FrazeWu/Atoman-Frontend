import { readFile, readdir } from 'node:fs/promises'
import { extname, join, relative } from 'node:path'

const DEFAULT_BUCKET_NAME = 'atoman-frontend-releases'
const DEFAULT_CONCURRENCY = 16
const MAX_UPLOAD_ATTEMPTS = 5

const contentTypes = {
  '.avif': 'image/avif',
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
} as const

export interface ReleaseAssetArchiveConfig {
  accountId: string
  token: string
  bucketName?: string
  distAssetsDirectory?: string
  concurrency?: number
  fetcher?: typeof fetch
}

export async function listFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = await Promise.all(entries.map((entry) => {
    const path = join(directory, entry.name)
    return entry.isDirectory() ? listFiles(path) : [path]
  }))
  return files.flat()
}

function wait(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

export function buildAssetKey(distAssetsDirectory: string, file: string): string {
  return `assets/${relative(distAssetsDirectory, file).replaceAll('\\', '/')}`
}

/** Lists existing archived hashed asset keys in R2 so CI only uploads delta chunks. */
export async function listArchivedAssetKeys(
  accountId: string,
  token: string,
  bucketName: string,
  fetcher: typeof fetch = fetch,
): Promise<Set<string> | null> {
  const keys = new Set<string>()
  let cursor = ''

  try {
    for (;;) {
      const params = new URLSearchParams({ prefix: 'assets/', per_page: '1000' })
      if (cursor) params.set('cursor', cursor)
      const response = await fetcher(
        `https://api.cloudflare.com/client/v4/accounts/${accountId}/r2/buckets/${bucketName}/objects?${params.toString()}`,
        {
          method: 'GET',
          headers: { authorization: `Bearer ${token}` },
        },
      )
      if (!response.ok) {
        return null
      }
      const payload = (await response.json()) as {
        result?: Array<{ key?: string }> | { objects?: Array<{ key?: string }> }
        result_info?: { cursor?: string; is_truncated?: boolean }
      }
      const items = Array.isArray(payload.result)
        ? payload.result
        : (payload.result?.objects ?? [])
      for (const item of items) {
        if (typeof item.key === 'string' && item.key) {
          keys.add(item.key)
        }
      }
      const nextCursor = payload.result_info?.cursor
      if (!nextCursor || (!payload.result_info?.is_truncated && items.length < 1000)) {
        break
      }
      if (nextCursor === cursor) break
      cursor = nextCursor
    }
    return keys
  } catch {
    return null
  }
}

async function uploadAsset(
  file: string,
  config: Required<Pick<ReleaseAssetArchiveConfig, 'accountId' | 'token' | 'bucketName' | 'distAssetsDirectory' | 'fetcher'>>,
) {
  const key = buildAssetKey(config.distAssetsDirectory, file)
  const contentType = contentTypes[extname(file).toLowerCase() as keyof typeof contentTypes] || 'application/octet-stream'
  const objectKey = key.split('/').map(encodeURIComponent).join('/')
  const body = await readFile(file)

  for (let attempt = 1; attempt <= MAX_UPLOAD_ATTEMPTS; attempt += 1) {
    const response = await config.fetcher(
      `https://api.cloudflare.com/client/v4/accounts/${config.accountId}/r2/buckets/${config.bucketName}/objects/${objectKey}`,
      {
        method: 'PUT',
        headers: {
          authorization: `Bearer ${config.token}`,
          'content-type': contentType,
        },
        body,
      },
    )
    if (response.ok) return

    const message = await response.text()
    if ((response.status === 429 || response.status >= 500) && attempt < MAX_UPLOAD_ATTEMPTS) {
      const retryAfterSeconds = Number(response.headers.get('retry-after'))
      const delay = Number.isFinite(retryAfterSeconds) ? retryAfterSeconds * 1_000 : attempt * 1_000
      await wait(delay)
      continue
    }
    throw new Error(`Failed to archive ${key}: ${response.status} ${message}`)
  }
}

export async function archiveReleaseAssets(config: ReleaseAssetArchiveConfig): Promise<{
  total: number
  uploaded: number
  skipped: number
}> {
  const bucketName = config.bucketName || DEFAULT_BUCKET_NAME
  const distAssetsDirectory = config.distAssetsDirectory || join(process.cwd(), 'dist', 'assets')
  const concurrency = Math.max(1, config.concurrency || DEFAULT_CONCURRENCY)
  const fetcher = config.fetcher || fetch

  const files = await listFiles(distAssetsDirectory)
  const existingKeys = await listArchivedAssetKeys(config.accountId, config.token, bucketName, fetcher)
  const pending = existingKeys
    ? files.filter((file) => !existingKeys.has(buildAssetKey(distAssetsDirectory, file)))
    : files

  for (let index = 0; index < pending.length; index += concurrency) {
    await Promise.all(
      pending.slice(index, index + concurrency).map((file) =>
        uploadAsset(file, {
          accountId: config.accountId,
          token: config.token,
          bucketName,
          distAssetsDirectory,
          fetcher,
        }),
      ),
    )
  }

  return {
    total: files.length,
    uploaded: pending.length,
    skipped: files.length - pending.length,
  }
}

async function main() {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID
  const token = process.env.CLOUDFLARE_API_TOKEN
  if (!token || !accountId) {
    throw new Error('CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are required to archive release assets')
  }

  const bucketName = process.env.FRONTEND_RELEASE_ASSET_BUCKET || DEFAULT_BUCKET_NAME
  const result = await archiveReleaseAssets({ accountId, token, bucketName })
  process.stdout.write(
    `Archived ${result.uploaded} release assets (${result.skipped} already archived, ${result.total} total) in ${bucketName}\n`,
  )
}

if (process.argv[1]?.endsWith('publish-release-assets.ts')) {
  void main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.stack || error.message : String(error)}\n`)
    process.exitCode = 1
  })
}
