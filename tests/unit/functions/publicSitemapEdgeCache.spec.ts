import { afterEach, describe, expect, it, vi } from "vitest";
import { onRequest as songHandler } from "../../../functions/sitemap-songs.xml";
import { onRequest as sitemapHandler } from "../../../functions/sitemap.xml";
import { publicSitemapCacheKey } from "../../../functions/_lib/publicSitemapEdgeCache";

const sitemapUrl = "https://www.atoman.org/sitemap.xml";
const json = (data: unknown, meta?: unknown) => new Response(JSON.stringify({ data, ...(meta ? { meta } : {}) }));
const pathOf = (input: RequestInfo | URL) => new URL(String(input)).pathname;
function completeFixture(input: RequestInfo | URL) {
  const path = pathOf(input);
  if (path.endsWith("/blog/seo/sitemap")) return json([{ path: "/posts/post/article-1" }]);
  if (path.endsWith("/books/works") || path.endsWith("/books/booklists")) return json({ items: [], total: 0 });
  if (path.endsWith("/movies/seo/sitemap")) return json([{ path: "/movies/work/01a10b46-acd6-7096-acc3-2918aa322eef" }]);
  if (path.endsWith("/music/artists")) return json([{ id: "artist-1" }], { total: 1, has_more: false });
  return json([]);
}
function setupCache() {
  const entries = new Map<string, Response>();
  const cache = {
    entries,
    match: vi.fn(async (key: Request) => entries.get(key.url)?.clone()),
    put: vi.fn(async (key: Request, response: Response) => { entries.set(key.url, response.clone()); }),
  };
  const jobs: Promise<unknown>[] = [];
  vi.stubGlobal("caches", { default: cache });
  return { cache, jobs, context: { request: new Request(sitemapUrl), env: {}, waitUntil: (job: Promise<unknown>) => jobs.push(job) } };
}
afterEach(() => vi.unstubAllGlobals());

describe("short-lived complete public sitemap cache", () => {
  it("caches song index and individual pages independently, bypassing explicit refresh", async () => {
    const { cache, jobs, context } = setupCache();
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const q = new URL(String(input)).searchParams;
      const count = q.get("page_size") === "1" || q.get("page") === "2" ? 1 : 100;
      return json(Array.from({length: count}, (_, i) => ({ id: "019ff396-4b75-7320-a447-" + String(i).padStart(12, "0"), lifecycle_status: "active" })), { total: 101 });
    });
    vi.stubGlobal("fetch", fetcher);
    const base = "https://www.atoman.org/sitemap-songs.xml";
    for (const url of [base, base + "?page=1", base + "?page=2"]) {
      const ctx = { ...context, request: new Request(url) };
      const first = await songHandler(ctx);
      expect(first.status).toBe(200);
      const xml = await first.text();
      await Promise.all(jobs);
      const second = await songHandler(ctx);
      expect(second.headers.get("x-atoman-sitemap-cache")).toBe("HIT");
      expect(await second.text()).toBe(xml);
    }
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(cache.entries.size).toBe(3);
    for (const query of ["?page=1&page=2", "?x=1", "?page=1001"]) {
      expect(publicSitemapCacheKey(new Request(base + query), true)).toBeUndefined();
    }
    await songHandler({ ...context, request: new Request(base, { headers: { "cache-control": "no-cache" } }) });
    expect(fetcher).toHaveBeenCalledTimes(4);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("unavailable", {status: 503})));
    const miss = await songHandler({ ...context, request: new Request(base + "?page=3") });
    expect(miss.status).toBe(503);
    expect(cache.entries.size).toBe(3);
    vi.stubGlobal("fetch", vi.fn(async () => json([{ id: "019ff396-4b75-7320-a447-ae78d0dd8189" }], { total: 301 })));
    const partial = await songHandler({ ...context, request: new Request(base + "?page=3") });
    expect(partial.headers.get("x-atoman-sitemap-status")).toBe("partial");
    expect(partial.headers.get("cache-control")).toBe("no-store");
    expect(cache.entries.size).toBe(3);
  });
  it("bypasses noncanonical, authenticated, conditional and explicit refresh requests", () => {
    expect(publicSitemapCacheKey(new Request(sitemapUrl))?.url).toContain("/__atoman_cache/");
    for (const url of ["https://atoman.org/sitemap.xml", sitemapUrl + "?x=1", "https://www.atoman.org/sitemap-songs.xml", "http://www.atoman.org/sitemap.xml"])
      expect(publicSitemapCacheKey(new Request(url))).toBeUndefined();
    for (const [name, value] of [["cookie", "a=1"], ["authorization", "Bearer example"], ["range", "bytes=0-1"], ["if-none-match", "x"], ["if-modified-since", "x"], ["cache-control", "max-age=0"], ["cache-control", "no-store"], ["pragma", "no-cache"]])
      expect(publicSitemapCacheKey(new Request(sitemapUrl, { headers: { [name]: value } })), name).toBeUndefined();
    expect(publicSitemapCacheKey(new Request(sitemapUrl, { method: "HEAD" }))).toBeUndefined();
  });

  it("starts the independent movie sitemap before public catalog reads finish", async () => {
    const { context } = setupCache();
    let release!: () => void;
    const waitForCatalogue = new Promise<void>(resolve => { release = resolve; });
    let movieStarted = false;
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const path = pathOf(input);
      if (path.endsWith("/music/artists")) await waitForCatalogue;
      if (path.endsWith("/movies/seo/sitemap")) { movieStarted = true; release(); }
      return completeFixture(input);
    }));
    const pending = sitemapHandler(context);
    try {
      await vi.waitFor(() => expect(movieStarted).toBe(true));
    } finally { release(); }
    expect((await pending).headers.get("x-atoman-sitemap-status")).toBe("complete");
  });

  it("avoids all ten upstream reads on the next anonymous request and preserves XML", async () => {
    const { cache, jobs, context } = setupCache();
    const fetcher = vi.fn(async (input: RequestInfo | URL) => completeFixture(input));
    vi.stubGlobal("fetch", fetcher);
    const first = await sitemapHandler(context);
    expect(first.status).toBe(200);
    expect(first.headers.get("x-atoman-sitemap-status")).toBe("complete");
    const xml = await first.text();
    expect(xml).toContain("/music/artist/artist-1");
    expect(xml).toContain("/posts/post/article-1");
    expect(xml).toContain("/movies/work/01a10b46-acd6-7096-acc3-2918aa322eef");
    await Promise.all(jobs);
    expect(fetcher).toHaveBeenCalledTimes(10);
    expect(cache.put).toHaveBeenCalledTimes(1);
    expect([...cache.entries.values()][0].headers.get("cache-control")).toBe("public, max-age=120");
    const second = await sitemapHandler(context);
    expect(second.headers.get("x-atoman-sitemap-cache")).toBe("HIT");
    expect(await second.text()).toBe(xml);
    expect(fetcher).toHaveBeenCalledTimes(10);
    const bypass = await sitemapHandler({ ...context, request: new Request(sitemapUrl, { headers: { "cache-control": "no-cache" } }) });
    expect(bypass.headers.get("x-atoman-sitemap-cache")).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(20);
  });

  it.each(["upstream", "malformed", "truncated", "missing-page", "book-total"])("never stores an incomplete %s catalogue", async (failure) => {
    const { cache, jobs, context } = setupCache();
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const path = pathOf(input);
      if (failure === "book-total" && path.endsWith("/books/works")) return json({ items: [], total: 7 });
      if (failure === "missing-page" && path.endsWith("/podcast/episodes")) return json([{ id: "episode-1" }], { has_more: true, total: 3 });
      if (path.endsWith("/movies/seo/sitemap")) return json([{ path: "/movies/work/01a10b46-acd6-7096-acc3-2918aa322eef" }]);
  if (path.endsWith("/music/artists")) {
        if (failure === "upstream") return new Response("unavailable", { status: 503 });
        if (failure === "malformed") return json({ unexpected: [] });
        if (failure === "truncated") return json([{ id: "artist-1" }], { total: 2, has_more: false });
      }
      return completeFixture(input);
    }));
    const response = await sitemapHandler(context);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-atoman-sitemap-status")).toBe("partial");
    expect(await response.text()).toContain("/posts/post/article-1");
    await Promise.all(jobs);
    expect(cache.put).not.toHaveBeenCalled();
  });

  it("never stores static fallback after blog source failure", async () => {
    const { cache, jobs, context } = setupCache();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("unavailable", { status: 503 })));
    const response = await sitemapHandler(context);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-atoman-sitemap-status")).toBe("partial");
    await Promise.all(jobs);
    expect(cache.put).not.toHaveBeenCalled();
  });
});
