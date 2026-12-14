import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

// @ts-expect-error Vue SFC resolution is provided by vue-tsc and Vitest.
import FeedRecommendedView from "../../../../src/views/feed/FeedRecommendedView.vue";
import { useAuthStore } from "../../../../src/stores/auth";
import { useFeedStore } from "../../../../src/stores/feed";

const source = readFileSync(
	resolve(__dirname, "../../../../src/views/feed/FeedRecommendedView.vue"),
	"utf8",
);

const routerPush = vi.fn();
const routerReplace = vi.fn();
const publicRequestOptions = { credentials: "include" as const };
const routeQuery = {
	mode: undefined as string | undefined,
	target: undefined as string | undefined,
	category: undefined as string | undefined,
	theme: undefined as string | undefined,
	scope: undefined as string | undefined,
};

const segmentedControlStub = {
	props: ["modelValue", "options"],
	template: `
    <div class="segmented">
      <button
        v-for="option in options"
        :key="option.value"
        class="segmented-option"
        @click="$emit('update:modelValue', option.value)"
      >
        {{ option.label }}
      </button>
    </div>
  `,
};

const buttonStub = {
	props: ["label", "disabled", "loading"],
	template:
		'<button class="p-button" :disabled="disabled || loading" @click="$emit(\'click\', $event)">{{ loading ? "处理中..." : label }}</button>',
};

function setSubscribedChannel(channelId: string) {
	const store = useFeedStore();
	store.subscriptions = [{
		id: "subscription-1", user_id: "user-1", feed_source_id: "source-1", created_at: "2026-01-01",
		feed_source: { id: "source-1", source_type: "internal_channel", source_id: channelId, hash: "hash", provider: "internal", hidden: false, created_at: "2026-01-01", updated_at: "2026-01-01" },
	}];
	store.subscriptionsLoaded = true;
}

function deferredResponse() {
	let resolveResponse!: (response: Response) => void;
	const promise = new Promise<Response>((resolve) => {
		resolveResponse = resolve;
	});
	return { promise, resolve: resolveResponse };
}

function recommendationResponse(title: string) {
	return new Response(
		JSON.stringify({ data: [{ id: title, title }], meta: { total: 1 } }),
		{ status: 200 },
	);
}

function mountRecommendationStreams() {
	return mount(FeedRecommendedView, {
		global: {
			plugins: [createPinia()],
			stubs: {
				PPageHeader: {
					template: '<header><slot /><slot name="action" /></header>',
				},
				PSegmentedControl: segmentedControlStub,
				PButton: buttonStub,
				PEmpty: true,
				FeedArticleSheet: true,
				FeedSourceArticlesSheet: true,
				PContentCard: {
					props: ["title"],
					template: "<article>{{ title }}</article>",
				},
				FeedSourceIdentityCard: {
					props: ["source"],
					template: "<article>{{ source.title }}</article>",
				},
			},
		},
	});
}

async function applyFilter(wrapper: any, _field: string, optionLabel: string) {
	const pill = wrapper
		.findAll(".topic-pill")
		.find((candidate: any) => candidate.text() === optionLabel);
	if (pill) {
		await pill.trigger("click");
		await flushPromises();
	}
}

async function applyFilterValue(wrapper: any, field: string, value: string) {
	const draftKey: Record<string, string> = {
		mode: "filterDraftMode",
		target: "filterDraftTarget",
		category: "filterDraftCategory",
		theme: "filterDraftTheme",
		language: "filterDraftLanguage",
	};
	wrapper.vm[draftKey[field]] = value;
	await flushPromises();
	wrapper.vm.applyFilters();
	await flushPromises();
}

const routerResolve = vi.fn((target: { path?: string; query?: Record<string, unknown> } | string) => {
	if (typeof target === 'string') return { fullPath: target }
	const search = target.query ? new URLSearchParams(target.query as any).toString() : ''
	return { fullPath: `${target.path || '/feed'}${search ? `?${search}` : ''}` }
})

vi.mock("vue-router", () => ({
	useRouter: () => ({ push: routerPush, replace: routerReplace, resolve: routerResolve }),
	useRoute: () => ({ query: routeQuery, path: '/feed', hash: '' }),
}));

describe("FeedRecommendedView", () => {
	beforeEach(() => {
		routerPush.mockReset();
		routerReplace.mockReset();
		for (const key of Object.keys(routeQuery)) {
			delete routeQuery[key];
		}
		setActivePinia(createPinia());
	});

	it.each(["articles", "channels"] as const)(
		"shows completed %s while the other recommendation stream is pending",
		async (completedStream) => {
			const pending = {
				articles: deferredResponse(),
				channels: deferredResponse(),
			};
			vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
				const url = String(input);
				if (url.includes("/feed/recommend/articles?")) return pending.articles.promise;
				if (url.includes("/feed/recommend/channels?")) return pending.channels.promise;
				return Promise.resolve(new Response(JSON.stringify({ data: [] }), { status: 200 }));
			});
			const wrapper = mountRecommendationStreams();
			try {
				await flushPromises();
				pending[completedStream].resolve(recommendationResponse(`Ready ${completedStream}`));
				await flushPromises();

				expect(wrapper.text()).toContain(`Ready ${completedStream}`);
				expect(wrapper.text()).toContain("正在加载");
			} finally {
				wrapper.unmount();
			}
		},
	);

	it.each(["articles", "channels"] as const)(
		"keeps successful %s visible when the other recommendation stream fails",
		async (successfulStream) => {
			const pending = {
				articles: deferredResponse(),
				channels: deferredResponse(),
			};
			vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
				const url = String(input);
				if (url.includes("/feed/recommend/articles?")) return pending.articles.promise;
				if (url.includes("/feed/recommend/channels?")) return pending.channels.promise;
				return Promise.resolve(new Response(JSON.stringify({ data: [] }), { status: 200 }));
			});
			const wrapper = mountRecommendationStreams();
			try {
				await flushPromises();
				pending[successfulStream].resolve(recommendationResponse(`Retained ${successfulStream}`));
				await flushPromises();
				const failedStream = successfulStream === "articles" ? "channels" : "articles";
				pending[failedStream].resolve(new Response(JSON.stringify({ error: "unavailable" }), { status: 500 }));
				await flushPromises();

				expect(wrapper.text()).toContain(`Retained ${successfulStream}`);
				pending[failedStream] = deferredResponse();
				await wrapper.get(".p-content-progress__retry-link").trigger("click");
				await flushPromises();
				expect(wrapper.text()).toContain(`Retained ${successfulStream}`);
				pending[failedStream].resolve(recommendationResponse(`Recovered ${failedStream}`));
				await flushPromises();
				expect(wrapper.text()).toContain(`Recovered ${failedStream}`);
			} finally {
				wrapper.unmount();
			}
		},
	);

	it("ignores late recommendation responses after changing category", async () => {
		const initial = { articles: deferredResponse(), channels: deferredResponse() };
		const news = { articles: deferredResponse(), channels: deferredResponse() };
		vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
			const url = String(input);
			const pending = url.includes("category=news") ? news : initial;
			if (url.includes("/feed/recommend/articles?")) return pending.articles.promise;
			if (url.includes("/feed/recommend/channels?")) return pending.channels.promise;
			return Promise.resolve(new Response(JSON.stringify({ data: [] }), { status: 200 }));
		});
		const wrapper = mountRecommendationStreams();
		try {
			await flushPromises();
			await applyFilter(wrapper, "category", "新闻");
			news.articles.resolve(recommendationResponse("Current news article"));
			news.channels.resolve(recommendationResponse("Current news channel"));
			await flushPromises();
			expect(wrapper.text()).toContain("Current news article");
			expect(wrapper.text()).toContain("Current news channel");

			initial.articles.resolve(recommendationResponse("Outdated article"));
			initial.channels.resolve(recommendationResponse("Outdated channel"));
			await flushPromises();

			expect(wrapper.text()).toContain("Current news article");
			expect(wrapper.text()).toContain("Current news channel");
			expect(wrapper.text()).not.toContain("Outdated article");
			expect(wrapper.text()).not.toContain("Outdated channel");
		} finally {
			wrapper.unmount();
		}
	});

	it("searches unified discovery results with sources before articles", async () => {
		const fetchSpy = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				const url = String(input);
				if (url.includes("/search?")) {
					return new Response(
						JSON.stringify({
							data: {
								view: "preview", scope: "public", query: "AI", partial: false,
								groups: [
									{ module: "feed", type: "feed", items: [{ key: "feed:source-search", id: "source-search", module: "feed", type: "feed", title: "AI 来源", href: "/feed/source/source-search" }] },
									{ module: "feed", type: "article", items: [{ key: "article:article-search", id: "article-search", module: "feed", type: "article", title: "AI 文章", href: "/feed/article/article-search" }] },
								],
							},
						}),
						{ status: 200 },
					);
				}
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			});
		const authStore = useAuthStore();
		authStore.token = "token";
		authStore.isAuthenticated = true;

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: buttonStub,
					PEmpty: true,
				},
			},
		});

		await flushPromises();
		await wrapper.get('[data-testid="discovery-search-input"]').trigger("focus");
		await wrapper.get('[data-testid="discovery-search-input"]').setValue("AI");
		await new Promise((resolve) => setTimeout(resolve, 300));
		await flushPromises();

		const results = wrapper.findAll(
			'[data-testid="discovery-search-dropdown"] .module-search__item',
		);
		expect(results).toHaveLength(2);
		expect(results[0].text()).toContain("AI 来源");
		expect(results[1].text()).toContain("AI 文章");
		expect(
			wrapper.find('[data-test="open-discovery-add-subscription"]').exists(),
		).toBe(true);
		expect(
			fetchSpy.mock.calls.some(([input]) => {
				const url = String(input);
				const parsed = new URL(url, "https://atoman.org");
				return parsed.pathname.endsWith("/search") && parsed.searchParams.get("q") === "AI"
					&& parsed.searchParams.get("module") === "feed" && parsed.searchParams.get("view") === "preview";
			}),
		).toBe(true);
		await results[1].trigger("mousedown");
		expect(routerPush).toHaveBeenCalledWith("/feed/article/article-search");
		wrapper.unmount();
	});

	it("closes the discovery dropdown after the search input blurs", async () => {
		vi
			.spyOn(globalThis, "fetch")
			.mockResolvedValue(
				new Response(JSON.stringify({ data: [] }), { status: 200 }),
			);
		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: buttonStub,
					PEmpty: true,
				},
			},
		});

		const input = wrapper.get('[data-testid="discovery-search-input"]');
		await input.trigger("focus");
		expect(wrapper.find('[data-testid="discovery-search-dropdown"]').exists()).toBe(false);
		await input.setValue("AI");
		expect(
			wrapper.find('[data-testid="discovery-search-dropdown"]').exists(),
		).toBe(true);
		await input.trigger("blur");
		await new Promise((resolve) => setTimeout(resolve, 180));
		expect(
			wrapper.find('[data-testid="discovery-search-dropdown"]').exists(),
		).toBe(false);
		wrapper.unmount();
	});

	it("uses the shared segmented control size for category filters", () => {
		expect(source).not.toContain(
			".category-segmented-control :deep(.p-segmented-control-item)",
		);
	});

	it("keeps discovery streams borderless", () => {
		expect(source).toContain(".feed-timeline-box {\n  border: 0;");
		expect(source).toContain(
			".channels-stack :deep(.feed-source-card) {\n  border: 0;",
		);
	});

	it("applies advanced filters from the compact filter panel", async () => {
		const fetchSpy = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				const url = String(input);
				if (url.includes("/feed/recommend/themes")) {
					return new Response(JSON.stringify({ data: [] }), { status: 200 });
				}
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			});

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: buttonStub,
					PEmpty: true,
				},
			},
		});

		await flushPromises();
		await applyFilter(wrapper, "filter-category", "新闻");

		expect(fetchSpy).toHaveBeenLastCalledWith(
			expect.stringContaining("category=news"),
			publicRequestOptions,
		);
		expect(wrapper.text()).toContain("新闻");
	});

	it("opens source sheet when clicking source trigger from an article card", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/themes")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/feed/recommend/articles")) {
				return new Response(
					JSON.stringify({
						data: [
							{
								id: "popular-article",
								title: "热门文章",
								target_path: "/feed/item/popular-article",
								source_id: "source-popular",
								source_title: "热门来源",
								source_type: "external_rss",
								source_path: "/feed/sources?source_id=source-popular",
							},
						],
					}),
					{ status: 200 },
				);
			}
			if (url.includes("/feed/timeline?")) {
				return new Response(
					JSON.stringify({
						data: [
							{
								type: "feed_item",
								feed_item: { id: "source-item-1", title: "来源文章" },
								published_at: "2026-06-17T00:00:00Z",
								is_read: false,
							},
						],
					}),
					{ status: 200 },
				);
			}
			return new Response(JSON.stringify({ data: [] }), { status: 200 });
		});

		const authStore = useAuthStore();
		authStore.token = "token";
		authStore.isAuthenticated = true;

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: buttonStub,
					PEmpty: true,
				},
			},
		});

		await flushPromises();
		const sourceTrigger = wrapper.find(".feed-source-trigger");
		expect(sourceTrigger.exists()).toBe(true);
		await sourceTrigger.trigger("click");
		await flushPromises();

		const sourceSheet = wrapper.findComponent({
			name: "FeedSourceArticlesSheet",
		});
		expect(sourceSheet.props("show")).toBe(true);
		expect(sourceSheet.props("items")).toEqual([
			expect.objectContaining({
				type: "feed_item",
				feed_item: expect.objectContaining({ title: "来源文章" }),
			}),
		]);
	});

	it("marks an already subscribed article source using loaded subscriptions", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/themes")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/feed/recommend/articles")) {
				return new Response(
					JSON.stringify({
						data: [
							{
								id: "channel-article",
								title: "频道文章",
								target_path: "/feed/item/channel-article",
								source_id: "channel-1",
								source_title: "博客频道",
								source_type: "internal_channel",
								source_path: "/channels/blog",
							},
						],
					}),
					{ status: 200 },
				);
			}
			if (url.includes("/feed/recommend/channels")) {
				return new Response(
					JSON.stringify({
						data: [
							{
								id: "channel-1",
								title: "博客频道",
								summary: "博客频道简介",
								source_category: "blog",
								subscribed: false,
								target_path: "/channels/blog",
							},
						],
					}),
					{ status: 200 },
				);
			}
			return new Response(JSON.stringify({ data: [] }), { status: 200 });
		});

		const authStore = useAuthStore();
		authStore.token = "token";
		authStore.isAuthenticated = true;
		const feedStore = useFeedStore();
		vi.spyOn(feedStore, "subscribeToChannel").mockResolvedValue(false);
		setSubscribedChannel("channel-1");

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: buttonStub,
					PEmpty: true,
				},
			},
		});

		await flushPromises();
		const subscribeButton = wrapper.get('[data-test="feed-source-subscribe"]');
		expect(subscribeButton.text()).toContain("已订阅");
	});

	it("restores the search results and allows subscribing via add subscription dialog", async () => {
		const fetchSpy = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				const url = String(input);
				if (url.includes("/feed/explore/sources")) {
					return new Response(
						JSON.stringify({
							data: [
								{
									id: "source-1",
									title: "Open Source Weekly",
									rss_url: "https://example.com/open.xml",
									category: "blog",
									subscribed: false,
									recent_items: [],
								},
							],
							meta: { page: 1, page_size: 20, total: 1 },
						}),
						{ status: 200 },
					);
				}
				if (url.includes("/feed/recommend/themes"))
					return new Response(JSON.stringify({ data: [] }), { status: 200 });
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			});
		const authStore = useAuthStore();
		authStore.token = "token";
		authStore.isAuthenticated = true;

		mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: buttonStub,
					PEmpty: true,
				},
			},
		});
		await flushPromises();

		expect(fetchSpy).toHaveBeenCalledWith(
			expect.stringContaining("/api/v1/feed/recommend/articles"),
			publicRequestOptions,
		);
	});

	it("shows subscribe action for unsubscribed recommended channels and marks them subscribed after click", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/themes")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/feed/recommend/articles")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/feed/recommend/channels")) {
				return new Response(
					JSON.stringify({
						data: [
							{
								id: "chan-1",
								title: "Channel 1",
								summary: "Summary Channel 1",
								target_path: "/feed/channel/1",
							},
						],
					}),
					{ status: 200 },
				);
			}
			return new Response(JSON.stringify({ error: "unexpected" }), {
				status: 404,
			});
		});

		const authStore = useAuthStore();
		authStore.token = "token";
		authStore.isAuthenticated = true;
		const feedStore = useFeedStore();
		vi.spyOn(feedStore, "isSubscribedToChannel").mockResolvedValue(false);
		feedStore.subscriptionsLoaded = true;
		feedStore.subscriptionHubTreeLoaded = true;
		vi.spyOn(feedStore, "fetchSubscriptions").mockResolvedValue(true);
		vi.spyOn(feedStore, "fetchSubscriptionHubTree").mockResolvedValue(true);
		const subscribeSpy = vi
			.spyOn(feedStore, "subscribeToChannel")
			.mockImplementation(async (id) => { setSubscribedChannel(id); return true; });

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: true,
					PEmpty: {
						props: ["title"],
						template: '<div class="p-empty">{{ title }}</div>',
					},
				},
			},
		});

		await flushPromises();

		await applyFilterValue(wrapper, "target", "channels");

		const subscribeButton = wrapper.find('[data-test="feed-source-subscribe"]');
		expect(subscribeButton.exists()).toBe(true);
		expect(subscribeButton.text()).toContain("订阅");

		await subscribeButton.trigger("click");
		await flushPromises();

		expect(subscribeSpy).toHaveBeenCalledWith("chan-1");
		expect(wrapper.find('[data-test="feed-source-subscribe"]').text()).toContain(
			"已订阅",
		);
	});

	it("推荐卡片和已打开的来源详情随订阅关系同步，暂停也算已订阅", async () => {
		useAuthStore().isAuthenticated = true;
		const feed = useFeedStore();
		feed.subscriptionsLoaded = true;
		feed.subscriptionHubTreeLoaded = true;
		vi.spyOn(globalThis, "fetch").mockImplementation(async input => new Response(JSON.stringify({
			data: String(input).includes("/feed/recommend/channels")
				? [{ id: "chan-1", title: "频道", source_type: "internal_channel", subscribed: true }]
				: [],
		}), { status: 200 }));
		const wrapper = mount(FeedRecommendedView, {
			global: { stubs: {
				PPageHeader: true, PEmpty: true, PButton: true, PModal: true,
				FeedSourceArticlesSheet: true, FeedArticleSheet: true,
			} },
		});
		try {
			await flushPromises();
			const button = () => wrapper.get('[data-test="feed-source-subscribe"]');
			expect(button().text()).toBe("订阅");
			await wrapper.get('[data-test="channel-card"]').trigger("click");
			await flushPromises();
			const source = () => wrapper.findComponent({ name: "FeedSourceArticlesSheet" }).props("source");
			expect(source().subscribed).toBe(false);
			setSubscribedChannel("chan-1");
			feed.subscriptions[0].is_paused = true;
			await flushPromises();
			expect(button().text()).toBe("已订阅");
			expect(source().subscribed).toBe(true);
			feed.subscriptions = [];
			await flushPromises();
			expect(button().text()).toBe("订阅");
			expect(source().subscribed).toBe(false);
		} finally {
			wrapper.unmount();
		}
	});

	it("redirects unauthenticated visitors to login with source intent and preserved filters", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/themes")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/feed/recommend/articles")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/feed/recommend/channels")) {
				return new Response(
					JSON.stringify({
						data: [
							{
								id: "chan-unauth-1",
								title: "Channel Unauth 1",
								summary: "Summary Channel Unauth 1",
								target_path: "/feed/channel/1",
								source_type: "internal_channel",
							},
						],
					}),
					{ status: 200 },
				);
			}
			return new Response(JSON.stringify({ error: "unexpected" }), {
				status: 404,
			});
		});

		const authStore = useAuthStore();
		authStore.isAuthenticated = false;
		authStore.user = null;
		authStore.token = null;
		routeQuery.category = "news";
		routeQuery.theme = "tech";

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: true,
					PEmpty: true,
				},
			},
		});

		await flushPromises();

		await applyFilterValue(wrapper, "target", "channels");

		const subscribeButton = wrapper.find('[data-test="feed-source-subscribe"]');
		expect(subscribeButton.exists()).toBe(true);
		await subscribeButton.trigger("click");
		await flushPromises();

		expect(routerPush).toHaveBeenCalledWith({
			path: "/login",
			query: {
				redirect: expect.stringContaining("subscribe_source_id=chan-unauth-1"),
			},
		});
		const redirectArg = routerPush.mock.calls[0][0].query.redirect;
		expect(redirectArg).toContain("category=news");
		expect(redirectArg).toContain("theme=tech");
		expect(redirectArg).toContain("subscribe_source_title=Channel+Unauth+1");
	});

	it("restores source articles sheet on login return without auto-submitting until explicit click", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/themes")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/feed/recommend/articles")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/feed/recommend/channels")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/posts?")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			return new Response(JSON.stringify({ error: "unexpected" }), {
				status: 404,
			});
		});

		const authStore = useAuthStore();
		authStore.isAuthenticated = true;
		authStore.user = { uuid: "user-1", username: "user1", email: "user1@example.com", role: "user" } as never;
		authStore.token = "valid-token";
		const feedStore = useFeedStore();
		const subscribeSpy = vi.spyOn(feedStore, "subscribeToChannel").mockResolvedValue(true);
		feedStore.subscriptionsLoaded = true;
		feedStore.subscriptionHubTreeLoaded = true;
		vi.spyOn(feedStore, "fetchSubscriptions").mockResolvedValue();
		vi.spyOn(feedStore, "fetchGroups").mockResolvedValue();
		vi.spyOn(feedStore, "fetchSubscriptionHubTree").mockResolvedValue();

		routeQuery.subscribe_source_id = "chan-return-1";
		routeQuery.subscribe_source_type = "internal_channel";
		routeQuery.subscribe_source_title = "Return Channel";
		routeQuery.category = "news";

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: true,
					PSegmentedControl: segmentedControlStub,
					PButton: true,
					PEmpty: true,
					FeedSourceArticlesSheet: {
						props: ["show", "source", "subscribeBusy"],
						template: `
							<div v-if="show" class="feed-source-articles-sheet-stub" data-test="source-articles-sheet">
								<span data-test="sheet-source-title">{{ source?.title }}</span>
								<button
									data-test="sheet-subscribe-button"
									:disabled="source?.subscribed || subscribeBusy"
									@click="$emit('subscribe')"
								>
									{{ source?.subscribed ? '已订阅' : '订阅' }}
								</button>
							</div>
						`,
					},
					FeedArticleSheet: true,
					PToast: {
						props: ["modelValue", "message", "type"],
						template: '<div v-if="modelValue" class="p-toast">{{ message }}</div>',
					},
				},
			},
		});

		await flushPromises();

		// 1. 验证抽屉自动展开，且来源标题正确
		const sheet = wrapper.find('[data-test="source-articles-sheet"]');
		expect(sheet.exists()).toBe(true);
		expect(wrapper.find('[data-test="sheet-source-title"]').text()).toBe("Return Channel");

		// 2. 验证 router.replace 清理了 subscribe_source_*，但保留了 category
		expect(routerReplace).toHaveBeenCalledWith({
			query: expect.objectContaining({ category: "news" }),
		});
		const lastReplaceQuery = routerReplace.mock.calls[0][0].query;
		expect(lastReplaceQuery.subscribe_source_id).toBeUndefined();
		expect(lastReplaceQuery.subscribe_source_type).toBeUndefined();

		// 3. 验证未自动发出订阅请求
		expect(subscribeSpy).not.toHaveBeenCalled();

		// 4. 用户显式点击抽屉内的订阅按钮
		const subscribeBtn = wrapper.find('[data-test="sheet-subscribe-button"]');
		expect(subscribeBtn.text()).toBe("订阅");
		await subscribeBtn.trigger("click");
		await flushPromises();

		// 5. 验证点击后完成订阅，且给出 Toast 反馈
		expect(subscribeSpy).toHaveBeenCalledWith("chan-return-1");
		expect(wrapper.text()).toContain("已订阅，可继续阅读");
	});

	it("redirects unauthenticated visitors to login with article intent and preserved filters", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/themes") || url.includes("/feed/recommend/articles") || url.includes("/feed/recommend/channels")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			return new Response(JSON.stringify({ data: [] }), { status: 200 });
		});

		const authStore = useAuthStore();
		authStore.token = null;
		authStore.isAuthenticated = false;
		routeQuery.category = "tech";
		routeQuery.theme = "ai";

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: { template: "<header><slot /></header>" },
					PSegmentedControl: segmentedControlStub,
					PButton: buttonStub,
					PEmpty: true,
					FeedArticleSheet: {
						props: ["show", "article"],
						emits: ["require-auth"],
						template: '<div data-test="article-sheet-stub"><button data-test="btn-require-auth" @click="$emit(\'require-auth\', { articleId: \'article-guest-1\', action: \'star\' })">收藏</button></div>',
					},
				},
			},
		});

		await flushPromises();

		const triggerBtn = wrapper.find('[data-test="btn-require-auth"]');
		expect(triggerBtn.exists()).toBe(true);
		await triggerBtn.trigger("click");
		await flushPromises();

		expect(routerPush).toHaveBeenCalledWith({
			path: "/login",
			query: {
				redirect: expect.stringContaining("read_article_id=article-guest-1"),
			},
		});
		const redirectArg = routerPush.mock.calls[0][0].query.redirect;
		expect(redirectArg).toContain("article_action=star");
		expect(redirectArg).toContain("category=tech");
		expect(redirectArg).toContain("theme=ai");
	});

	it("restores article sheet on login return with read_article_id and cleans up one-time query params", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/themes") || url.includes("/feed/recommend/articles") || url.includes("/feed/recommend/channels")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/blog/posts/post-return-1")) {
				return new Response(
					JSON.stringify({
						data: {
							id: "post-return-1",
							title: "回跳恢复测试文章",
							content: "正文内容",
							published_at: "2026-06-28T00:00:00Z",
						},
					}),
					{ status: 200 },
				);
			}
			return new Response(JSON.stringify({ data: [] }), { status: 200 });
		});

		const authStore = useAuthStore();
		authStore.token = "valid-token";
		authStore.isAuthenticated = true;
		routeQuery.read_article_id = "post-return-1";
		routeQuery.article_action = "star";
		routeQuery.category = "tech";

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: { template: "<header><slot /></header>" },
					PSegmentedControl: segmentedControlStub,
					PButton: buttonStub,
					PEmpty: true,
					FeedArticleSheet: {
						props: ["show", "article"],
						template: '<div v-if="show" data-test="restored-article-sheet"><span>{{ article?.post?.title }}</span></div>',
					},
				},
			},
		});

		await flushPromises();

		// 1. 验证文章抽屉已打开且载入了文章数据
		const sheet = wrapper.find('[data-test="restored-article-sheet"]');
		expect(sheet.exists()).toBe(true);
		expect(sheet.text()).toContain("回跳恢复测试文章");

		// 2. 验证 router.replace 清理了 read_article_id 和 article_action，但保留了 category
		expect(routerReplace).toHaveBeenCalledWith({
			query: expect.objectContaining({ category: "tech" }),
		});
		const lastReplaceQuery = routerReplace.mock.calls[0][0].query;
		expect(lastReplaceQuery.read_article_id).toBeUndefined();
		expect(lastReplaceQuery.article_action).toBeUndefined();
	});

	it("uses loaded subscriptions without requesting each channel status", async () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/themes")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/feed/recommend/articles")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/feed/recommend/channels")) {
				return new Response(JSON.stringify({
					data: [{ id: "chan-1", title: "Channel 1", source_type: "internal_channel" }],
				}), { status: 200 });
			}
			return new Response(JSON.stringify({ error: "unexpected request" }), { status: 404 });
		});

		const authStore = useAuthStore();
		authStore.token = "token";
		authStore.isAuthenticated = true;
		const feedStore = useFeedStore();
		feedStore.subscriptions = [{
			id: "subscription-1",
			user_id: "user-1",
			feed_source_id: "source-1",
			feed_source: { id: "source-1", source_type: "internal_channel", source_id: "chan-1", hash: "hash", provider: "internal", hidden: false, created_at: "2026-01-01", updated_at: "2026-01-01" },
			created_at: "2026-01-01",
		}];
		feedStore.subscriptionsLoaded = true;

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: { template: '<header><slot /><slot name="action" /></header>' },
					PSegmentedControl: segmentedControlStub,
					PButton: true,
					PEmpty: { props: ["title"], template: '<div class="p-empty">{{ title }}</div>' },
				},
			},
		});

		await flushPromises();

		expect(fetchSpy.mock.calls.some(([input]) => String(input).includes("/feed/subscribe/channel/chan-1/status"))).toBe(false);
		expect(wrapper.find('[data-test="feed-source-subscribe"]').text()).toContain("已订阅");
	});

	it("does not trigger a second subscribe for already subscribed recommended channels", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/themes")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/feed/recommend/articles")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/feed/recommend/channels")) {
				return new Response(
					JSON.stringify({
						data: [
							{
								id: "chan-1",
								title: "Channel 1",
								summary: "Summary Channel 1",
								target_path: "/feed/channel/1",
							},
						],
					}),
					{ status: 200 },
				);
			}
			return new Response(JSON.stringify({ error: "unexpected" }), {
				status: 404,
			});
		});

		const authStore = useAuthStore();
		authStore.token = "token";
		authStore.isAuthenticated = true;
		const feedStore = useFeedStore();
		setSubscribedChannel("chan-1");
		const subscribeSpy = vi
			.spyOn(feedStore, "subscribeToChannel")
			.mockResolvedValue(true);

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: true,
					PEmpty: {
						props: ["title"],
						template: '<div class="p-empty">{{ title }}</div>',
					},
				},
			},
		});

		await flushPromises();

		await applyFilterValue(wrapper, "target", "channels");

		const subscribeButton = wrapper.find('[data-test="feed-source-subscribe"]');
		expect(subscribeButton.exists()).toBe(true);
		expect(subscribeButton.text()).toContain("已订阅");
		expect(subscribeButton.attributes("disabled")).toBeDefined();

		await subscribeButton.trigger("click");
		await flushPromises();

		expect(subscribeSpy).not.toHaveBeenCalled();
	});

	it("requests random recommendations when selecting the random filter", async () => {
		const fetchSpy = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				const url = String(input);
				if (url.includes("/feed/recommend/themes")) {
					return new Response(JSON.stringify({ data: [] }), { status: 200 });
				}
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			});

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: buttonStub,
					PEmpty: true,
				},
			},
		});

		await flushPromises();
		fetchSpy.mockClear();

		const randomFilter = wrapper
			.findAll(".segmented-option")
			.find((option) => option.text() === "随机");
		expect(randomFilter).toBeDefined();
		await randomFilter!.trigger("click");
		await flushPromises();

		expect(fetchSpy).toHaveBeenCalledWith(
			expect.stringContaining("/api/v1/feed/recommend/articles?mode=random"),
			publicRequestOptions,
		);
		expect(fetchSpy).toHaveBeenCalledWith(
			expect.stringContaining("/api/v1/feed/recommend/channels?mode=random"),
			publicRequestOptions,
		);
	});

	it("mounts and defaults to featured mode and fetches recommendations", async () => {
		const fetchSpy = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				const url = String(input);
				if (url.includes("/feed/recommend/themes")) {
					return new Response(
						JSON.stringify({
							data: [{ id: "ai", label: "AI", description: "AI 主题" }],
						}),
						{ status: 200 },
					);
				}
				if (url.includes("/feed/recommend/articles")) {
					return new Response(
						JSON.stringify({
							data: [
								{
									id: "art-1",
									title: "Article 1",
									summary: "Summary 1",
									target_path: "/feed/item/1",
								},
							],
						}),
						{ status: 200 },
					);
				}
				if (url.includes("/feed/recommend/channels")) {
					return new Response(
						JSON.stringify({
							data: [
								{
									id: "chan-1",
									title: "Channel 1",
									summary: "Summary Channel 1",
									description: "关注模型、工具、应用与研究动态",
									update_frequency_label: "每周多次",
									bookmark_count: 1200,
									read_count: 8400,
									recent_items: [
										{ id: "preview-1", title: "Recent item 1" },
										{ id: "preview-2", title: "Recent item 2" },
									],
									target_path: "/feed/channel/1",
								},
							],
						}),
						{ status: 200 },
					);
				}
				return new Response(JSON.stringify({ error: "unexpected" }), {
					status: 404,
				});
			});

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: {
						props: ["label"],
						template:
							'<button class="p-button" @click="$emit(\'click\')">{{ label }}</button>',
					},
					PEmpty: {
						props: ["title"],
						template: '<div class="p-empty">{{ title }}</div>',
					},
				},
			},
		});

		await flushPromises();

		expect(fetchSpy).toHaveBeenCalledWith(
			expect.stringContaining("/api/v1/feed/recommend/themes?category=all"),
			publicRequestOptions,
		);
		expect(fetchSpy).toHaveBeenCalledWith(
			expect.stringContaining("/api/v1/feed/recommend/articles?mode=featured"),
			publicRequestOptions,
		);
		expect(fetchSpy).toHaveBeenCalledWith(
			expect.stringContaining("/api/v1/feed/recommend/channels?mode=featured"),
			publicRequestOptions,
		);

		expect(wrapper.text()).toContain("Article 1");
		expect(wrapper.text()).toContain("Channel 1");
	});

	it("deduplicates repeated external article recommendations before rendering", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/themes")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/feed/recommend/articles")) {
				return new Response(
					JSON.stringify({
						data: [
							{
								id: "external-primary",
								title: "同一篇外部文章",
								summary: "同一份摘要",
								image_url: "https://cdn.example.com/article-cover.jpg",
								last_published_at: "2026-08-29T00:00:00Z",
								source_title: "机核",
								source_type: "external_rss",
								target_path: "/feed/item/external-primary",
							},
							{
								id: "external-mirror",
								title: "同一篇外部文章",
								summary: "同一份摘要",
								image_url: "https://cdn.example.com/article-cover.jpg",
								last_published_at: "2026-08-29T00:00:00Z",
								source_title: "机核",
								source_type: "external_rss",
								target_path: "/feed/item/external-mirror",
							},
						],
						meta: { total: 2 },
					}),
					{ status: 200 },
				);
			}
			return new Response(JSON.stringify({ data: [] }), { status: 200 });
		});

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: buttonStub,
					PEmpty: true,
				},
			},
		});

		await flushPromises();

		expect(wrapper.vm.articles).toHaveLength(1);
		expect(wrapper.vm.totalArticles).toBe(1);
	});

	it("keeps the subscribed channel when legacy recommendations include a mirrored RSS source", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/themes")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/feed/recommend/articles")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/feed/recommend/channels")) {
				return new Response(
					JSON.stringify({
						data: [
							{
								id: "channel-mikan",
								title: "机核",
								source_type: "internal_channel",
								source_category: "blog",
								target_path: "/channels/mikan",
								recent_items: [
									{ id: "post-1", title: "相同的第一篇内容" },
									{ id: "post-2", title: "相同的第二篇内容" },
								],
							},
							{
								id: "rss-mikan",
								title: "机核",
								source_type: "external_rss",
								source_category: "blog",
								source_id: "rss-mikan",
								rss_url: "https://example.com/mikan.xml",
								target_path: "/feed/sources?source_id=rss-mikan",
								recent_items: [
									{ id: "rss-item-1", title: "相同的第一篇内容" },
									{ id: "rss-item-2", title: "相同的第二篇内容" },
								],
							},
						],
						meta: { total: 2 },
					}),
					{ status: 200 },
				);
			}
			return new Response(JSON.stringify({ data: [] }), { status: 200 });
		});

		const authStore = useAuthStore();
		authStore.token = "token";
		authStore.isAuthenticated = true;
		const feedStore = useFeedStore();
		setSubscribedChannel("channel-mikan");

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: buttonStub,
					PEmpty: true,
				},
			},
		});

		await flushPromises();

		expect(wrapper.vm.channels).toHaveLength(1);
		expect(wrapper.vm.channels[0]).toMatchObject({
			id: "channel-mikan",
			subscribed: true,
		});
		expect(wrapper.vm.totalChannels).toBe(1);
	});

	it("shows error state when fetching fails", async () => {
		vi
			.spyOn(globalThis, "fetch")
			.mockResolvedValue(new Response(null, { status: 500 }));

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: true,
					PButton: true,
					PEmpty: true,
				},
			},
		});

		await flushPromises();
		expect(wrapper.text()).toContain("文章推荐加载失败");
		expect(wrapper.text()).toContain("频道推荐加载失败");
	});

	it("renders a compact discovery toolbar with a single filter entry", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/themes")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/feed/recommend/articles")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/feed/recommend/channels")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			return new Response(JSON.stringify({ error: "unexpected" }), {
				status: 404,
			});
		});

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: true,
					PEmpty: true,
				},
			},
		});

		await flushPromises();

		const topToolbar = wrapper.find(".discovery-top-toolbar");
		expect(topToolbar.exists()).toBe(true);
		const pillsBar = wrapper.find(".discovery-pills-bar");
		expect(pillsBar.exists()).toBe(true);
		expect(pillsBar.findAll(".topic-pill").length).toBeGreaterThan(0);
	});

	it("restores route query and requests themes and recommendations with category and theme", async () => {
		routeQuery.mode = "featured";
		routeQuery.target = "channels";
		routeQuery.category = "blog";
		routeQuery.theme = "ai";

		const fetchSpy = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				const url = String(input);
				if (url.includes("/feed/recommend/themes")) {
					return new Response(
						JSON.stringify({
							data: [{ id: "ai", label: "AI", description: "AI 主题" }],
						}),
						{ status: 200 },
					);
				}
				if (url.includes("/feed/recommend/channels")) {
					return new Response(
						JSON.stringify({
							data: [
								{
									id: "chan-ai-1",
									title: "AI Channel",
									summary: "AI Channel Summary",
									content_type: "blog",
									target_path: "/feed/channel/ai",
								},
							],
						}),
						{ status: 200 },
					);
				}
				if (url.includes("/feed/recommend/articles")) {
					return new Response(JSON.stringify({ data: [] }), { status: 200 });
				}
				return new Response(JSON.stringify({ error: "unexpected" }), {
					status: 404,
				});
			});

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: true,
					PEmpty: true,
				},
			},
		});

		await flushPromises();

		expect(fetchSpy).toHaveBeenCalledWith(
			expect.stringContaining("/api/v1/feed/recommend/themes?category=blog"),
			publicRequestOptions,
		);
		expect(fetchSpy).toHaveBeenCalledWith(
			expect.stringContaining("/api/v1/feed/recommend/channels?mode=featured"),
			publicRequestOptions,
		);
		expect(fetchSpy).toHaveBeenCalledWith(
			expect.stringContaining(
				"/api/v1/feed/recommend/channels?mode=featured&page=1&page_size=20&category=blog&theme=ai",
			),
			publicRequestOptions,
		);
		expect(wrapper.text()).toContain("AI Channel");
	});

	it("resets theme to all and refreshes themes when category changes", async () => {
		const fetchSpy = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				const url = String(input);
				if (url.includes("/feed/recommend/themes?category=all")) {
					return new Response(
						JSON.stringify({
							data: [{ id: "general", label: "综合", description: "综合主题" }],
						}),
						{ status: 200 },
					);
				}
				if (url.includes("/feed/recommend/themes?category=blog")) {
					return new Response(
						JSON.stringify({
							data: [{ id: "ai", label: "AI", description: "AI 主题" }],
						}),
						{ status: 200 },
					);
				}
				if (url.includes("/feed/recommend/articles")) {
					return new Response(
						JSON.stringify({
							data: [
								{
									id: "art-1",
									title: "Article 1",
									content_type: "blog",
									target_path: "/feed/item/1",
								},
							],
						}),
						{ status: 200 },
					);
				}
				if (url.includes("/feed/recommend/channels")) {
					return new Response(JSON.stringify({ data: [] }), { status: 200 });
				}
				return new Response(JSON.stringify({ error: "unexpected" }), {
					status: 404,
				});
			});

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: true,
					PEmpty: true,
				},
			},
		});

		await flushPromises();

		await applyFilterValue(wrapper, "theme", "ai");
		await applyFilterValue(wrapper, "category", "news");

		expect(fetchSpy).toHaveBeenCalledWith(
			expect.stringContaining("/api/v1/feed/recommend/themes?category=news"),
			publicRequestOptions,
		);
		expect(routerReplace).toHaveBeenLastCalledWith(
			expect.objectContaining({
				query: expect.objectContaining({ theme: "all", category: "news" }),
			}),
		);
	});

	it("changes mode and refetches on tab click", async () => {
		const fetchSpy = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				const url = String(input);
				const mode = url.includes("mode=random") ? "random" : "featured";
				return new Response(
					JSON.stringify({
						data: [
							{
								id: `art-${mode}`,
								title: `Article ${mode}`,
								target_path: `/feed/item/${mode}`,
							},
						],
					}),
					{ status: 200 },
				);
			});

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: true,
					PEmpty: true,
				},
			},
		});

		await flushPromises();
		expect(wrapper.text()).toContain("Article featured");

		await applyFilterValue(wrapper, "mode", "random");

		expect(fetchSpy).toHaveBeenCalledWith(
			expect.stringContaining("/api/v1/feed/recommend/articles?mode=random"),
			publicRequestOptions,
		);
		expect(wrapper.text()).toContain("Article random");
	});

	it("opens subscription modal when clicking add button", async () => {
		const authStore = useAuthStore();
		authStore.isAuthenticated = true;

		vi
			.spyOn(globalThis, "fetch")
			.mockResolvedValue(
				new Response(JSON.stringify({ data: [] }), { status: 200 }),
			);

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: true,
					PButton: {
						props: ["label"],
						template:
							'<button class="p-button" data-test="open-discovery-add-subscription">{{ label }}</button>',
					},
					PEmpty: true,
				},
			},
		});

		await flushPromises();
		const addBtn = wrapper.find('[data-test="open-discovery-add-subscription"]');
		expect(addBtn.exists()).toBe(true);
		expect(addBtn.text()).toBe("添加订阅");
		await addBtn.trigger("click");
		await flushPromises();
		expect(
			wrapper.findComponent({ name: "SubscriptionAddSheet" }).props("show"),
		).toBe(true);
	});

	it("navigates to target path when clicking an item card", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/themes")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/feed/recommend/articles")) {
				return new Response(
					JSON.stringify({
						data: [
							{
								id: "art-1",
								title: "Article One",
								target_path: "/posts/post/art-1",
							},
						],
					}),
					{ status: 200 },
				);
			}
			return new Response(JSON.stringify({ data: [] }), { status: 200 });
		});

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: true,
					PButton: true,
					PEmpty: true,
				},
			},
		});

		await flushPromises();
		const card = wrapper.find(".p-entry");
		await card.trigger("click");
		expect(routerPush).toHaveBeenCalledWith("/posts/post/art-1");
	});

	it("loads external recommendations through their item detail route", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/themes")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/feed/recommend/articles")) {
				return new Response(
					JSON.stringify({
						data: [
							{
								id: "external-article",
								title: "External article",
								target_path: "/feed/item/external-article",
								source_type: "external_rss",
							},
						],
					}),
					{ status: 200 },
				);
			}
			return new Response(JSON.stringify({ data: [] }), { status: 200 });
		});

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: true,
					PButton: true,
					PEmpty: true,
				},
			},
		});

		await flushPromises();
		await wrapper.find(".p-entry").trigger("click");
		expect(routerPush).toHaveBeenCalledWith("/feed/item/external-article");
	});

	it("keeps article recommendations visible when the third-row type filter matches article content", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/articles")) {
				return new Response(
					JSON.stringify({
						data: [
							{
								id: "art-blog-1",
								title: "深入理解 SwiftUI 状态同步",
								summary: "这是一篇博客文章，讲状态和视图刷新。",
								target_path: "/posts/post/art-blog-1",
							},
						],
					}),
					{ status: 200 },
				);
			}
			if (url.includes("/feed/recommend/channels")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			return new Response(JSON.stringify({ error: "unexpected" }), {
				status: 404,
			});
		});

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: true,
					PEmpty: {
						props: ["title"],
						template: '<div class="p-empty">{{ title }}</div>',
					},
				},
			},
		});

		await flushPromises();
		expect(wrapper.text()).toContain("深入理解 SwiftUI 状态同步");

		await applyFilterValue(wrapper, "category", "blog");

		expect(wrapper.text()).toContain("深入理解 SwiftUI 状态同步");
		expect(wrapper.text()).not.toContain("当前没有推荐文章");
	});

	it("shows a mixed overview that renders article and channel recommendations together", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/articles")) {
				return new Response(
					JSON.stringify({
						data: [
							{
								id: "art-mixed-1",
								title: "Article Mixed",
								summary: "Summary Mixed",
								target_path: "/feed/item/art-mixed-1",
							},
						],
					}),
					{ status: 200 },
				);
			}
			if (url.includes("/feed/recommend/channels")) {
				return new Response(
					JSON.stringify({
						data: [
							{
								id: "chan-mixed-1",
								title: "Channel Mixed",
								summary: "Channel Summary Mixed",
								target_path: "/feed/channel/chan-mixed-1",
							},
						],
					}),
					{ status: 200 },
				);
			}
			return new Response(JSON.stringify({ error: "unexpected" }), {
				status: 404,
			});
		});

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: true,
					PEmpty: {
						props: ["title"],
						template: '<div class="p-empty">{{ title }}</div>',
					},
				},
			},
		});

		await flushPromises();

		await applyFilterValue(wrapper, "target", "mixed");

		expect(wrapper.text()).toContain("Article Mixed");
		expect(wrapper.text()).toContain("Channel Mixed");
	});

	it("does not classify plain articles as videos only because the title contains video keywords", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/themes")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			if (url.includes("/feed/recommend/articles")) {
				if (url.includes("category=video")) {
					return new Response(JSON.stringify({ data: [] }), { status: 200 });
				}
				return new Response(
					JSON.stringify({
						data: [
							{
								id: "art-video-keyword-1",
								title: "Video encoding 深入笔记",
								summary: "这是一篇纯文章，不是视频条目。",
								content_type: "blog",
								target_path: "/posts/post/art-video-keyword-1",
							},
						],
					}),
					{ status: 200 },
				);
			}
			if (url.includes("/feed/recommend/channels")) {
				if (url.includes("category=video")) {
					return new Response(JSON.stringify({ data: [] }), { status: 200 });
				}
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			return new Response(JSON.stringify({ error: "unexpected" }), {
				status: 404,
			});
		});

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: true,
					PEmpty: {
						props: ["title"],
						template: '<div class="p-empty">{{ title }}</div>',
					},
				},
			},
		});

		await flushPromises();
		expect(wrapper.text()).toContain("Video encoding 深入笔记");

		await applyFilterValue(wrapper, "category", "video");

		expect(wrapper.text()).not.toContain("Video encoding 深入笔记");
		expect(wrapper.text()).toContain("暂无推荐文章");
	});

	it("changes recommendation batches without rendering pagination and resets to page 1 when filters change", async () => {
		const fetchSpy = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				const url = String(input);
				return new Response(
					JSON.stringify({
						data: [
							{
								id: url.includes("page=2") ? "art-page-2" : "art-page-1",
								title: url.includes("page=2") ? "Article Page 2" : "Article Page 1",
								content_type: "blog",
								target_path: "/feed/item/example",
							},
						],
						meta: {
							page: url.includes("page=2") ? 2 : 1,
							page_size: 20,
							total: 40,
							has_more: !url.includes("page=2"),
						},
					}),
					{ status: 200 },
				);
			});

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PButton: {
						props: ["label"],
						template:
							'<button data-test="feed-recommend-refresh" @click="$emit(\'click\')">{{ label }}</button>',
					},
					PEmpty: true,
					PContentCard: {
						props: ["title", "summary"],
						template: '<article class="p-entry">{{ title }} {{ summary }}</article>',
					},
					PBadge: true,
					PClip: true,
				},
			},
		});

		await flushPromises();

		expect(fetchSpy).toHaveBeenCalledWith(
			expect.stringContaining(
				"/api/v1/feed/recommend/articles?mode=featured&page=1&page_size=20",
			),
			publicRequestOptions,
		);
		expect(wrapper.text()).toContain("Article Page 1");

		expect(wrapper.find(".feed-pagination").exists()).toBe(false);
		await wrapper.get('[data-test="feed-recommend-refresh"]').trigger("click");
		await flushPromises();

		expect(fetchSpy).toHaveBeenCalledWith(
			expect.stringContaining(
				"/api/v1/feed/recommend/articles?mode=featured&page=2&page_size=20",
			),
			publicRequestOptions,
		);

		await applyFilterValue(wrapper, "mode", "featured");

		expect(fetchSpy).toHaveBeenCalledWith(
			expect.stringContaining(
				"/api/v1/feed/recommend/articles?mode=featured&page=1&page_size=20",
			),
			publicRequestOptions,
		);
	});

	it("renders article recommendation cards without the channel two-column grid layout", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/articles")) {
				return new Response(
					JSON.stringify({
						data: [
							{
								id: "art-layout-1",
								title: "Getty Images 宣布新计划",
								summary: "用于验证文章推荐卡片不再复用频道双列布局。",
								avatar_url: "https://example.com/recommendation-avatar.jpg",
								source_title: "推荐来源",
								target_path: "/feed/item/art-layout-1",
							},
						],
					}),
					{ status: 200 },
				);
			}
			if (url.includes("/feed/recommend/channels")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			return new Response(JSON.stringify({ error: "unexpected" }), {
				status: 404,
			});
		});

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: true,
					PButton: true,
					PEmpty: true,
				},
			},
		});

		await flushPromises();

		const entry = wrapper.find(".p-entry");
		expect(entry.exists()).toBe(true);
		expect(
			wrapper.get('[data-test="feed-article-avatar"] img').attributes("src"),
		).toBe("https://example.com/recommendation-avatar.jpg");
	});

	it("prefers the source avatar over an article image", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/articles")) {
				return new Response(
					JSON.stringify({
						data: [
							{
								id: "art-source-avatar-1",
								title: "Source avatar wins",
								summary: "The source image must identify every article from the same feed.",
								source_image_url: "https://example.com/source-avatar.jpg",
								image_url: "https://example.com/article-image.jpg",
								source_title: "统一来源",
								target_path: "/feed/item/art-source-avatar-1",
							},
						],
					}),
					{ status: 200 },
				);
			}
			if (url.includes("/feed/recommend/channels")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			return new Response(JSON.stringify({ error: "unexpected" }), {
				status: 404,
			});
		});

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: true,
					PButton: true,
					PEmpty: true,
				},
			},
		});

		await flushPromises();

		expect(
			wrapper.get('[data-test="feed-article-avatar"] img').attributes("src"),
		).toBe("https://example.com/source-avatar.jpg");
	});

	it("uses the source favicon when no source image is available", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/articles")) {
				return new Response(
					JSON.stringify({
						data: [
							{
								id: "art-source-favicon-1",
								title: "Source favicon fallback",
								source_title: "无封面来源",
								rss_url: "https://example.com/feed.xml",
								target_path: "/feed/item/art-source-favicon-1",
							},
						],
					}),
					{ status: 200 },
				);
			}
			if (url.includes("/feed/recommend/channels")) {
				return new Response(JSON.stringify({ data: [] }), { status: 200 });
			}
			return new Response(JSON.stringify({ error: "unexpected" }), {
				status: 404,
			});
		});

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: true,
					PButton: true,
					PEmpty: true,
				},
			},
		});

		await flushPromises();

		expect(
			wrapper.get('[data-test="feed-article-avatar"] img').attributes("src"),
		).toBe("https://example.com/favicon.ico");
	});

	it("renders channel recommendation heat labels and avatar fallback", async () => {
		const fetchSpy = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				const url = String(input);
				if (url.includes("/feed/recommend/themes")) {
					return new Response(JSON.stringify({ data: [] }), { status: 200 });
				}
				if (url.includes("/feed/recommend/articles")) {
					return new Response(JSON.stringify({ data: [] }), { status: 200 });
				}
				if (url.includes("/feed/recommend/channels")) {
					return new Response(
						JSON.stringify({
							data: [
								{
									id: "chan-visual-1",
									title: "少数派",
									summary: "有图片的频道",
									description: "关注模型、工具、应用与研究动态",
									update_frequency_label: "每周多次",
									bookmark_count: 1200,
									read_count: 8400,
									recent_items: [
										{
											id: "recent-1",
											title: "OpenAI o3 之后，agent 设计空间怎么变了",
										},
										{ id: "recent-2", title: "Claude Code 工作流拆解" },
									],
									image_url: "https://example.com/channel-cover.jpg",
									target_path: "/channels/chan-visual-1",
									score_label: "热度 94",
								},
								{
									id: "chan-visual-2",
									title: "Next Blog",
									summary: "没有图片时显示头像回退",
									description: "关注独立写作、产品观察与持续输出",
									update_frequency_label: "偶尔更新",
									bookmark_count: 540,
									read_count: 3200,
									recent_items: [
										{ id: "recent-3", title: "为什么越来越多团队重写检索层" },
									],
									target_path: "/channels/chan-visual-2",
									score_label: "热度 81",
								},
							],
						}),
						{ status: 200 },
					);
				}
				if (url.includes("/feed/sources/") || url.includes("/blog/posts")) {
					return new Response(
						JSON.stringify({
							data: [
								{
									id: "post-visual-1",
									title: "频道文章",
									content: "频道文章正文",
									created_at: "2026-06-20T08:30:00Z",
								},
							],
							meta: { total: 1 },
						}),
						{ status: 200 },
					);
				}
				return new Response(JSON.stringify({ error: "unexpected" }), {
					status: 404,
				});
			});

		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: {
						template: '<header><slot /><slot name="action" /></header>',
					},
					PSegmentedControl: segmentedControlStub,
					PButton: true,
					PEmpty: true,
				},
			},
		});

		await flushPromises();

		await applyFilterValue(wrapper, "target", "channels");

		expect(wrapper.text()).toContain("少数派");
		expect(wrapper.text()).toContain("Next Blog");
		expect(wrapper.text()).toContain("每周多次");
		expect(wrapper.text()).toContain("OpenAI o3 之后，agent 设计空间怎么变了");

		const channelCards = wrapper.findAll('[data-test="channel-card"]');
		expect(channelCards).toHaveLength(2);

		expect(
			channelCards[0].find(".feed-source-card__avatar-image").attributes("src"),
		).toBe("https://example.com/channel-cover.jpg");
		expect(channelCards[1].get('[data-test="feed-source-avatar"]').text()).toBe(
			"N",
		);

		await channelCards[0].trigger("click");
		await flushPromises();
		expect(fetchSpy).toHaveBeenCalledWith(
			expect.stringContaining("/api/v1/blog/posts?"),
			expect.anything(),
		);
	});

	it("batch-subscribes the visible sources and offers the personal feed", async () => {
		const authStore = useAuthStore();
		authStore.isAuthenticated = true;
		authStore.token = "token";
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes("/feed/recommend/channels")) {
				return new Response(JSON.stringify({
					data: [
						{ id: "rss-1", title: "外部源", source_type: "external_rss", source_id: "rss-1", rss_url: "https://example.com/feed.xml", target_path: "/feed", subscribed: false },
						{ id: "rss-2", title: "已订阅源", source_type: "external_rss", source_id: "rss-2", target_path: "/feed", subscribed: true },
					],
					meta: { total: 2 },
				}), { status: 200 });
			}
			if (url.includes("/feed/sources/batch-subscribe")) {
				return new Response(JSON.stringify({ data: { created: 1, created_ids: ["rss-1"], reused_ids: [], missing_ids: [] } }), { status: 200 });
			}
			if (url.includes("/feed/subscription-hub/tree")) {
				return new Response(JSON.stringify({ data: { types: [] } }), { status: 200 });
			}
			if (url.endsWith("/feed/subscriptions")) {
				return new Response(JSON.stringify({ data: [{ id: "sub-2", feed_source_id: "rss-2" }] }), { status: 200 });
			}
			return new Response(JSON.stringify({ data: [] }), { status: 200 });
		});
		const wrapper = mount(FeedRecommendedView, {
			global: {
				stubs: {
					PPageHeader: { template: "<header />" },
					PSegmentedControl: segmentedControlStub,
					PButton: buttonStub,
					PEmpty: true,
					PModal: true,
					PToast: { props: ["message"], template: '<p data-test="toast">{{ message }}</p>' },
				},
			},
		});
		await flushPromises();
		await wrapper.get('[data-test="feed-explore-batch-subscribe"]').trigger("click");
		await flushPromises();
		expect(wrapper.get('[data-test="feed-explore-next"]').text()).toContain("已订阅 1 个来源");
		await wrapper.get('[data-test="feed-explore-open-feed"]').trigger("click");
		expect(routerPush).toHaveBeenCalledWith("/feed");
		const batchCall = vi.mocked(globalThis.fetch).mock.calls.find(([input]) => String(input).includes("/feed/sources/batch-subscribe"));
		expect(batchCall).toBeTruthy();
		expect(String(batchCall?.[1]?.body)).toContain("rss-1");
		expect(String(batchCall?.[1]?.body)).not.toContain("rss-2");
	});

	it("keeps language selector unclipped and discovery entries aligned with standard content-stream rows", () => {
		const cssSource = readFileSync(
			resolve(__dirname, "../../../../src/views/feed/feedRecommended.css"),
			"utf8",
		);
		expect(cssSource).not.toContain("width: 5rem;");
		expect(cssSource).toContain("min-width: 6.25rem;");
		expect(cssSource).not.toContain(".feed-timeline-box :deep(.content-stream-entry)");
		expect(cssSource).not.toContain("::before {\n  display: none !important;");
		expect(cssSource).not.toContain(".channels-stack :deep(.feed-source-card) {\n  border: none !important;");
	});
});
