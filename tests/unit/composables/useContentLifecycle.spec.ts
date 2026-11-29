import { afterEach, describe, expect, it, vi } from 'vitest'
import { createContentConsumptionTracker, createContentLifecycleClient } from '@/composables/useContentLifecycle'

describe('content lifecycle client', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('skips authenticated consumption requests for guests', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: [] }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const client = createContentLifecycleClient({ baseUrl: '/api/v1/content', token: () => null })

    await client.recordEvent({ module: 'blog', content_id: 'post-1', event: 'open' })
    await client.saveProgress({ module: 'blog', content_id: 'post-1', position_sec: 50, duration_sec: 100, progress: 0.5, completed: false })
    await client.getProgress('blog', 'post-1')
    await client.listContinue('blog')

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('records events and saves authenticated progress', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => new Response(JSON.stringify({
      data: init?.method === 'PUT' ? { content_id: 'video-1', progress: 0.4 } : { recorded: true },
    }), { status: init?.method === 'PUT' ? 200 : 201 }))
    vi.stubGlobal('fetch', fetchMock)
    const client = createContentLifecycleClient({ baseUrl: '/api/v1/content', token: () => 'token-1' })

    await client.recordEvent({ module: 'video', content_id: 'video-1', event: 'open', source: 'home' })
    const saved = await client.saveProgress({ module: 'video', content_id: 'video-1', position_sec: 40, duration_sec: 100, progress: 0.4, completed: false, source: 'home' })

    expect(saved.progress).toBe(0.4)
    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/v1/content/events', expect.objectContaining({ method: 'POST' }))
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/v1/content/progress', expect.objectContaining({ method: 'PUT' }))
    expect(new Headers(fetchMock.mock.calls[1]?.[1]?.headers).get('Authorization')).toBe('Bearer token-1')
  })

  it('uses the cookie-aware transport without a bearer placeholder for cookie sessions', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: { recorded: true } }), { status: 201 }))
    vi.stubGlobal('fetch', fetchMock)
    const client = createContentLifecycleClient({ baseUrl: '/api/v1/content', token: () => 'cookie-session' })

    await client.recordEvent({ module: 'podcast', content_id: 'episode-1', event: 'open' })

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/content/events', expect.objectContaining({
      method: 'POST',
      credentials: 'include',
      headers: expect.not.objectContaining({ Authorization: expect.any(String) }),
    }))
  })

  it('batches content events in chunks of at most 50 items', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const parsed = JSON.parse(String(init?.body || '{}')) as { events?: unknown[] }
      return new Response(JSON.stringify({ data: { recorded: parsed.events?.length ?? 0 } }), { status: 201 })
    })
    vi.stubGlobal('fetch', fetchMock)
    const client = createContentLifecycleClient({ baseUrl: '/api/v1/content', token: () => 'token-1' })

    const events = Array.from({ length: 55 }, (_, i) => ({
      module: 'blog' as const,
      content_id: `post-${i}`,
      event: 'impression' as const,
      source: 'blog_home:hot',
    }))
    const res = await client.recordEventsBatch(events)

    expect(res.recorded).toBe(55)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/v1/content/events/batch', expect.objectContaining({ method: 'POST' }))
  })

  it('keeps progress and continue requests enabled for authenticated cookie sessions', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify({
      data: String(input).includes('/continue') ? [{ content_id: 'post-1', title: '继续读' }] : { content_id: 'post-1', progress: 0.5 },
    }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const client = createContentLifecycleClient({ baseUrl: '/api/v1/content', token: () => 'cookie-session' })

    const saved = await client.saveProgress({ module: 'blog', content_id: 'post-1', position_sec: 50, duration_sec: 100, progress: 0.5, completed: false })
    const loaded = await client.getProgress('blog', 'post-1')
    const continued = await client.listContinue('blog')

    expect(saved.progress).toBe(0.5)
    expect(loaded?.content_id).toBe('post-1')
    expect(continued[0].title).toBe('继续读')
    expect(fetchMock).toHaveBeenCalledTimes(3)
    for (const [, init] of fetchMock.mock.calls) {
      expect(init?.credentials).toBe('include')
      expect(new Headers(init?.headers).get('Authorization')).toBeNull()
    }
  })

  it('loads module continue items and manages a blog publication schedule', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => new Response(JSON.stringify({
      data: String(input).includes('/continue') ? [{ content_id: 'post-1', module: 'blog', title: '继续读' }] : { status: 'scheduled', timezone: 'Asia/Shanghai' },
    })))
    vi.stubGlobal('fetch', fetchMock)
    const client = createContentLifecycleClient({ baseUrl: '/api/v1/content', token: () => 'token-1' })

    const items = await client.listContinue('blog', 4)
    const scheduled = await client.schedule('blog', 'post-1', '2026-08-01T09:00:00Z', 'Asia/Shanghai')
    const status = await client.getSchedule('blog', 'post-1')
    await client.retrySchedule('blog', 'post-1')

    expect(items[0].title).toBe('继续读')
    expect(scheduled.status).toBe('scheduled')
    expect(status.timezone).toBe('Asia/Shanghai')
    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/v1/content/continue?module=blog&limit=4', expect.any(Object))
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/v1/content/blog/post-1/schedule', expect.objectContaining({ method: 'POST' }))
    expect(fetchMock).toHaveBeenNthCalledWith(3, '/api/v1/content/blog/post-1/schedule', expect.any(Object))
    expect(fetchMock).toHaveBeenNthCalledWith(4, '/api/v1/content/blog/post-1/schedule/retry', expect.objectContaining({ method: 'POST' }))
    expect(fetchMock.mock.calls[1]?.[1]?.body).toBe(JSON.stringify({ publish_at: '2026-08-01T09:00:00Z', timezone: 'Asia/Shanghai' }))
  })

  it('emits open, engaged and complete once while throttling progress saves', () => {
    const events: string[] = []
    const saves: number[] = []
    let now = 1_000
    const tracker = createContentConsumptionTracker({
      onEvent: event => events.push(event),
      onProgress: progress => saves.push(progress),
      now: () => now,
      progressIntervalMs: 5_000,
    })

    tracker.open()
    tracker.update(0.05)
    tracker.update(0.2)
    now += 5_000
    tracker.update(0.5)
    now += 5_000
    tracker.update(0.98)
    tracker.update(1)

    expect(events).toEqual(['open', 'engaged', 'complete'])
    expect(saves).toEqual([0.05, 0.5, 0.98])
  })

  it('persists completion even when the latest progress save was recent', () => {
    const saves: number[] = []
    let now = 1_000
    const tracker = createContentConsumptionTracker({
      onEvent: () => undefined,
      onProgress: progress => saves.push(progress),
      now: () => now,
      progressIntervalMs: 5_000,
    })

    tracker.update(0.94)
    now += 1_000
    tracker.update(1)

    expect(saves).toEqual([0.94, 1])
  })
})
