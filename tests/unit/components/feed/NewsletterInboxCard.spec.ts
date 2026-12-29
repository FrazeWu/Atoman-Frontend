import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

const apiRequestResult = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({ isAuthenticated: true, token: "inbox-token" }));

vi.mock("@/api/client", () => ({ apiRequestResult }));
vi.mock("@/composables/useApi", () => ({ useApi: () => ({ url: "/api/v1" }) }));
vi.mock("@/stores/auth", () => ({ useAuthStore: () => auth }));

// @ts-expect-error Isolated TypeScript diagnostics do not load the Vue SFC module resolver.
import NewsletterInboxCard from "@/components/feed/subscription-manage/NewsletterInboxCard.vue";

const ok = (address: string | null) => ({ ok: true, status: 200, data: { data: { address } } });

function mountCard() {
	return mount(NewsletterInboxCard, {
		global: {
			stubs: {
				PButton: { template: '<button v-bind="$attrs">{{ $attrs.label }}</button>' },
				PConfirm: {
					props: ["show"],
					emits: ["confirm", "cancel"],
					template: '<div v-if="show" data-test="confirm"><button data-test="confirm-ok" @click="$emit(\'confirm\')">ok</button></div>',
				},
			},
		},
	});
}

describe("NewsletterInboxCard", () => {
	beforeEach(() => {
		setActivePinia(createPinia());
		apiRequestResult.mockReset();
		auth.isAuthenticated = true;
	});

	it("offers to create an address and shows it once created", async () => {
		apiRequestResult.mockResolvedValueOnce(ok(null)).mockResolvedValueOnce(ok("abc123xyz9@nl.atoman.org"));
		const wrapper = mountCard();
		await flushPromises();

		expect(wrapper.find('[data-test="newsletter-inbox-address"]').exists()).toBe(false);
		await wrapper.get('[data-test="newsletter-inbox-create"]').trigger("click");
		await flushPromises();

		expect(apiRequestResult).toHaveBeenLastCalledWith(
			"/api/v1/feed/newsletter",
			expect.objectContaining({ method: "POST", headers: { Authorization: "Bearer inbox-token" } }),
		);
		expect(wrapper.get('[data-test="newsletter-inbox-address"]').text()).toBe("abc123xyz9@nl.atoman.org");
		expect(wrapper.find('[data-test="newsletter-inbox-create"]').exists()).toBe(false);
	});

	it("copies the address to the clipboard", async () => {
		const writeText = vi.fn().mockResolvedValue(undefined);
		Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
		apiRequestResult.mockResolvedValueOnce(ok("copyme0001@nl.atoman.org"));
		const wrapper = mountCard();
		await flushPromises();

		await wrapper.get('[data-test="newsletter-inbox-copy"]').trigger("click");
		await flushPromises();

		expect(writeText).toHaveBeenCalledWith("copyme0001@nl.atoman.org");
		expect(wrapper.get('[data-test="newsletter-inbox-notice"]').text()).toBe("已复制。");
	});

	it("resets the address only after confirmation", async () => {
		apiRequestResult.mockResolvedValueOnce(ok("oldaddress@nl.atoman.org")).mockResolvedValueOnce(ok("newaddress@nl.atoman.org"));
		const wrapper = mountCard();
		await flushPromises();

		await wrapper.get('[data-test="newsletter-inbox-reset"]').trigger("click");
		expect(apiRequestResult).toHaveBeenCalledTimes(1);
		await wrapper.get('[data-test="confirm-ok"]').trigger("click");
		await flushPromises();

		expect(apiRequestResult).toHaveBeenLastCalledWith("/api/v1/feed/newsletter/reset", expect.objectContaining({ method: "POST" }));
		expect(wrapper.get('[data-test="newsletter-inbox-address"]').text()).toBe("newaddress@nl.atoman.org");
		expect(wrapper.find('[data-test="confirm"]').exists()).toBe(false);
	});

	it("tells the user when the daily reset limit is reached", async () => {
		apiRequestResult.mockResolvedValueOnce(ok("keepthis01@nl.atoman.org")).mockResolvedValueOnce({ ok: false, status: 429, data: {} });
		const wrapper = mountCard();
		await flushPromises();

		await wrapper.get('[data-test="newsletter-inbox-reset"]').trigger("click");
		await wrapper.get('[data-test="confirm-ok"]').trigger("click");
		await flushPromises();

		expect(wrapper.get('[data-test="newsletter-inbox-error"]').text()).toBe("今天更换次数已用完，明天再试。");
		expect(wrapper.get('[data-test="newsletter-inbox-address"]').text()).toBe("keepthis01@nl.atoman.org");
	});

	it("stays hidden when the feature is not enabled", async () => {
		apiRequestResult.mockResolvedValueOnce({ ok: false, status: 503, data: {} });
		const wrapper = mountCard();
		await flushPromises();

		expect(wrapper.find('[data-test="newsletter-inbox"]').exists()).toBe(false);
	});

	it("does not call the API for visitors who are not signed in", async () => {
		auth.isAuthenticated = false;
		const wrapper = mountCard();
		await flushPromises();

		expect(apiRequestResult).not.toHaveBeenCalled();
		expect(wrapper.find('[data-test="newsletter-inbox"]').exists()).toBe(false);
	});
});
