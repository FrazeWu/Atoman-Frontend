import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it, vi, beforeEach } from "vitest";

const apiRequestResult = vi.hoisted(() => vi.fn());

vi.mock("@/api/client", () => ({ apiRequestResult }));
vi.mock("@/composables/useApi", () => ({ useApi: () => ({ url: "/api/v1" }) }));
vi.mock("@/stores/auth", () => ({
	useAuthStore: () => ({ isAuthenticated: true, token: "summary-token" }),
}));

// @ts-expect-error Isolated TypeScript diagnostics do not load the Vue SFC module resolver.
import FeedItemSummary from "@/components/feed/FeedItemSummary.vue";

const summaryBody = {
	data: {
		kind: "short",
		variant: "rss",
		paragraph_count: 5,
		points: [{ text: "文章讲了一件事", paragraph_ids: [2, 4] }],
	},
};

function mountSummary(paragraphCount = 5, variant = "rss") {
	return mount(FeedItemSummary, {
		props: { itemId: "item-1", variant, paragraphCount },
		global: { stubs: { PButton: { template: "<button v-bind=\"$attrs\"><slot />{{ $attrs.label }}</button>" } } },
	});
}

describe("FeedItemSummary", () => {
	beforeEach(() => apiRequestResult.mockReset());

	it("loads an existing summary when opened and emits cited paragraph ids", async () => {
		apiRequestResult.mockResolvedValue({ ok: true, status: 200, data: summaryBody });
		const wrapper = mountSummary();

		await wrapper.get('[data-test="feed-summary-toggle"]').trigger("click");
		await flushPromises();

		expect(apiRequestResult).toHaveBeenCalledWith(
			"/api/v1/feed/items/item-1/summary?kind=short",
			expect.objectContaining({ method: "GET" }),
		);
		expect(wrapper.get('[data-test="feed-summary-points"]').text()).toContain("文章讲了一件事");
		const cites = wrapper.findAll('[data-test="feed-summary-cite"]');
		expect(cites.map((cite) => cite.text())).toEqual(["[2]", "[4]"]);

		await cites[0].trigger("click");
		expect(wrapper.emitted("cite")?.[0]).toEqual([[2, 4]]);
	});

	it("generates a summary on demand when none exists", async () => {
		apiRequestResult
			.mockResolvedValueOnce({ ok: false, status: 404, data: {} })
			.mockResolvedValueOnce({ ok: true, status: 200, data: summaryBody });
		const wrapper = mountSummary();

		await wrapper.get('[data-test="feed-summary-toggle"]').trigger("click");
		await flushPromises();
		await wrapper.get('[data-test="feed-summary-generate"]').trigger("click");
		await flushPromises();

		expect(apiRequestResult).toHaveBeenLastCalledWith(
			"/api/v1/feed/items/item-1/summary?kind=short",
			expect.objectContaining({ method: "POST" }),
		);
		expect(wrapper.find('[data-test="feed-summary-points"]').exists()).toBe(true);
	});

	it("hides citation markers when the paragraph numbering does not match the shown body", async () => {
		apiRequestResult.mockResolvedValue({ ok: true, status: 200, data: summaryBody });
		const wrapper = mountSummary(7);

		await wrapper.get('[data-test="feed-summary-toggle"]').trigger("click");
		await flushPromises();

		expect(wrapper.get('[data-test="feed-summary-points"]').text()).toContain("文章讲了一件事");
		expect(wrapper.find('[data-test="feed-summary-cite"]').exists()).toBe(false);
	});

	it("shows plain-language messages for limits and unavailable service", async () => {
		apiRequestResult.mockResolvedValueOnce({ ok: false, status: 503, data: {} });
		const wrapper = mountSummary();

		await wrapper.get('[data-test="feed-summary-toggle"]').trigger("click");
		await flushPromises();

		expect(wrapper.get('[data-test="feed-summary-message"]').text()).toBe("暂时无法生成摘要");
	});
});
