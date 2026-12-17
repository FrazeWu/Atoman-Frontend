import { mount, flushPromises } from "@vue/test-utils";
import { computed, ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestingPinia } from "@pinia/testing";
import { ApiErrorResponseError } from "../../../../src/api/client";
import { useAuthStore } from "../../../../src/stores/auth";
// @ts-expect-error Vitest resolves Vue SFCs through Vite; this test is outside the Vue TS project.
import ArtistsView from "../../../../src/views/music/ArtistsView.vue";

vi.mock("@/components/music/ArtistDrawer.vue", () => ({
	default: { template: '<div data-testid="artist-drawer-stub" />' },
}));
vi.mock("@/components/music/AlbumDrawer.vue", () => ({
	default: { template: '<div data-testid="album-drawer-stub" />' },
}));
vi.mock("@/components/music/NestedActionDrawer.vue", () => ({
	default: { template: '<div data-testid="nested-action-drawer-stub" />' },
}));
vi.mock("@/components/music/MusicEntityEditorDrawer.vue", () => ({
	default: {
		template: '<div data-testid="music-entity-editor-drawer-stub" />',
	},
}));
vi.mock("@/components/music/MusicCreationFlowDrawer.vue", () => ({
	default: {
		template: '<div data-testid="music-creation-flow-drawer-stub" />',
	},
}));
vi.mock("@/components/ui/PSegmentedControl.vue", () => ({
	default: {
		props: ["options"],
		template:
			'<div><button v-for="o in options" :key="o.value">{{ o.label }}</button></div>',
	},
}));

const mocks = vi.hoisted(() => ({
	listMusicArtists: vi.fn(),
	listRecommendedArtists: vi.fn(),
	listArtistBookmarks: vi.fn(),
	getMusicArtist: vi.fn(),
	openAlbum: vi.fn(),
	openArtist: vi.fn(),
	openNestedAction: vi.fn(),
	openMusicEditor: vi.fn(),
	openMusicCreationFlow: vi.fn(),
	drawerStateValue: {
		artistId: null as string | null,
		albumId: null as string | null,
		nestedAction: null as string | null,
		nestedPayload: null as unknown,
		musicEditor: null as unknown,
		creationFlow: null as unknown,
	},
	routeQuery: {} as Record<string, string>,
	requireLogin: vi.fn(),
}));

vi.mock("@/api/musicV1", () => ({
	listMusicArtists: mocks.listMusicArtists,
	listRecommendedArtists: mocks.listRecommendedArtists,
	getMusicArtist: mocks.getMusicArtist,
	listArtistBookmarks: mocks.listArtistBookmarks,
}));

vi.mock("@/composables/useMusicDrawers", () => ({
	useMusicDrawers: () => ({
		state: ref(mocks.drawerStateValue),
		isMainShifted: computed(() => false),
		openAlbum: mocks.openAlbum,
		openArtist: mocks.openArtist,
		openNestedAction: mocks.openNestedAction,
		openMusicEditor: mocks.openMusicEditor,
		openMusicCreationFlow: mocks.openMusicCreationFlow,
		closeMusicCreationFlow: vi.fn(),
		setMusicCreationStep: vi.fn(),
		isCreationFlowOpen: computed(() => false),
		closeAlbum: vi.fn(),
		closeArtist: vi.fn(),
		closeMusicEditor: vi.fn(),
	}),
}));

vi.mock("@/composables/useLoginRedirect", () => ({
	useLoginRedirect: () => ({ requireLogin: mocks.requireLogin }),
}));

vi.mock("vue-router", () => ({
	useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
	useRoute: () => ({
		query: mocks.routeQuery,
	}),
}));

describe("Music ArtistsView.vue", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		mocks.listMusicArtists.mockReset();
		mocks.listRecommendedArtists.mockReset();
		mocks.listArtistBookmarks.mockReset();
		mocks.getMusicArtist.mockReset();
		mocks.openAlbum.mockReset();
		mocks.openArtist.mockReset();
		mocks.openNestedAction.mockReset();
		mocks.openMusicEditor.mockReset();
		mocks.openMusicCreationFlow.mockReset();
		mocks.requireLogin.mockReset();
		mocks.requireLogin.mockReturnValue(true);
		mocks.drawerStateValue = {
			artistId: null,
			albumId: null,
			nestedAction: null,
			nestedPayload: null,
			musicEditor: null,
			creationFlow: null,
		};
		mocks.routeQuery = {};
		mocks.listRecommendedArtists.mockResolvedValue({
			data: [
				{
					id: "artist-1",
					title: "Hot Artist",
					summary: "Artist bio",
					target_path: "/music?artist=artist-1",
					birth_year: 1994,
					birth_date: "1994-10-27T00:00:00Z",
				},
			],
		});
		mocks.getMusicArtist.mockResolvedValue({
			id: "artist-1",
			name: "Hot Artist",
			nationality: "UK",
			bio: "Artist bio",
		});
		mocks.listMusicArtists.mockResolvedValue({
			data: [
				{
					id: "artist-1",
					name: "Hot Artist",
					nationality: "UK",
					bio: "Artist bio",
				},
			],
			meta: { page: 1, page_size: 48, total: 1, has_more: false },
		});
		mocks.listArtistBookmarks.mockResolvedValue({ data: [] });
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("loads artists by default and renders an artist grid", async () => {
		const pinia = createTestingPinia({ createSpy: vi.fn });
		const wrapper = mount(ArtistsView, {
			global: {
				plugins: [pinia],
			},
		});
		await flushPromises();

		expect(mocks.listRecommendedArtists).toHaveBeenCalledWith("hot", {
			page: 1,
			page_size: 48,
		});
		expect(mocks.listArtistBookmarks).not.toHaveBeenCalled();
		expect(mocks.getMusicArtist).not.toHaveBeenCalled();
		expect(wrapper.find("h1").text()).toContain("艺术家");
		expect(wrapper.find(".search-input").exists()).toBe(true);
		expect(wrapper.findAll('[data-testid="artist-card"]')).toHaveLength(1);
		expect(wrapper.text()).toContain("Hot Artist");
		expect(wrapper.text()).toContain("1994");
	});

	it("falls back to the public artist list when recommendations fail", async () => {
		mocks.listRecommendedArtists.mockRejectedValueOnce(new Error("recommendations unavailable"));

		const pinia = createTestingPinia({ createSpy: vi.fn });
		const wrapper = mount(ArtistsView, {
			global: {
				plugins: [pinia],
			},
		});
		await flushPromises();

		expect(mocks.listMusicArtists).toHaveBeenCalledWith({
			page: 1,
			page_size: 48,
		});
		expect(wrapper.findAll('[data-testid="artist-card"]')).toHaveLength(1);
		expect(wrapper.text()).toContain("Hot Artist");
		expect(wrapper.text()).not.toContain("艺术家列表加载失败");
	});

	it("keeps recommendations visible when owned artist drafts fail", async () => {
		mocks.listMusicArtists.mockRejectedValueOnce(new Error("drafts unavailable"));

		const pinia = createTestingPinia({ createSpy: vi.fn });
		useAuthStore(pinia).isAuthenticated = true;
		const wrapper = mount(ArtistsView, {
			global: {
				plugins: [pinia],
			},
		});
		await flushPromises();

		expect(wrapper.findAll('[data-testid="artist-card"]')).toHaveLength(1);
		expect(wrapper.text()).toContain("Hot Artist");
		expect(wrapper.text()).not.toContain("艺术家列表加载失败");
	});
	it("counts owned draft artists in the pagination total", async () => {
		mocks.listRecommendedArtists.mockResolvedValueOnce({
			data: [
				{
					id: "artist-published",
					title: "Published Artist",
					summary: "Published bio",
				},
			],
			meta: { page: 1, page_size: 48, total: 11, has_more: false },
		});
		mocks.listMusicArtists.mockResolvedValueOnce({
			data: [
				{
					id: "artist-draft",
					name: "Draft Artist",
					entry_status: "draft",
				},
			],
			meta: { page: 1, page_size: 48, total: 1, has_more: false },
		});

		const pinia = createTestingPinia({ createSpy: vi.fn });
		useAuthStore(pinia).isAuthenticated = true;
		const wrapper = mount(ArtistsView, {
			global: {
				plugins: [pinia],
			},
		});
		await flushPromises();

		expect(wrapper.findAll('[data-testid="artist-card"]')).toHaveLength(2);
		expect(wrapper.text()).toContain("共 12 条");
	});

	it("opens artist drawers from artist cards", async () => {
		const pinia = createTestingPinia({ createSpy: vi.fn });
		const wrapper = mount(ArtistsView, {
			global: {
				plugins: [pinia],
			},
		});
		await flushPromises();

		await wrapper.find('[data-testid="artist-card"]').trigger("click");
		expect(mocks.openArtist).toHaveBeenCalledWith("artist-1");
	});

	it("shows search results in dropdown and opens artist from there", async () => {
		mocks.listRecommendedArtists.mockResolvedValueOnce({
			data: [
				{
					id: "artist-1",
					target_path: "/music?artist=artist-1",
				},
			],
		});
		mocks.getMusicArtist.mockResolvedValueOnce({
			id: "artist-1",
			name: "Default Artist",
			nationality: "UK",
			bio: "Default bio",
		});
		mocks.listMusicArtists.mockResolvedValueOnce({
			data: [
				{
					id: "artist-2",
					name: "Ye",
					legal_name: "Kanye",
					bio: "Search bio",
				},
			],
			meta: { page: 1, page_size: 20, total: 1, has_more: false },
		});

		const pinia = createTestingPinia({ createSpy: vi.fn });
		const wrapper = mount(ArtistsView, {
			global: {
				plugins: [pinia],
			},
		});
		await flushPromises();

		const input = wrapper.find('input[placeholder="搜索艺术家..."]');
		await input.trigger("focus");
		await input.setValue("kanye");
		await vi.advanceTimersByTimeAsync(250);
		await flushPromises();

		expect(wrapper.find('[data-testid="music-search-dropdown"]').exists()).toBe(
			true,
		);
		expect(mocks.listMusicArtists).toHaveBeenCalledTimes(1);
		expect(mocks.listMusicArtists).toHaveBeenCalledWith({
			q: "kanye",
			page: 1,
			page_size: 48,
		});
		expect(wrapper.findAll('[data-testid="artist-card"]')).toHaveLength(1);
		expect(wrapper.text()).toContain("Ye");

		await wrapper
			.find('[data-testid="music-search-result"]')
			.trigger("mousedown");
		expect(mocks.openArtist).toHaveBeenCalledWith("artist-2");
	});

	it("hides artist creation primary button for unauthenticated guests", async () => {
		const pinia = createTestingPinia({ createSpy: vi.fn });
		useAuthStore(pinia).isAuthenticated = false;
		const wrapper = mount(ArtistsView, {
			global: {
				plugins: [pinia],
			},
		});
		await flushPromises();

		expect(wrapper.text()).not.toContain("添加艺术家");
	});

	it("offers wiki edit actions when no artists match", async () => {
		mocks.listRecommendedArtists.mockResolvedValueOnce({
			data: [],
		});
		const pinia = createTestingPinia({ createSpy: vi.fn });
		useAuthStore(pinia).isAuthenticated = true;
		const wrapper = mount(ArtistsView, {
			global: {
				plugins: [pinia],
			},
		});
		await flushPromises();

		await wrapper.find('[data-testid="empty-add-artist"]').trigger("click");

		expect(mocks.openMusicCreationFlow).toHaveBeenCalledTimes(1);
		expect(mocks.openMusicCreationFlow).toHaveBeenCalledWith({
			entity: "artist",
			startStep: "artist",
		});
	});

	it("keeps artist recommendations visible when bookmarks require login", async () => {
		mocks.listArtistBookmarks.mockRejectedValueOnce(
			new ApiErrorResponseError(401, "auth.unauthorized", "Login required"),
		);

		const pinia = createTestingPinia({ createSpy: vi.fn });
		useAuthStore(pinia).isAuthenticated = true;
		const wrapper = mount(ArtistsView, {
			global: {
				plugins: [pinia],
			},
		});
		await flushPromises();

		expect(wrapper.text()).toContain("Hot Artist");
		expect(wrapper.text()).not.toContain("艺术家列表加载失败");
		expect(mocks.listArtistBookmarks).toHaveBeenCalled();
	});
});
// 旧入口回退覆盖；默认统一查询由 unifiedSearchEntry.spec.ts 和浏览器验收覆盖。
vi.mock('@/utils/searchUrl', async importOriginal => ({
  ...await importOriginal<typeof import('@/utils/searchUrl')>(), unifiedSearchEnabled: false,
}))
