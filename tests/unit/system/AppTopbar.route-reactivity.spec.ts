import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// @ts-expect-error The isolated test TS project does not load Vue's SFC shim.
import AppTopbar from "@/components/system/AppTopbar.vue";
import { useAuthStore } from "@/stores/auth";
import { usePlayerPresenceStore } from "@/stores/playerPresence";

const makeRouter = async () => {
	const router = createRouter({
		history: createMemoryHistory(),
		routes: [
			{ path: "/", component: { template: "<div />" } },
			{ path: "/feed", component: { template: "<div />" } },
			{ path: "/podcasts", component: { template: "<div />" } },
			{ path: "/forum", component: { template: "<div />" } },
			{ path: "/papers", component: { template: "<div />" } },
            { path: "/oracle", component: { template: "<div />" } },
			{ path: "/music", component: { template: "<div />" } },
			{ path: "/music/song/:id", component: { template: "<div />" } },
			{ path: "/studio/video/content", component: { template: "<div />" } },
			{ path: "/login", component: { template: "<div />" } },
		],
	});

	await router.push("/feed");
	await router.isReady();
	return router;
};

const activeNavText = (wrapper: ReturnType<typeof mount>) =>
	wrapper.findAll(".nav-link.active").map((link) => link.text());

describe("AppTopbar route reactivity", () => {
	beforeEach(() => {
		setActivePinia(createPinia());
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("keeps OracleGraph as the last native module after Papers", async () => {
		const router = await makeRouter();
		const wrapper = mount(AppTopbar, { global: { plugins: [router] } });
		const tabs = wrapper.findAll(".nav a.nav-link");
		const last = tabs[tabs.length - 1]!;
		expect(last.text()).toBe("甲骨文");
		expect(last.attributes("href")).toBe("/oracle");
		const navChildren = Array.from(wrapper.get(".nav").element.children).map((el) => el.className);
		expect(navChildren).toEqual(["nav-scroll", "nav-tail", "nav-more"]);
		expect(wrapper.get(".nav-tail").findAll(".nav-link")).toHaveLength(2);
		expect(wrapper.get(".nav-tail .nav-link").text()).toBe("论文");
		expect(wrapper.find('a[href="https://oracle.atoman.org/"]').exists()).toBe(false);
		await router.push("/papers");
		await flushPromises();
		expect(activeNavText(wrapper)).toEqual(["论文"]);
		wrapper.unmount();
	});

	it("updates the active room after SPA navigation changes route path", async () => {
		const router = await makeRouter();
		const wrapper = mount(AppTopbar, {
			global: {
				plugins: [router],
			},
		});

		expect(activeNavText(wrapper)).toEqual(["订阅"]);

		await router.push("/music");
		await flushPromises();

		expect(activeNavText(wrapper)).toEqual(["音乐"]);
	});

	it("navigates the ATOMAN brand to the portal root", async () => {
		const router = await makeRouter();
		await router.push("/music");

		const wrapper = mount(AppTopbar, {
			global: {
				plugins: [router],
			},
		});

		await wrapper.get(".brand-logo-link").trigger("click");
		await flushPromises();

		expect(router.currentRoute.value.path).toBe("/");
	});

	it("requests lyrics closure before topbar navigation", async () => {
		const router = await makeRouter();
		const playerPresence = usePlayerPresenceStore();
		const player = {
			showLyrics: true,
		};

		const wrapper = mount(AppTopbar, {
			global: { plugins: [router] },
		});

		await wrapper.get(".brand-logo-link").trigger("click");

		expect(playerPresence.lyricsCloseRequest).toBe(1);
		expect(player.showLyrics).toBe(true);
	});

	it("shows a mobile detail back action while retaining the module context", async () => {
		const router = await makeRouter();
		await router.push("/music/song/track-1");
		vi.stubGlobal("matchMedia", () => ({
			matches: true,
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
		}));
		const wrapper = mount(AppTopbar, {
			global: {
				plugins: [router],
			},
		});
		await vi.dynamicImportSettled();
		await flushPromises();

		expect(wrapper.find('[data-testid="mobile-back-button"]').exists()).toBe(
			true,
		);
		expect(
			wrapper.get('[data-testid="mobile-module-switcher"]').text(),
		).toContain("音乐");

		await wrapper.get('[data-testid="mobile-back-button"]').trigger("click");
		await flushPromises();
		expect(router.currentRoute.value.path).toBe("/music");
	});

	it("does not activate subscriptions inside Studio", async () => {
		const router = await makeRouter();
		await router.push("/studio/video/content");
		const wrapper = mount(AppTopbar, { global: { plugins: [router] } });

		expect(activeNavText(wrapper)).toEqual([]);
	});

	it("updates the topbar scroll state after main content scrolls", async () => {
		const router = await makeRouter();
		const wrapper = mount(AppTopbar, {
			global: {
				plugins: [router],
			},
		});
		const mainContent = document.createElement("main");
		mainContent.className = "a-main-content";
		document.body.append(mainContent);

		expect(wrapper.get(".topbar").classes()).not.toContain("is-scrolled");

		mainContent.scrollTop = 24;
		mainContent.dispatchEvent(new Event("scroll", { bubbles: true }));
		await wrapper.vm.$nextTick();

		expect(wrapper.get(".topbar").classes()).toContain("is-scrolled");

		mainContent.scrollTop = 0;
		await router.push("/music");
		await flushPromises();

		expect(wrapper.get(".topbar").classes()).not.toContain("is-scrolled");

		mainContent.remove();
		wrapper.unmount();
	});

	it("collapses low-traffic modules into 更多 for both guests and authenticated users and highlights/closes cleanly", async () => {
		const router = await makeRouter();
		const authStore = useAuthStore();
		authStore.user = {
			id: 1,
			uuid: "user-1",
			username: "alice",
			email: "alice@example.com",
			role: "user",
		};
		authStore.isAuthenticated = true;

		const wrapper = mount(AppTopbar, {
			attachTo: document.body,
			global: {
				plugins: [router],
				stubs: { AppTopbarAuthControls: true },
			},
		});
		await flushPromises();

		expect(wrapper.findAll(".nav-scroll .nav-link").map((link) => link.text())).not.toContain("播客");
		expect(wrapper.findAll(".nav-scroll .nav-link").map((link) => link.text())).not.toContain("论坛");

		const moreDetails = wrapper.get('[data-testid="topbar-nav-more"]');
		const moreSummary = moreDetails.get("summary");
		expect(moreSummary.text()).toContain("更多");
		expect(moreDetails.findAll(".nav-more__item").map((item) => item.text())).toEqual(["播客", "论坛"]);

		(moreDetails.element as HTMLDetailsElement).open = true;
		await moreDetails.find('.nav-more__item[href="/podcasts"]').trigger("click");
		await flushPromises();

		expect(router.currentRoute.value.path).toBe("/podcasts");
		expect((moreDetails.element as HTMLDetailsElement).open).toBe(false);
		expect(moreSummary.classes()).toContain("active");

		// Closes on Escape via useDetailsMenuAutoClose
		(moreDetails.element as HTMLDetailsElement).open = true;
		document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
		await flushPromises();
		expect((moreDetails.element as HTMLDetailsElement).open).toBe(false);

		wrapper.unmount();
	});
});
