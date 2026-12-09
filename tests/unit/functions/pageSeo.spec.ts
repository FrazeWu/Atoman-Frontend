import { describe, expect, it, vi } from "vitest";

import { buildStaticPageHtml, isKnownPagePath } from "../../../functions/_lib/pageSeo";
import { onRequest as pageMiddleware } from "../../../functions/_middleware";
import { sitePolicyDocuments, sitePolicyUpdated } from "../../../src/components/system/footer/sitePolicyDocuments";

const shell =
	'<!doctype html><html><head><title>Atoman</title><meta data-default-meta name="description" content="old"><link data-default-meta rel="canonical" href="https://www.atoman.org/"></head><body></body></html>';

describe("static page SEO", () => {
    it("serves the native OracleGraph routes while excluding private or query-only screens from indexing", () => {
        for (const path of ["/oracle", "/oracle/catalog", "/oracle/research"]) {
            expect(isKnownPagePath(path)).toBe(true);
            const html = buildStaticPageHtml(shell, path, "www.atoman.org");
            expect(html).toContain('rel="canonical" href="https://www.atoman.org' + path + '"');
            expect(html).not.toContain('name="robots" content="noindex');
        }
        for (const path of ["/oracle/practice", "/oracle/profile", "/oracle/entry"]) {
            expect(isKnownPagePath(path)).toBe(true);
            expect(buildStaticPageHtml(shell, path, "www.atoman.org")).toContain('name="robots" content="noindex, nofollow"');
        }
        expect(isKnownPagePath("/oracle/nonexistent")).toBe(false);
    });
    it("describes public collection pages rather than repeating the home WebSite schema", () => {
        const input = shell.replace("</head>", '<script data-default-meta type="application/ld+json">{"@type":"WebSite"}</script></head>');
        const html = buildStaticPageHtml(input, "/music/songs", "www.atoman.org", new URLSearchParams("page=2"));
        const scripts = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
        expect(scripts).toHaveLength(1);
        const data = JSON.parse(scripts[0][1]);
        expect(data["@type"]).toBe("CollectionPage");
        expect(data.url).toBe("https://www.atoman.org/music/songs?page=2");
        expect(buildStaticPageHtml(input, "/movies/me", "www.atoman.org")).not.toContain('"@type":"CollectionPage"');
    });
	it("provides distinct, substantive descriptions for important public hubs", () => {
		const paths = [
			"/", "/feed", "/posts", "/posts/articles", "/books", "/books/lists",
			"/music", "/music/albums", "/music/artists", "/music/songs",
			"/forum", "/debate", "/timeline", "/podcasts", "/videos", "/about",
		];
		const descriptions = paths.map((path) => {
			const html = buildStaticPageHtml(shell, path, "www.atoman.org");
			const value = html.match(/name="description" content="([^"]+)"/)?.[1] || "";
			expect(value.length, path).toBeGreaterThanOrEqual(70);
			return value;
		});
		expect(new Set(descriptions).size).toBe(descriptions.length);
		expect(buildStaticPageHtml(shell, "/about", "www.atoman.org"))
			.toContain("<title data-default-meta>关于 Atoman | 平台与社区介绍</title>");
	});

  it.each(["terms", "privacy"] as const)("renders the actual %s document in initial HTML", (kind) => {
    const pageShell = '<html><head><title>Home</title></head><body><div id="app"><!-- seo-prerender-start --><p>HOME ONLY</p><!-- seo-prerender-end --></div></body></html>';
    const result = buildStaticPageHtml(pageShell, `/${kind}`, "www.atoman.org");
    const document = sitePolicyDocuments[kind];
    expect(result).toContain(`<h1>${document.title}</h1>`);
    expect(result).toContain(`更新日期：${sitePolicyUpdated}`);
    expect(result).toContain(document.intro);
    for (const section of document.sections) {
      expect(result).toContain(`<h2>${section.title}</h2>`);
      for (const paragraph of section.paragraphs || []) expect(result).toContain(paragraph);
      for (const bullet of section.bullets || []) expect(result).toContain(bullet.text);
    }
    expect(result.match(/name="description" content="([^"]+)"/)?.[1].length).toBeGreaterThan(50);
    expect(result).toContain(`rel="canonical" href="https://www.atoman.org/${kind}"`);
    expect(result).not.toContain("HOME ONLY");
    expect(result).not.toContain('name="robots" content="noindex');
  });

	it("renders the home page title and description", () => {
		const html = buildStaticPageHtml(shell, "/", "www.atoman.org");

		expect(html).toContain(
			"<title data-default-meta>Atoman | 订阅与内容｜求真与开放</title>",
		);
		expect(html).toContain(
			'name="description" content="Atoman 汇集可订阅的 RSS 内容与独立文章，并整理图书、音乐人、专辑、歌曲、播客和视频。通过公开目录发现感兴趣的作品，也可以参与论坛与辩论，围绕内容和证据继续讨论。"',
		);
		expect(html).toContain(
			'property="og:title" content="Atoman | 订阅与内容｜求真与开放"',
		);
		expect(html).toContain(
			'name="twitter:title" content="Atoman | 订阅与内容｜求真与开放"',
		);
	});

	it("publishes the verified open-source community identity without a duplicate WebSite node", () => {
		const withOldSchema = shell.replace("</head>", '<script data-default-meta type="application/ld+json">{"@type":"WebSite","name":"old"}</script></head>');
		const html = buildStaticPageHtml(withOldSchema, "/", "www.atoman.org");
		const scripts = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
		expect(scripts).toHaveLength(1);
		const graph = JSON.parse(scripts[0][1])["@graph"];
		const organization = graph.find((node: Record<string, unknown>) => node["@type"] === "Organization");
		const website = graph.find((node: Record<string, unknown>) => node["@type"] === "WebSite");
		expect(organization.name).toBe("Atoman");
		expect(organization.alternateName).toBe("凹凸庵");
		expect(organization.url).toBe("https://www.atoman.org/");
		expect(organization.logo).toBe("https://www.atoman.org/atoman-house.svg");
		expect(organization.email).toBe("support@atoman.org");
		expect(website.publisher["@id"]).toBe(organization["@id"]);
		expect(organization).not.toHaveProperty("legalName");
		expect(organization).not.toHaveProperty("address");
		expect(organization).not.toHaveProperty("aggregateRating");
		expect(buildStaticPageHtml(withOldSchema, "/music", "www.atoman.org")).not.toContain("#organization");
	});

	it("renders independent metadata and a www canonical for public module pages", () => {
		const html = buildStaticPageHtml(shell, "/feed/", "www.atoman.org");

		expect(html).toContain("<title data-default-meta>订阅流 | Atoman</title>");
		expect(html).toContain(
			'rel="canonical" href="https://www.atoman.org/feed"',
		);
		expect(html).toContain(
			'property="og:url" content="https://www.atoman.org/feed"',
		);
		expect(html).toContain(
			'property="og:image" content="https://www.atoman.org/atoman-share.png"',
		);
		expect(html).toContain(
			'name="twitter:image" content="https://www.atoman.org/atoman-share.png"',
		);
		expect(html).not.toContain('content="old"');
		expect(html).not.toContain('name="robots"');
	});

	it.each([
		["/music/albums", "音乐专辑列表", "/music/artists"],
		["/music/artists", "音乐人目录", "/music/albums"],
		["/music/songs", "歌曲目录", "/music/artists"],
	])("renders a unique SEO shell for %s", (path, title, linkedPage) => {
		const sample = '<html><head><title>Home</title></head><body><div id="app"><!-- seo-prerender-start --><h1>首页通用标题</h1><!-- seo-prerender-end --></div></body></html>';
		const html = buildStaticPageHtml(sample, path, "www.atoman.org");
		expect(html).toContain(`<h1>${title}</h1>`);
		expect(html).toContain(`rel="canonical" href="https://www.atoman.org${path}"`);
		expect(html).toContain(`href="${linkedPage}"`);
		expect(html).not.toContain("首页通用标题");
		expect(html).not.toContain('name="robots" content="noindex');
		expect(isKnownPagePath(path)).toBe(true);
	});

	it("renders distinct, crawlable initial section bodies and public internal links", () => {
		const pageShell = '<!doctype html><html><head><title>Atoman</title></head><body><div id="app"><!-- seo-prerender-start --><div class="portal-prerender">HOME ONLY</div><!-- seo-prerender-end --></div></body></html>';
		const books = buildStaticPageHtml(pageShell, "/books", "www.atoman.org");
		const music = buildStaticPageHtml(pageShell, "/music", "www.atoman.org");
		expect(books).toContain('<main class="seo-static-fallback" data-seo-fallback="section">');
		expect(books).toContain('<h1>图书馆</h1>');
		expect(books).toContain('href="/books/lists"');
		expect(books).toContain('href="/timeline"');
		expect(books).not.toContain('HOME ONLY');
		expect(music).toContain('<h1>音乐档案</h1>');
		expect(music).toContain('href="/podcasts"');
		expect(music).not.toContain('HOME ONLY');
		expect(books).not.toBe(music);
		expect(buildStaticPageHtml(pageShell, "/", "www.atoman.org")).toContain('HOME ONLY');
		expect(buildStaticPageHtml(pageShell, "/search", "www.atoman.org")).not.toContain('seo-static-fallback');
	});

	it("marks preview deployments and private application routes as noindex", () => {
		expect(
			buildStaticPageHtml(shell, "/", "preview.atoman-frontend.pages.dev"),
		).toContain('<meta name="robots" content="noindex, nofollow">');
		const privateHtml = buildStaticPageHtml(
			shell,
			"/studio/blog",
			"www.atoman.org",
		);
		expect(privateHtml).toContain(
			'<meta name="robots" content="noindex, nofollow">',
		);
		expect(privateHtml).toContain("<title>Atoman</title>");
		expect(privateHtml).toContain('content="old"');
		expect(privateHtml).not.toContain('rel="canonical"');
		expect(
			buildStaticPageHtml(shell, "/site/setting/users", "www.atoman.org"),
		).toContain('<meta name="robots" content="noindex, nofollow">');
		expect(
			buildStaticPageHtml(shell, "/auth/oauth/callback", "www.atoman.org"),
		).toContain('<meta name="robots" content="noindex, nofollow">');
		expect(
			buildStaticPageHtml(shell, "/feed/starred", "www.atoman.org"),
		).toContain('<meta name="robots" content="noindex, nofollow">');
		expect(
			buildStaticPageHtml(shell, "/messages", "www.atoman.org"),
		).toContain('<meta name="robots" content="noindex, nofollow">');
		expect(
			buildStaticPageHtml(shell, "/mail", "www.atoman.org"),
		).toContain('<meta name="robots" content="noindex, nofollow">');
	});

	it("leaves dynamic public content for its route-specific SEO handler", () => {
		expect(
			buildStaticPageHtml(shell, "/posts/post/post-1", "www.atoman.org"),
		).toBe(shell);
	});

	it("does not give unknown SPA routes the homepage canonical", () => {
		const html = buildStaticPageHtml(shell, "/unknown-route", "www.atoman.org");

		expect(html).not.toContain('rel="canonical"');
		expect(html).not.toContain('https://www.atoman.org/"');
	});

	it.each(["/debate/search", "/debate/me", "/music/artist/new"])(
		"serves the valid reserved route %s as noindex 200 instead of mistaken 404",
		async (path) => {
			const response = await pageMiddleware({
				request: new Request("https://www.atoman.org" + path),
				next: async () => new Response(shell, { headers: { "content-type": "text/html" } }),
			});
			expect(response.status).toBe(200);
			expect(await response.text()).toContain('<meta name="robots" content="noindex, nofollow">');
		},
	);

	it("recognizes Webmail as a private route instead of returning 404", async () => {
		const response = await pageMiddleware({
			request: new Request("https://www.atoman.org/mail"),
			next: async () => new Response(shell, { headers: { "content-type": "text/html" } }),
		});
		expect(response.status).toBe(200);
		expect(await response.text()).toContain('<meta name="robots" content="noindex, nofollow">');
	});

	it.each([
		"/music/made-up-section", "/books/made-up-section", "/posts/made-up-section",
		"/about/fake-page", "/terms/fake-page", "/privacy/fake-page",
		"/feed/following", "/feed/unknown-old-link",
	])("returns a real 404 for invented section child %s", async (path) => {
		expect(isKnownPagePath(path)).toBe(false);
		const response = await pageMiddleware({
			request: new Request("https://www.atoman.org" + path),
			next: async () => new Response(shell, { headers: { "content-type": "text/html" } }),
		});
		expect(response.status).toBe(404);
		expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
		expect(await response.text()).not.toContain('rel="canonical"');
	});

	it.each([
		"/music/albums", "/music/tags/hiphop", "/music/playlist/playlist-id",
		"/books/shared-notes", "/books/note-shares/share-key",
		"/posts/notes/short-note-id", "/posts/articles", "/posts/channel/tech", "/posts/collection/c-1", "/music/song/song-id",
		"/feed/explore", "/feed/item/feed-item-1", "/feed/subscriptions",
	])("keeps registered public path %s valid", (path) => {
		expect(isKnownPagePath(path)).toBe(true);
	});

	it.each([
		"/music/me", "/music/history", "/music/imports", "/music/bookmarks",
		"/feed/search",
		"/posts/subscriptions", "/forum/me", "/forum/new",
		"/podcasts/favorites", "/videos/subscriptions", "/videos/favorites",
		"/users/handle/settings", "/posts/notes/note-1/edit",
	])("marks authenticated feature %s noindex", async (path) => {
		const html = buildStaticPageHtml(shell, path, "www.atoman.org");
		expect(html).toContain('name="robots" content="noindex, nofollow"');
		expect(isKnownPagePath(path)).toBe(true);
		const response = await pageMiddleware({
			request: new Request("https://www.atoman.org" + path),
			next: async () => new Response(shell, { headers: { "content-type": "text/html" } }),
		});
		expect(response.status).toBe(200);
	});

  it.each(["/movies","/movies/film","/movies/tv","/movies/people","/movies/rankings","/movies/lists"])("serves the registered movie route %s", async (path) => {
    const response = await pageMiddleware({
      request: new Request("https://www.atoman.org"+path),
      next: async () => new Response(shell, { headers: {"content-type":"text/html"} }),
    });
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('rel="canonical"');
  });
  it("does not allow invented movie routes or index private movie views", () => {
    expect(isKnownPagePath("/movies/unknown")).toBe(false);
    expect(isKnownPagePath("/movies/me")).toBe(true);
    expect(buildStaticPageHtml(shell,"/movies/manage","www.atoman.org")).toContain("noindex, nofollow");
  });

	it("returns a noindex 404 for an unknown SPA route", async () => {
		const response = await pageMiddleware({
			request: new Request("https://www.atoman.org/unknown-route"),
			next: async () =>
				new Response(shell, { headers: { "content-type": "text/html" } }),
		});

		expect(response.status).toBe(404);
		expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
		const html = await response.text();
		expect(html).toContain('<meta name="robots" content="noindex, nofollow">');
		expect(html).not.toContain('rel="canonical"');
	});

	it.each(["/search?module=books"])(
		"serves the valid application route %s as 200 without indexing it",
		async (pagePath) => {
			const response = await pageMiddleware({
				request: new Request(`https://www.atoman.org${pagePath}`),
				next: async () => new Response(shell, { headers: { "content-type": "text/html" } }),
			});

			expect(response.status).toBe(200);
			expect(await response.text()).toContain('<meta name="robots" content="noindex, nofollow">');
		},
	);

	it("keeps known private application routes out of unknown-route handling", async () => {
		const response = await pageMiddleware({
			request: new Request("https://www.atoman.org/inbox"),
			next: async () =>
				new Response(shell, { headers: { "content-type": "text/html" } }),
		});

		expect(response.status).toBe(200);
		expect(await response.text()).toContain(
			'<meta name="robots" content="noindex, nofollow">',
		);
	});

	it("redirects legacy singular public module URLs to their canonical routes", async () => {
		const next = vi.fn(async () => new Response(shell));
		const response = await pageMiddleware({
			request: new Request("https://www.atoman.org/podcast/?source=legacy"),
			next,
		});

		expect(response.status).toBe(301);
		expect(response.headers.get("location")).toBe(
			"https://www.atoman.org/podcasts?source=legacy",
		);
		expect(next).not.toHaveBeenCalled();
	});

	it.each([
		["/blog", "/posts"],
		["/blog/articles", "/posts/articles"],
		["/blog/notes/", "/posts/notes"],
		["/post/post-123", "/posts/post/post-123"],
		["/channels/tech", "/posts/channel/tech"],
		["/channels/tech/posts", "/posts/channel/tech"],
		["/channels/tech/about", "/posts/channel/tech"],
		["/collection/c-1", "/posts/collection/c-1"],
		["/watch/video-456", "/videos/watch/video-456"],
		["/notes", "/posts/notes"],
		["/bookmarks", "/posts/bookmarks"],
		["/modules", "/"],
		["/books/tags", "/books/lists"],
	])("redirects the old public route %s to its canonical path %s before returning HTML", async (source, target) => {
		const next = vi.fn(async () => new Response(shell));
		const response = await pageMiddleware({
			request: new Request(`https://www.atoman.org${source}?source=legacy`),
			next,
		});
		expect(response.status).toBe(301);
		expect(response.headers.get("location")).toBe(`https://www.atoman.org${target}?source=legacy`);
		expect(next).not.toHaveBeenCalled();
	});

	it("serves the existing private /me route with noindex rather than a misleading 404", async () => {
		const response = await pageMiddleware({
			request: new Request("https://www.atoman.org/me"),
			next: async () => new Response(shell, { headers: { "content-type": "text/html" } }),
		});
		expect(response.status).toBe(200);
		expect(await response.text()).toContain('<meta name="robots" content="noindex, nofollow">');
	});

	it("only redirects legacy routes for safe navigation methods", async () => {
		const next = vi.fn(async () => new Response(shell));
		const response = await pageMiddleware({
			request: new Request("https://www.atoman.org/video", { method: "POST" }),
			next,
		});

		expect(response.status).toBe(200);
		expect(next).toHaveBeenCalledOnce();
	});

	it("replaces an asset SPA fallback with the archived JavaScript asset", async () => {
		const next = vi.fn(async () => new Response(shell, {
			headers: { "content-type": "text/html; charset=UTF-8" },
		}));
		const response = await pageMiddleware({
			request: new Request("https://www.atoman.org/assets/MusicLayout-old.js"),
			env: {
				FRONTEND_RELEASE_ASSETS: {
					get: vi.fn(async () => ({
						body: new ReadableStream({
							start(controller) {
								controller.enqueue(new TextEncoder().encode("export {};"));
								controller.close();
							},
						}),
						httpEtag: '"asset-etag"',
						httpMetadata: { contentType: "application/javascript" },
					})),
				},
			},
			next,
		});

		expect(response.headers.get("content-type")).toBe("application/javascript");
		expect(response.headers.get("cache-control")).toContain("immutable");
		expect(await response.text()).toBe("export {};");
		expect(next).toHaveBeenCalledOnce();
	});

	it("falls through to the current deployment when an archived asset is absent", async () => {
		const currentAsset = new Response("current asset", {
			headers: { "content-type": "application/javascript" },
		});
		const next = vi.fn(async () => currentAsset);
		const response = await pageMiddleware({
			request: new Request("https://www.atoman.org/assets/current.js"),
			env: { FRONTEND_RELEASE_ASSETS: { get: vi.fn(async () => null) } },
			next,
		});

		expect(response).toBe(currentAsset);
		expect(next).toHaveBeenCalledOnce();
	});

	it("only transforms HTML responses in middleware", async () => {
		const response = await pageMiddleware({
			request: new Request("https://www.atoman.org/feed"),
			next: async () =>
				new Response(shell, {
					headers: { "content-type": "text/html; charset=UTF-8" },
				}),
		});
		expect(await response.text()).toContain(
			"<title data-default-meta>订阅流 | Atoman</title>",
		);
		expect(response.headers.get("cache-control") ?? "").not.toContain("no-transform");
		expect(response.headers.get("content-encoding")).toBeNull();

		const xmlResponse = new Response("<urlset/>", {
			headers: { "content-type": "application/xml" },
		});
		const untouched = await pageMiddleware({
			request: new Request("https://www.atoman.org/sitemap.xml"),
			next: async () => xmlResponse,
		});
		expect(untouched).toBe(xmlResponse);
	});

	it("keeps HTML transform protection when rewriting fails", async () => {
		const upstream = {
			body: null,
			headers: new Headers({ "content-type": "text/html" }),
			status: 200,
			statusText: "OK",
			clone: () => {
				throw new Error("HTML body unavailable");
			},
		} as unknown as Response;

		const response = await pageMiddleware({
			request: new Request("https://www.atoman.org/feed"),
			next: async () => upstream,
		});

		expect(response.headers.get("cache-control")).toBe("no-transform");
	});

	it("indexes public book pages and excludes private reader and editor routes", () => {
		const discover = buildStaticPageHtml(shell, "/books", "www.atoman.org");
		expect(discover).toContain("图书馆 | Atoman");
		expect(discover).toContain('rel="canonical" href="https://www.atoman.org/books"');
		const lists = buildStaticPageHtml(shell, "/books/lists", "www.atoman.org");
		expect(lists).toContain("公开书单 | Atoman");
		for (const route of ["/books/library", "/books/read/file-1", "/books/work/work-1/notes", "/books/work/work-1/collections", "/books/lists/list-1/edit", "/books/lists/new"]) {
			const html = buildStaticPageHtml(shell, route, "www.atoman.org");
			expect(html).toContain('<meta name="robots" content="noindex, nofollow">');
			expect(html).not.toContain('rel="canonical"');
		}
	});

});
