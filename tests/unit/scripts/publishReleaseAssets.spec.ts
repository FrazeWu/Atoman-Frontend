import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { archiveReleaseAssets, listArchivedAssetKeys } from '../../../scripts/publish-release-assets'

describe('publish-release-assets', () => {
  const tempDirs: string[] = []

  afterEach(async () => {
    await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
  })

  async function createAssetFixture() {
    const dir = await mkdtemp(join(tmpdir(), 'atoman-release-assets-'))
    tempDirs.push(dir)
    await mkdir(join(dir, 'nested'), { recursive: true })
    await writeFile(join(dir, 'app-old.js'), 'console.log("old")')
    await writeFile(join(dir, 'app-new.js'), 'console.log("new")')
    await writeFile(join(dir, 'nested', 'style-new.css'), 'body{}')
    return dir
  }

  it('skips hashed assets already present in R2 across paginated listings', async () => {
    const dir = await createAssetFixture()
    const putKeys: string[] = []

    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (!init?.method || init.method === 'GET') {
        const parsed = new URL(url)
        if (!parsed.searchParams.get('cursor')) {
          return new Response(
            JSON.stringify({
              result: { objects: [{ key: 'assets/app-old.js' }] },
              result_info: { cursor: 'page-2', is_truncated: true },
            }),
            { status: 200 },
          )
        }
        return new Response(
          JSON.stringify({
            result: { objects: [{ key: 'assets/unrelated-v1.js' }] },
            result_info: { is_truncated: false },
          }),
          { status: 200 },
        )
      }
      putKeys.push(url.split('/objects/')[1] ?? '')
      return new Response(null, { status: 200 })
    }) as unknown as typeof fetch

    const summary = await archiveReleaseAssets({
      accountId: 'acc-1',
      token: 'tok-1',
      bucketName: 'atoman-frontend-releases',
      distAssetsDirectory: dir,
      concurrency: 4,
      fetcher,
    })

    expect(summary).toEqual({ total: 3, uploaded: 2, skipped: 1 })
    expect(putKeys.map((k) => decodeURIComponent(k)).sort()).toEqual([
      'assets/app-new.js',
      'assets/nested/style-new.css',
    ])
  })

  it('falls back to uploading all files when R2 object listing is denied', async () => {
    const dir = await createAssetFixture()
    const putKeys: string[] = []

    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (!init?.method || init.method === 'GET') {
        return new Response('forbidden', { status: 403 })
      }
      putKeys.push(String(input).split('/objects/')[1] ?? '')
      return new Response(null, { status: 200 })
    }) as unknown as typeof fetch

    const listed = await listArchivedAssetKeys('acc-1', 'tok-1', 'bucket', fetcher)
    expect(listed).toBeNull()

    const summary = await archiveReleaseAssets({
      accountId: 'acc-1',
      token: 'tok-1',
      bucketName: 'atoman-frontend-releases',
      distAssetsDirectory: dir,
      fetcher,
    })

    expect(summary).toEqual({ total: 3, uploaded: 3, skipped: 0 })
    expect(putKeys).toHaveLength(3)
  })
})
