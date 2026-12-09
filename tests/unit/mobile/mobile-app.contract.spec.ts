import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error Vue SFC resolution is provided by vue-tsc and Vitest.
import PortalView from "../../../src/views/portal/PortalView.vue";
import {
	mobileRoutes,
	MOBILE_MODULES,
} from "../../../apps/mobile/mobileRoutes";
import { studioRoutes } from "../../../src/router/routes/studio";

const indexHtml = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
const mobileIndexHtml = readFileSync(
	resolve(process.cwd(), "apps/mobile/index.html"),
	"utf8",
);
const mobileAppSource = readFileSync(
	resolve(process.cwd(), "apps/mobile/MobileApp.vue"),
	"utf8",
);
const portalSource = readFileSync(
	resolve(process.cwd(), "src/views/portal/PortalView.vue"),
	"utf8",
);

function routePaths(routes = [...mobileRoutes, ...studioRoutes], parentPath = ""): string[] {
	return routes.flatMap((route) => {
		const path =
			route.path === ""
				? parentPath || "/"
				: route.path.startsWith("/")
					? route.path
					: `${parentPath}/${route.path}`;
		return [path, ...(route.children ? routePaths(route.children, path) : [])];
	});
}

describe("mobile app route boundary", () => {
	it("starts at the portal homepage and exposes all business modules", () => {
		const homeRoute = mobileRoutes[0];
		expect(homeRoute).toMatchObject({ path: "/" });
		expect(homeRoute).not.toHaveProperty("redirect");
		expect(homeRoute?.component).toBe(PortalView);
		expect(MOBILE_MODULES).toEqual(["feed", "blog", "music", "books", "movies", "podcast", "video", "forum", "debate", "timeline", "papers", "oracle"]);
	});

	it("keeps the pilot module routes available for deep links", () => {
		expect(routePaths()).toEqual(
			expect.arrayContaining([
				"/modules",
				"/books",
				"/books/work/:workId",
				"/books/edition/:editionId",
				"/movies",
				"/movies/film",
				"/movies/tv",
				"/movies/work/:id",
				"/inbox",
				"/mail",
				"/me",
				"/studio",
				"/studio/:module(blog|podcast|video)/content",
				"/studio/:module(blog|podcast|video)/:id/edit",
				"/posts/notes/:id/edit",
				"/feed",
				"/feed/sources",
				"/feed/subscriptions",
				"/feed/reading-list",
				"/feed/starred",
				"/feed/item/:id",
				"/posts",
				"/posts/notes",
				"/posts/subscriptions",
				"/posts/bookmarks",
				"/post/:id",
				"/posts/post/:id",
				"/channel/:slug",
				"/posts/channel/:slug",
				"/channels/:slug",
				"/users/:handle",
				"/users/:handle/posts",
				"/users/:handle/channels",
				"/users/:handle/settings",
				"/collection/:id",
				"/music",
				"/music/tags",
				"/music/tags/:tagId",
				"/music/player",
				"/music/lyrics",
				"/music/playlists",
				"/music/bookmarks",
				"/music/me",
				"/videos/watch/:id",
				"/auth/oauth/callback",
				"/auth/oauth/verify-email",
				"/auth/oauth/complete-profile",
				"/auth/oauth/confirm-account",
				"/auth/oauth/set-password",
				"/about",
				"/terms",
				"/privacy",
			]),
		);
	});

	it("registers authenticated mobile Webmail without replacing private messages", () => {
		const mailRoute = mobileRoutes.find((route) => route.path === "/mail");
		expect(mailRoute?.meta?.requiresAuth).toBe(true);
		expect(String(mailRoute?.component)).toContain("MailWorkspaceView.vue");
		expect(mobileRoutes.some((route) => route.path === "/messages")).toBe(true);
	});

	it("registers authenticated mobile paper list, invite, and workspace without caching drafts",()=>{
        const list=mobileRoutes.find(route=>route.path==="/papers");
        const inviteIndex=mobileRoutes.findIndex(route=>route.path==="/papers/invite");
        const workspaceIndex=mobileRoutes.findIndex(route=>route.path==="/papers/:projectId");
        const workspace=mobileRoutes[workspaceIndex];
        expect(list?.meta?.requiresAuth).toBe(true);
        expect(inviteIndex).toBeGreaterThan(-1);
        expect(inviteIndex).toBeLessThan(workspaceIndex);
        expect(workspace?.meta).toMatchObject({requiresAuth:true,papersWorkspace:true});
        expect(String(workspace?.component)).toContain("PaperWorkspaceView.vue");
        expect(mobileAppSource).toContain("'PaperWorkspaceView', 'PapersHomeView'");
    });

    it("marks mobile authentication entry routes as guest-only", () => {
		const routes = mobileRoutes.filter((route) => ["/login", "/register", "/forgot-password"].includes(String(route.path)));
		expect(routes).toHaveLength(3);
		expect(routes.every((route) => route.meta?.guestOnly === true)).toBe(true);
	});

	it("keeps Studio and personal routes outside the bottom-navigation modules", () => {
		expect(MOBILE_MODULES).not.toContain("studio");
		expect(routePaths()).toContain("/studio");
		expect(routePaths()).toContain("/inbox");
	});

	it("registers module home, list and detail routes without desktop layouts", () => {
		expect(routePaths()).toEqual(expect.arrayContaining([
			"/papers", "/papers/:projectId", "/books", "/books/search", "/books/library", "/books/work/:workId", "/books/read/:workId/:assetId/:revisionId",
			"/podcasts", "/podcasts/subscriptions", "/podcasts/show/:channelSlug", "/podcasts/episode/:id",
			"/videos", "/videos/search", "/videos/subscriptions", "/videos/watch/:id",
			"/forum", "/forum/categories", "/forum/new", "/forum/topic/:id",
			"/debate", "/debate/search", "/debate/:id",
			"/timeline", "/timeline/persons", "/timeline/person/:id",
		]));
	});

	it("enables viewport-fit=cover so safe-area insets work for fixed mobile chrome", () => {
		expect(indexHtml).toMatch(
			/<meta\s+name="viewport"\s+content="[^"]*viewport-fit=cover[^"]*"\s*\/?>/,
		);
	});

	it("defers analytics loading until the app scheduler runs", () => {
		expect(mobileIndexHtml).not.toContain("googletagmanager.com/gtag/js");
		expect(mobileIndexHtml).not.toContain("G-1FLNTZ469W");
		expect(mobileAppSource).toContain("scheduleGoogleAnalytics");
	});

	it("keeps the portal debate tag text at accessible contrast", () => {
		expect(portalSource).toContain("color: var(--a-color-primary);");
		expect(portalSource).not.toContain("color: #4f46e5;");
	});
});
