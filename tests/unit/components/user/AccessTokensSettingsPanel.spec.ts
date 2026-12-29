import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

const apiRequestResult = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({ isAuthenticated: true, token: "cookie-session" }));

vi.mock("@/api/client", () => ({ apiRequestResult }));
vi.mock("@/composables/useApi", () => ({ useApiUrl: () => "/api/v1" }));
vi.mock("@/stores/auth", () => ({ useAuthStore: () => auth }));

// @ts-expect-error Isolated TypeScript diagnostics do not load the Vue SFC module resolver.
import AccessTokensSettingsPanel from "@/components/user/AccessTokensSettingsPanel.vue";

const item = (overrides: Record<string, unknown> = {}) => ({
	id: "11111111-1111-1111-1111-111111111111",
	name: "浏览器扩展",
	token_prefix: "atp_abcd",
	scopes: ["feed:read", "readlater:write"],
	created_at: "2026-12-01T00:00:00Z",
	last_used_at: null,
	expires_at: "2027-03-01T00:00:00Z",
	...overrides,
});

const listResponse = (tokens: unknown[], scopes = ["feed:read", "feed:write", "readlater:write", "clip:write", "clip:read", "content:read"]) => ({
	ok: true,
	status: 200,
	data: { tokens, available_scopes: scopes },
});

function mountPanel() {
	return mount(AccessTokensSettingsPanel, {
		global: {
			stubs: {
				PButton: {
					props: ["disabled", "loading", "loadingText", "variant", "size", "type"],
					template: '<button :type="type || \'button\'" :disabled="disabled"><slot /></button>',
				},
				PSheet: { props: ["show", "title"], template: '<div v-if="show" data-test="sheet"><h3>{{ title }}</h3><slot /></div>' },
				PConfirm: {
					props: ["show", "message", "error"],
					emits: ["confirm", "cancel"],
					template:
						'<div v-if="show" data-test="confirm"><p>{{ message }}</p><p data-test="confirm-error">{{ error }}</p><button data-test="confirm-ok" @click="$emit(\'confirm\')">ok</button></div>',
				},
				PSegmentedControl: { props: ["modelValue", "options"], template: "<div />" },
			},
		},
		attachTo: document.body,
	});
}

async function openFilledForm(wrapper: ReturnType<typeof mountPanel>, password = "secret-pass") {
	await wrapper.get('[data-test="access-tokens-create"]').trigger("click");
	await wrapper.get('input[data-test="access-token-name"]').setValue("阅读工具");
	await wrapper.get('[data-test="access-token-scope-feed:read"] input').setValue(true);
	await wrapper.get('input[data-test="access-token-password"]').setValue(password);
}

describe("AccessTokensSettingsPanel", () => {
	beforeEach(() => {
		setActivePinia(createPinia());
		apiRequestResult.mockReset();
		auth.isAuthenticated = true;
	});

	it("lists tokens with plain permission names, usage and expiry", async () => {
		apiRequestResult.mockResolvedValueOnce(
			listResponse([item(), item({ id: "2", name: "脚本", scopes: ["clip:read"], last_used_at: "2026-12-20T00:00:00Z" })]),
		);
		const wrapper = mountPanel();
		await flushPromises();

		expect(apiRequestResult).toHaveBeenCalledWith("/api/v1/auth/tokens", expect.objectContaining({ credentials: "include" }));
		const rows = wrapper.findAll('[data-test="access-token-item"]');
		expect(rows).toHaveLength(2);
		expect(rows[0].text()).toContain("浏览器扩展");
		expect(rows[0].text()).toContain("atp_abcd");
		expect(rows[0].text()).toContain("读取订阅、稍后阅读");
		expect(rows[0].text()).toContain("从未使用");
		expect(rows[0].text()).toContain("到期");
		expect(rows[1].text()).toContain("读取摘录");
		expect(rows[1].text()).toContain("上次使用");
		expect(wrapper.text()).not.toMatch(/PAT|scope|token/i);
	});

	it("hides the whole section when the endpoint is not available", async () => {
		apiRequestResult.mockResolvedValueOnce({ ok: false, status: 404, data: undefined });
		const wrapper = mountPanel();
		await flushPromises();

		expect(wrapper.find('[data-test="access-tokens"]').exists()).toBe(false);
	});

	it("only offers permissions the server makes available", async () => {
		apiRequestResult.mockResolvedValueOnce(listResponse([], ["feed:read", "clip:write"]));
		const wrapper = mountPanel();
		await flushPromises();

		await wrapper.get('[data-test="access-tokens-create"]').trigger("click");
		const labels = wrapper.findAll('[data-test^="access-token-scope-"]').map((node) => node.text());
		expect(labels).toEqual(["读取订阅", "保存摘录"]);
	});

	it("creates a token, shows it once and copies it", async () => {
		const writeText = vi.fn().mockResolvedValue(undefined);
		Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
		apiRequestResult
			.mockResolvedValueOnce(listResponse([]))
			.mockResolvedValueOnce({ ok: true, status: 201, data: { token: "atp_plaintext_value", item: item({ id: "new", name: "阅读工具", scopes: ["feed:read"] }) } });
		const wrapper = mountPanel();
		await flushPromises();

		await openFilledForm(wrapper);
		await wrapper.get('[data-test="access-token-form"]').trigger("submit");
		await flushPromises();

		const [url, init] = apiRequestResult.mock.calls[1];
		expect(url).toBe("/api/v1/auth/tokens");
		expect(init.method).toBe("POST");
		expect(JSON.parse(init.body)).toEqual({ name: "阅读工具", scopes: ["feed:read"], expires_in_days: 90, password: "secret-pass" });

		expect(wrapper.get('[data-test="access-token-value"]').text()).toBe("atp_plaintext_value");
		expect(wrapper.text()).toContain("只显示这一次，请立即复制。");
		expect(wrapper.findAll('[data-test="access-token-item"]')).toHaveLength(1);

		await wrapper.get('[data-test="access-token-copy"]').trigger("click");
		await flushPromises();
		expect(writeText).toHaveBeenCalledWith("atp_plaintext_value");
		expect(wrapper.get('[data-test="access-token-copy-notice"]').text()).toBe("已复制。");

		await wrapper.get('[data-test="access-token-done"]').trigger("click");
		await wrapper.get('[data-test="access-tokens-create"]').trigger("click");
		expect(wrapper.find('[data-test="access-token-value"]').exists()).toBe(false);
		wrapper.unmount();
	});

	it("shows the server message when the password is wrong", async () => {
		apiRequestResult
			.mockResolvedValueOnce(listResponse([]))
			.mockResolvedValueOnce({ ok: false, status: 401, data: { code: "auth.password_mismatch", error: "密码不正确" } });
		const wrapper = mountPanel();
		await flushPromises();

		await openFilledForm(wrapper, "wrong");
		await wrapper.get('[data-test="access-token-form"]').trigger("submit");
		await flushPromises();

		expect(wrapper.get('[data-test="access-token-error"]').text()).toBe("密码不正确");
		expect(wrapper.find('[data-test="access-token-value"]').exists()).toBe(false);
		wrapper.unmount();
	});

	it("revokes a token only after confirmation", async () => {
		apiRequestResult.mockResolvedValueOnce(listResponse([item()])).mockResolvedValueOnce({ ok: true, status: 204, data: undefined });
		const wrapper = mountPanel();
		await flushPromises();

		await wrapper.get('[data-test="access-token-revoke"]').trigger("click");
		expect(apiRequestResult).toHaveBeenCalledTimes(1);
		expect(wrapper.get('[data-test="confirm"]').text()).toContain("浏览器扩展");

		await wrapper.get('[data-test="confirm-ok"]').trigger("click");
		await flushPromises();

		expect(apiRequestResult).toHaveBeenLastCalledWith(
			"/api/v1/auth/tokens/11111111-1111-1111-1111-111111111111",
			expect.objectContaining({ method: "DELETE" }),
		);
		expect(wrapper.find('[data-test="confirm"]').exists()).toBe(false);
		expect(wrapper.find('[data-test="access-token-item"]').exists()).toBe(false);
		expect(wrapper.find('[data-test="access-tokens-empty"]').exists()).toBe(true);
	});

	it("does not request anything when signed out", async () => {
		auth.isAuthenticated = false;
		const wrapper = mountPanel();
		await flushPromises();

		expect(apiRequestResult).not.toHaveBeenCalled();
		expect(wrapper.find('[data-test="access-tokens"]').exists()).toBe(false);
	});
});
