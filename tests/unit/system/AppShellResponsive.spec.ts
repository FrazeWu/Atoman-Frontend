import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createMemoryHistory, createRouter } from "vue-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearCSRFToken } from '@/api/transport';

// @ts-expect-error Vitest resolves Vue SFC imports through Vite, outside tsconfig's src-only include.
import App from "../../../src/App.vue";

const styleSource = readFileSync(
	resolve(__dirname, "../../../src/style.css"),
	"utf8",
);
const appSource = readFileSync(
	resolve(__dirname, "../../../src/App.vue"),
	"utf8",
);
const playerSource = readFileSync(
	resolve(__dirname, "../../../src/components/music/AudioPlayer.vue"),
	"utf8",
);
const moduleLayoutSources = [
	"blog/BlogLayout.vue",
	"debate/DebateLayout.vue",
	"feed/FeedLayout.vue",
	"forum/ForumLayout.vue",
	"music/MusicLayout.vue",
	"podcast/PodcastLayout.vue",
	"timeline/TimelineLayout.vue",
	"video/VideoLayout.vue",
].map((path) =>
	readFileSync(resolve(__dirname, `../../../src/views/${path}`), "utf8"),
);
const getBlock = (selector: string) => {
	const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const match = styleSource.match(
		new RegExp(`${escapedSelector}\\s*\\{([\\s\\S]*?)\\}`, "m"),
	);
	return match?.[1] ?? "";
};

const getMediaBlock = (query: string) => {
	const marker = `@media ${query}`;
	const blocks: string[] = [];
	let searchFrom = 0;
	while (searchFrom < styleSource.length) {
		const start = styleSource.indexOf(marker, searchFrom);
		if (start === -1) break;
		const openBrace = styleSource.indexOf("{", start);
		if (openBrace === -1) break;

		let depth = 1;
		let index = openBrace + 1;
		while (index < styleSource.length && depth > 0) {
			const char = styleSource[index];
			if (char === "{") depth += 1;
			if (char === "}") depth -= 1;
			index += 1;
		}
		if (depth === 0) blocks.push(styleSource.slice(openBrace + 1, index - 1));
		searchFrom = index;
	}
	return blocks.join("\n");
};

const makeRouter = () =>
	createRouter({
		history: createMemoryHistory(),
		routes: [
			{
				path: "/",
				component: { template: "<div>sidebar route</div>" },
				meta: { hasSidebar: true },
			},
			{ path: "/plain", component: { template: "<div>plain route</div>" } },
			{ path: "/papers", component: { template: "<div>papers list</div>" } },
			{ path: "/papers/:projectId", component: { template: "<div>papers workspace</div>" }, meta: { hideFooter: true } },
			{
				path: "/login",
				component: { template: "<div>login route</div>" },
				meta: { authLayout: true },
			},
		],
	});

const mountAppAt = async (path: string, settleDeferred = false) => {
	if (settleDeferred) {
		vi.useFakeTimers();
		vi.stubGlobal("requestIdleCallback", (callback: () => void) =>
			globalThis.setTimeout(callback, 0) as unknown as number,
		);
		vi.stubGlobal("cancelIdleCallback", (handle: ReturnType<typeof setTimeout>) =>
			globalThis.clearTimeout(handle),
		);
	}
	const pinia = createPinia();
	setActivePinia(pinia);

	const router = makeRouter();
	await router.push(path);
	await router.isReady();

	const wrapper = mount(App, {
		global: {
			plugins: [pinia, router],
			stubs: {
				RouterView: { template: '<div class="router-view-stub" />' },
				FirstLoginOnboarding: { template: '<div class="first-login-stub" />' },
				SiteFooter: { template: '<footer class="site-footer-stub" />' },
				AppTopbar: { template: '<header class="topbar-stub" />' },
			},
		},
	});

	await flushPromises();
	if (settleDeferred) {
		await vi.advanceTimersByTimeAsync(8000);
		await vi.runOnlyPendingTimersAsync();
		await flushPromises();
	}
	await vi.dynamicImportSettled();
	if (settleDeferred) {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	}
	return { wrapper, router };
};

describe("App responsive shell", () => {
	beforeEach(() => {
		clearCSRFToken();
		localStorage.clear();
		vi.restoreAllMocks();
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/site/access")) {
				return new Response(JSON.stringify({ modules: {} }), { status: 200 });
			}
			return new Response(JSON.stringify({ error: "unexpected" }), {
				status: 404,
			});
		});
	});

	it('waits for session restoration before posting a visit with its CSRF token', async () => {
		let finishSession!: (response: Response) => void;
		vi.mocked(fetch).mockImplementation(async input => {
			if (String(input).endsWith('/auth/session')) {
				return new Promise<Response>(resolve => { finishSession = resolve });
			}
			return new Response(null, { status: 204 });
		});
		const { wrapper, router } = await mountAppAt('/');
		await router.push('/plain');
		await flushPromises();
		expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).endsWith('/site/visits'))).toBe(false);
		finishSession(new Response(JSON.stringify({ csrf_token: 'visit-csrf', user: { username: 'reader', email: 'reader@example.test' } }), { status: 200 }));
		await flushPromises();
		const visits = vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith('/site/visits'));
		expect(visits).toHaveLength(1);
		expect(new Headers(visits[0][1]?.headers).get('X-CSRF-Token')).toBe('visit-csrf');
		wrapper.unmount();
	});

	it('skips the deferred initial visit post when a route navigation already reported one', async () => {
		vi.mocked(fetch).mockImplementation(async (input) => {
			const url = String(input);
			if (url.endsWith('/auth/session')) {
				return new Response(JSON.stringify({ csrf_token: 'visit-csrf', user: null }), { status: 200 });
			}
			if (url.includes('/site/access')) {
				return new Response(JSON.stringify({ modules: {} }), { status: 200 });
			}
			return new Response(null, { status: 204 });
		});

		vi.useFakeTimers();
		vi.stubGlobal('requestIdleCallback', (callback: () => void) =>
			globalThis.setTimeout(callback, 0) as unknown as number,
		);
		vi.stubGlobal('cancelIdleCallback', (handle: ReturnType<typeof setTimeout>) =>
			globalThis.clearTimeout(handle),
		);
		try {
			const { wrapper, router } = await mountAppAt('/');
			await router.push('/plain');
			await flushPromises();
			await vi.advanceTimersByTimeAsync(8000);
			await vi.runOnlyPendingTimersAsync();
			await flushPromises();

			const visits = vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith('/site/visits'));
			expect(visits).toHaveLength(1);
			wrapper.unmount();
		} finally {
			vi.useRealTimers();
			vi.unstubAllGlobals();
		}
	});

	it("does not mount mobile bottom nav in the desktop sidebar shell", async () => {
		const { wrapper } = await mountAppAt("/");

		expect(wrapper.findComponent({ name: "MobileBottomNav" }).exists()).toBe(
			false,
		);
	});

	it("does not mount mobile bottom nav on non-sidebar routes", async () => {
		const { wrapper } = await mountAppAt("/plain");

		expect(wrapper.findComponent({ name: "MobileBottomNav" }).exists()).toBe(
			false,
		);
	});

	it("does not mount mobile bottom nav on auth layout routes", async () => {
		const { wrapper } = await mountAppAt("/login");

		expect(wrapper.findComponent({ name: "MobileBottomNav" }).exists()).toBe(
			false,
		);
	});

	it("keeps the footer on sidebar module routes", async () => {
		const { wrapper } = await mountAppAt("/", true);

		expect(wrapper.find(".site-footer-stub").exists()).toBe(true);
	});

	it("keeps the footer on non-sidebar routes", async () => {
		const { wrapper } = await mountAppAt("/plain", true);

		expect(wrapper.find(".site-footer-stub").exists()).toBe(true);
	});

	it("omits the footer on auth layout routes", async () => {
		const { wrapper } = await mountAppAt("/login");

		expect(wrapper.find(".site-footer-stub").exists()).toBe(false);
	});

	it("hides the footer on a paper workspace, including after deferred loading, and restores it when leaving", async () => {
		const { wrapper, router } = await mountAppAt("/papers/example", true);
		try {
			expect(wrapper.find(".site-footer-stub").exists()).toBe(false);
			expect(wrapper.find(".topbar-stub").exists()).toBe(true);
			await router.push("/papers");
			await flushPromises();
			await vi.dynamicImportSettled();
			expect(wrapper.find(".site-footer-stub").exists()).toBe(true);
			await router.push("/papers/another");
			await flushPromises();
			expect(wrapper.find(".site-footer-stub").exists()).toBe(false);
		} finally { wrapper.unmount(); }
	});

	it("mounts SiteFooter only once from the app shell", () => {
		expect(appSource).toContain('<SiteFooter v-if="showDeferredShell && !isAuthRoute && !hideFooter" />');
		for (const source of moduleLayoutSources) {
			expect(source).not.toContain("<SiteFooter");
			expect(source).not.toContain(
				"import SiteFooter from '@/components/system/SiteFooter.vue'",
			);
		}
	});

	it("keeps the desktop module transition visible", () => {
		expect(appSource).toMatch(
			/\.module-slide-enter-active[\s\S]*?opacity var\(--a-motion-state\)[\s\S]*?transform var\(--a-motion-navigation\)/,
		);
		expect(appSource).toContain("translateX(44px)");
		expect(appSource).toContain("translateX(-44px)");
		expect(appSource).toContain("app-route-progress");
		expect(appSource).not.toContain("prefers-reduced-motion: reduce");
	});
});

describe("shared responsive shell CSS", () => {
	const hasSidebarBlock = getBlock(".has-sidebar");
	const mainContentBlock = getBlock(".a-main-content");
	const contentFrameBlock = getBlock(".a-content-frame");
	const desktopBlock = getMediaBlock("(min-width: 768px)");
	const tabletBlock = getMediaBlock("(max-width: 1023px)");
	const mobileBlock = getMediaBlock("(max-width: 767px)");

	it("keeps teleported overlays aligned when the desktop sidebar collapses", () => {
		expect(styleSource).toContain("--a-sidebar-collapsed-width: 4.5rem;");
		expect(desktopBlock).toContain(
			"body:has(.app-shell.has-sidebar .a-module-layout.is-sidebar-collapsed)",
		);
		expect(desktopBlock).toContain(
			"--a-sidebar-width: var(--a-sidebar-collapsed-width);",
		);
	});

	it("defines a tablet band that narrows sidebar occupancy before mobile", () => {
		expect(tabletBlock).toContain(".has-sidebar");
		expect(tabletBlock).toContain("--a-sidebar-width: 4.5rem;");
	});

	it("collapses sidebar occupancy and shows the mobile shell hook on small screens", () => {
		expect(mobileBlock).toContain(".p-sidebar,");
		expect(mobileBlock).toContain(".a-sidebar");
		expect(mobileBlock).toContain("display: none;");
		expect(mobileBlock).toContain(".mobile-bottom-nav");
		expect(mobileBlock).toContain("display: grid;");
	});

	it("defines shared desktop offsets for the responsive shell", () => {
		expect(styleSource).toMatch(
			/body:has\(\.app-shell\.has-sidebar\)\s*\{\s*--a-sidebar-width:\s*12rem;/,
		);
		expect(hasSidebarBlock).toContain("--a-mobile-nav-offset: 0px;");
		expect(contentFrameBlock).toContain(
			"calc(8rem + var(--a-mobile-nav-offset, 0px))",
		);
	});

	it("keeps page scrolling on the document while the sidebar owns its scroll area", () => {
		expect(styleSource).toMatch(
			/\.p-sidebar\s*\{[\s\S]*?height:\s*calc\(\s*100dvh\s*-[\s\S]*?overflow-y:\s*auto;/,
		);
		expect(contentFrameBlock).toContain(
			"padding: var(--a-page-start-space) 2rem",
		);
		expect(mainContentBlock).toContain("max-width: none;");
		expect(mainContentBlock).not.toContain("position: sticky;");
		expect(mainContentBlock).not.toMatch(/\n\s*height:\s*calc\(100dvh/);
		expect(mainContentBlock).not.toContain("overflow-y: auto;");
	});

	it("reserves safe-area space for the mobile bottom navigation", () => {
		expect(mobileBlock).toContain("--a-sidebar-width: 0px;");
		expect(mobileBlock).toContain("--a-mobile-nav-offset: 5.5rem;");
		expect(mobileBlock).toContain("calc(7rem + env(safe-area-inset-bottom))");
	});

	it("keeps the document-flow footer out of shared bottom offsets", () => {
		expect(styleSource).toContain("--a-footer-reserved-height: 0px;");
		expect(styleSource).not.toContain("body:has(.site-footer)");
		expect(styleSource).not.toContain("--a-footer-reserved-height: 88px;");
		expect(appSource).not.toContain(
			"padding-bottom: var(--a-footer-reserved-height)",
		);
		expect(appSource).toMatch(/\.app-main\s*\{[^}]*flex:\s*1 0 auto;/);
	});

	it("hides the footer on mobile sidebar routes without reserving footer space", () => {
		expect(mobileBlock).toContain("--a-footer-reserved-height: 0px;");
		expect(mobileBlock).not.toContain(
			"--a-footer-reserved-height: calc(112px + env(safe-area-inset-bottom, 0px));",
		);
		expect(mobileBlock).toContain(".app-shell.has-sidebar .site-footer");
		expect(mobileBlock).toContain("display: none;");
	});

	it("keeps the fixed player above the footer and mobile navigation", () => {
		expect(playerSource).toContain(
			"bottom: calc(var(--a-footer-reserved-height) + var(--a-mobile-nav-reserved-height))",
		);
	});
});
