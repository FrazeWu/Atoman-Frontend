import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref } from "vue";

const loadFeedItemProgress = vi.hoisted(() => vi.fn());
const saveFeedItemProgress = vi.hoisted(() => vi.fn());

vi.mock("@/api/feed/progress", () => ({ loadFeedItemProgress, saveFeedItemProgress }));
vi.mock("@/composables/useApi", () => ({ useApi: () => ({ url: "/api/v1" }) }));
vi.mock("@/stores/auth", () => ({
	useAuthStore: () => ({ isAuthenticated: true, token: "progress-token" }),
}));

import {
	readingProgressOf,
	useFeedReadingProgress,
} from "@/composables/useFeedReadingProgress";

// 正文高 2000，视口高 800；top 是正文相对视口顶部的位置。
let articleTop = 0;

function mountReader(itemId = "item-1") {
	const Harness = defineComponent({
		setup() {
			const root = ref<HTMLElement | null>(null);
			useFeedReadingProgress(root, ref(itemId));
			return () => h("article", { ref: root });
		},
	});
	const wrapper = mount(Harness, { attachTo: document.body });
	vi.spyOn(wrapper.element, "getBoundingClientRect").mockImplementation(
		() => ({ top: articleTop, height: 2000, bottom: articleTop + 2000 }) as DOMRect,
	);
	return wrapper;
}

describe("readingProgressOf", () => {
	it("returns the scrolled fraction of the article body", () => {
		Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
		const element = document.createElement("div");
		vi.spyOn(element, "getBoundingClientRect").mockReturnValue({ top: -600, height: 2000 } as DOMRect);
		expect(readingProgressOf(element, window)).toBeCloseTo(0.5);

		vi.spyOn(element, "getBoundingClientRect").mockReturnValue({ top: 0, height: 600 } as DOMRect);
		expect(readingProgressOf(element, window)).toBeNull();
	});
});

describe("useFeedReadingProgress", () => {
	beforeEach(() => {
		setActivePinia(createPinia());
		vi.useFakeTimers();
		loadFeedItemProgress.mockReset().mockResolvedValue(null);
		saveFeedItemProgress.mockReset().mockResolvedValue(true);
		Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
		window.scrollBy = vi.fn() as unknown as typeof window.scrollBy;
		articleTop = 0;
	});
	afterEach(() => {
		vi.useRealTimers();
		document.body.innerHTML = "";
	});

	it("restores the position synced from another device", async () => {
		loadFeedItemProgress.mockResolvedValue(0.5);
		mountReader();
		await flushPromises();
		await vi.advanceTimersByTimeAsync(400);

		// 目标：视口顶部位于正文 50% 处，即正文顶部在 -600；当前在 0，需要向下滚 600。
		expect(window.scrollBy).toHaveBeenCalledWith({ top: 600 });
		expect(saveFeedItemProgress).not.toHaveBeenCalled();
	});

	it("reports progress at most every 10 seconds while scrolling", async () => {
		const wrapper = mountReader();
		await flushPromises();
		await vi.advanceTimersByTimeAsync(400);

		articleTop = -360; // 360 / 1200 = 0.3
		window.dispatchEvent(new Event("scroll"));
		window.dispatchEvent(new Event("scroll"));
		expect(saveFeedItemProgress).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(10_000);

		expect(saveFeedItemProgress).toHaveBeenCalledTimes(1);
		expect(saveFeedItemProgress).toHaveBeenCalledWith("/api/v1", "item-1", expect.closeTo(0.3, 2), "progress-token");
		wrapper.unmount();
	});

	it("reports the final position when the reader closes", async () => {
		const wrapper = mountReader();
		await flushPromises();
		await vi.advanceTimersByTimeAsync(400);

		articleTop = -720; // 0.6
		window.dispatchEvent(new Event("scroll"));
		wrapper.unmount();

		expect(saveFeedItemProgress).toHaveBeenCalledTimes(1);
		expect(saveFeedItemProgress).toHaveBeenCalledWith("/api/v1", "item-1", expect.closeTo(0.6, 2), "progress-token");
	});

	it("tracks the sheet scroller even when the body was still loading at open", async () => {
		// 打开时正文还没加载，容器高度不足以滚动；之后正文到位，滚动发生在容器上。
		const scroller = document.createElement("div");
		scroller.style.overflowY = "auto";
		document.body.appendChild(scroller);
		vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue({ top: 0, height: 800 } as DOMRect);
		const Harness = defineComponent({
			setup() {
				const root = ref<HTMLElement | null>(null);
				useFeedReadingProgress(root, ref("item-2"));
				return () => h("article", { ref: root });
			},
		});
		const wrapper = mount(Harness, { attachTo: scroller });
		vi.spyOn(wrapper.element, "getBoundingClientRect").mockImplementation(
			() => ({ top: articleTop, height: 2000, bottom: articleTop + 2000 }) as DOMRect,
		);
		await flushPromises();
		await vi.advanceTimersByTimeAsync(400);

		articleTop = -600; // 600 / 1200 = 0.5
		scroller.dispatchEvent(new Event("scroll"));
		await vi.advanceTimersByTimeAsync(10_000);

		expect(saveFeedItemProgress).toHaveBeenCalledWith("/api/v1", "item-2", expect.closeTo(0.5, 2), "progress-token");
		wrapper.unmount();
	});

	it("does not overwrite synced progress when closed before restoring", async () => {
		loadFeedItemProgress.mockResolvedValue(0.7);
		const wrapper = mountReader();
		await flushPromises();
		wrapper.unmount();

		expect(saveFeedItemProgress).not.toHaveBeenCalled();
	});
});
