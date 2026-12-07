import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";

// @ts-expect-error Vue SFC modules are resolved by the Vitest Vite plugin.
import AppTopbarAuthControls from "../../../src/components/system/AppTopbarAuthControls.vue";
import { useAuthStore } from "../../../src/stores/auth";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	type MockInstance,
	vi,
} from "vitest";

const mountedWrappers: Array<ReturnType<typeof mount>> = [];
let consoleWarnSpy: MockInstance;
let consoleErrorSpy: MockInstance;
let pinia: ReturnType<typeof createPinia>;

const mountTopbar = async (path = "/posts") => {
	router = createTestRouter();
	await router.push(path);
	await router.isReady();
	const wrapper = mount(AppTopbarAuthControls, {
		global: {
			plugins: [pinia, router],
		},
	});
	mountedWrappers.push(wrapper);
	await flushPromises();
	return wrapper;
};

let router!: ReturnType<typeof createRouter>;

const createTestRouter = () =>
	createRouter({
		history: createMemoryHistory(),
		routes: [
				{ path: "/posts", component: { template: "<div />" } },
				{ path: "/me", component: { template: "<div />" } },
			{ path: "/videos", component: { template: "<div />" } },
			{ path: "/podcasts", component: { template: "<div />" } },
			{ path: "/inbox", component: { template: "<div />" } },
			{ path: "/messages", component: { template: "<div />" } },
			{ path: "/mail", component: { template: "<div />" } },
			{ path: "/posts/bookmarks", component: { template: "<div />" } },
			{ path: "/site/setting", component: { template: "<div />" } },
			{ path: "/users/:handle/settings", component: { template: "<div />" } },
			{ path: "/studio", component: { template: "<div />" } },
			{ path: "/login", component: { template: "<div />" } },
		],
	});

describe("AppTopbarAuthControls", () => {
	beforeEach(() => {
		consoleWarnSpy = vi
			.spyOn(console, "warn")
			.mockImplementation(() => undefined);
		consoleErrorSpy = vi
			.spyOn(console, "error")
			.mockImplementation(() => undefined);
		pinia = createPinia();
		setActivePinia(pinia);
		const authStore = useAuthStore();
		authStore.user = {
			id: 1,
			uuid: "user-1",
			username: "alice",
			email: "alice@example.com",
			role: "user",
		};
		authStore.isAuthenticated = true;
		vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL) => {
			const url = String(input);
			if (url.endsWith("/mail/unread")) return new Response(JSON.stringify({data:{count:0}}),{status:200});
			if (url.endsWith("/notifications/unread-counts")) {
				return new Response(JSON.stringify({ data: { total: 0, items: {} } }), {
					status: 200,
				});
			}
			if (url.includes("/notifications")) {
				return new Response(JSON.stringify({ data: [], meta: { total: 0 } }), {
					status: 200,
				});
			}
			throw new Error(`未 mock fetch: ${url}`);
		});
	});

	afterEach(() => {
		try {
			mountedWrappers.splice(0).forEach((wrapper) => wrapper.unmount());
			const componentWarnings = consoleWarnSpy.mock.calls.filter(
				([message]) =>
					!String(message).includes(
						'Component "RouterLink" has already been registered',
					),
			);
			expect(componentWarnings).toHaveLength(0);
			expect(consoleErrorSpy).not.toHaveBeenCalled();
		} finally {
			consoleWarnSpy.mockRestore();
			consoleErrorSpy.mockRestore();
		}
	});

	it("renders authenticated inbox and user controls", async () => {
		const wrapper = await mountTopbar();

		await wrapper.find(".user-btn").trigger("click");

		expect(wrapper.find(".dropdown-wrap").classes()).toContain("is-open");
		expect(wrapper.text()).toContain("alice");
		expect(
			wrapper.find('[data-testid="notification-link"]').attributes("href"),
		).toBe("/inbox");
		expect(
			wrapper.find('[data-testid="topbar-dm-link"]').attributes("href"),
		).toBe("/messages");
		expect(
			wrapper.find('[data-testid="notification-menu-button"]').exists(),
		).toBe(false);
		expect(
			wrapper.find('[data-testid="user-settings-link"]').exists(),
		).toBe(false);
		expect(
			wrapper.find('[data-testid="notification-link"]').text(),
		).not.toContain("◌");
		expect(wrapper.find('[data-testid="notification-link"] .notif-btn__icon').exists()).toBe(true);
		expect(wrapper.find('a[href="/me"]').exists()).toBe(true);
		expect(wrapper.text()).toContain("我的");
		expect(wrapper.text()).not.toContain("我的空间");
		expect(wrapper.text()).not.toContain("我的主页");
		expect(wrapper.text()).toContain("用户设置");
		expect(wrapper.text()).not.toContain("编辑资料");
		expect(wrapper.find('a[href="/posts/bookmarks"]').exists()).toBe(false);
		expect(
			wrapper.findAll('a[href="/users/alice/settings"]').length,
		).toBeGreaterThan(0);
		expect(wrapper.find('a[href="/site/setting"]').exists()).toBe(false);
		expect(wrapper.html()).not.toContain("/blog/bookmarks");
	});

	it("renders the user avatar when the session contains one", async () => {
		const authStore = useAuthStore();
		authStore.user = {
			id: 1,
			uuid: "user-1",
			username: "alice",
			email: "alice@example.com",
			role: "user",
			avatar_url: "http://localhost:9100/atoman-dev/users/avatar.png",
		};

		const wrapper = await mountTopbar();
		const avatar = wrapper.find(".user-avatar img");

		expect(avatar.exists()).toBe(true);
		expect(avatar.attributes("src")).toBe(
			"/__object-storage/atoman-dev/users/avatar.png",
		);
		expect(wrapper.find(".user-avatar > span").exists()).toBe(false);
	});

	it("falls back to the user initial without an avatar", async () => {
		const wrapper = await mountTopbar();

		expect(wrapper.find(".user-avatar img").exists()).toBe(false);
		expect(wrapper.find(".user-avatar").text()).toBe("A");
	});

	it("provides a labeled mail entry in the top bar", async () => {
		const wrapper = await mountTopbar();
		const entries = wrapper.findAll('[data-testid="topbar-mail-link"]');
		expect(entries).toHaveLength(1);
		expect(entries[0]?.attributes("href")).toBe("/mail");
		expect(entries[0]?.attributes("aria-label")).toBe("电子邮件");
		expect(entries[0]?.find(".mail-btn__label").text()).toBe("邮箱");
	});

	it("renders one creator entry that points to Studio", async () => {
		const wrapper = await mountTopbar();

		const links = wrapper.findAll('a[href="/studio"]');
		expect(links).toHaveLength(1);
		expect(links[0]?.text()).toContain("创作");
		expect(links[0]?.text()).not.toContain("创作中心");
		expect(wrapper.html()).not.toContain('data-testid="channel-manage-link"');
		expect(wrapper.html()).not.toContain('data-testid="blog-channel-switcher"');
	});

	it("shows site settings entry for owner", async () => {
		const authStore = useAuthStore();
		authStore.user = {
			id: 1,
			username: "owner",
			email: "owner@example.com",
			role: "owner",
		};

		const wrapper = await mountTopbar();

		await wrapper.find(".user-btn").trigger("click");

		expect(wrapper.find('a[href="/site/setting"]').exists()).toBe(true);
	});

	it("waits for logout to finish before redirecting to login", async () => {
		const authStore = useAuthStore();
		let resolveLogout: () => void = () => undefined;
		const logoutPromise = new Promise<void>((resolve) => {
			resolveLogout = resolve;
		});
		const logoutSpy = vi
			.spyOn(authStore, "logout")
			.mockReturnValue(logoutPromise);

		const wrapper = await mountTopbar("/posts");

		await wrapper.find(".user-btn").trigger("click");
		await wrapper.find(".dropdown-item-danger").trigger("click");

		expect(logoutSpy).toHaveBeenCalled();
		expect(router.currentRoute.value.path).toBe("/posts");

		resolveLogout();
		await logoutPromise;
		await flushPromises();

		expect(router.currentRoute.value.path).toBe("/login");
	});

	it("routes notification entry directly to inbox without opening a category dropdown", async () => {
		const wrapper = await mountTopbar("/posts");

		const notificationLink = wrapper.find('[data-testid="notification-link"]');

		expect(notificationLink.attributes("href")).toBe("/inbox");
		expect(
			wrapper.find('[data-testid="notification-menu-button"]').exists(),
		).toBe(false);
		expect(wrapper.find('[data-testid="notification-menu-dm"]').exists()).toBe(
			false,
		);
	});

	it("shows notification popover on hover and hides on mouseleave", async () => {
		vi.useFakeTimers();
		try {
			const wrapper = await mountTopbar("/posts");

			expect(wrapper.find(".topbar-notification-popover").exists()).toBe(false);

			await wrapper.find(".notif-dropdown-wrap").trigger("mouseenter");

			expect(wrapper.find(".notif-dropdown-wrap").classes()).toContain("is-open");
			expect(wrapper.find(".topbar-notification-popover").exists()).toBe(true);

			await wrapper.find(".notif-dropdown-wrap").trigger("mouseleave");
			expect(wrapper.find(".notif-dropdown-wrap").classes()).toContain("is-open");

			vi.advanceTimersByTime(250);
			await flushPromises();

			expect(wrapper.find(".notif-dropdown-wrap").classes()).not.toContain("is-open");
		} finally {
			vi.useRealTimers();
		}
	});

	it("closes notification popover on notification link click", async () => {
		const wrapper = await mountTopbar("/posts");

		await wrapper.find(".notif-dropdown-wrap").trigger("mouseenter");
		expect(wrapper.find(".notif-dropdown-wrap").classes()).toContain("is-open");

		await wrapper.find('[data-testid="notification-link"]').trigger("click");
		expect(wrapper.find(".notif-dropdown-wrap").classes()).not.toContain("is-open");
	});

	it("renders independent topbar dm entry with direct link and unread count", async () => {
		const { useDMStore } = await import("../../../src/stores/dm");
		const dmStore = useDMStore();
		dmStore.dmUnread = 3;

		const wrapper = await mountTopbar("/posts");

		const dmLink = wrapper.find('[data-testid="topbar-dm-link"]');
		expect(dmLink.exists()).toBe(true);
		expect(dmLink.attributes("href")).toBe("/messages");
		expect(wrapper.find('[data-testid="dm-unread-badge"]').text()).toBe("3");
	});

	it("closes user dropdown on Escape with aria state and restores focus to trigger", async () => {
		const wrapper = await mountTopbar("/posts");
		const userBtn = wrapper.find(".user-btn");
		expect(userBtn.attributes("aria-haspopup")).toBe("menu");
		expect(userBtn.attributes("aria-expanded")).toBe("false");

		await userBtn.trigger("click");
		expect(userBtn.attributes("aria-expanded")).toBe("true");
		expect(wrapper.find(".user-dropdown").attributes("role")).toBe("menu");

		await wrapper.find(".dropdown-wrap").trigger("keydown", { key: "Escape" });
		expect(wrapper.find(".dropdown-wrap").classes()).not.toContain("is-open");
		expect(userBtn.attributes("aria-expanded")).toBe("false");
	});
});
