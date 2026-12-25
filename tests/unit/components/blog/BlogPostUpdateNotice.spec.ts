import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import BlogPostUpdateNotice from "@/components/blog/BlogPostUpdateNotice.vue";

describe("BlogPostUpdateNotice", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-12-25T12:00:00Z"));
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("renders same-day update copy by default", () => {
		const wrapper = mount(BlogPostUpdateNotice, {
			props: { updatedAt: "2026-12-25T02:00:00Z" },
		});

		expect(wrapper.get('[role="note"]').text()).toContain("今日更新，请注意信息有效性。");
	});

	it("renders days when elapsed time is less than one week", () => {
		const wrapper = mount(BlogPostUpdateNotice, {
			props: { updatedAt: "2026-12-20T00:00:00Z" },
		});

		expect(wrapper.get('[role="note"]').text()).toContain(
			"距今已过去 5 天，请注意信息有效性。",
		);
	});

	it("switches to weeks starting at one week", () => {
		const oneWeek = mount(BlogPostUpdateNotice, {
			props: { updatedAt: "2026-12-18T12:00:00Z" },
		});
		expect(oneWeek.get('[role="note"]').text()).toContain(
			"距今已过去 1 周，请注意信息有效性。",
		);

		const twelveWeeks = mount(BlogPostUpdateNotice, {
			props: { updatedAt: "2026-10-02T12:00:00Z" },
		});
		expect(twelveWeeks.get('[role="note"]').text()).toContain(
			"距今已过去 12 周，请注意信息有效性。",
		);
	});

	it("hides when updatedAt is missing or invalid, and respects explicit minElapsedWeeks", () => {
		expect(mount(BlogPostUpdateNotice).find('[role="note"]').exists()).toBe(false);
		expect(
			mount(BlogPostUpdateNotice, { props: { updatedAt: "not-a-date" } })
				.find('[role="note"]')
				.exists(),
		).toBe(false);
		expect(
			mount(BlogPostUpdateNotice, {
				props: { updatedAt: "2026-12-20T00:00:00Z", minElapsedWeeks: 2 },
			})
				.find('[role="note"]')
				.exists(),
		).toBe(false);
	});
});
