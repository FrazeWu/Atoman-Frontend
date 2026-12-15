import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { computed, nextTick, ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error Vue SFC declarations are unavailable to the standalone TypeScript server.
import MusicCreationFlowDrawer from "../../../../src/components/music/MusicCreationFlowDrawer.vue";
import {
	createEmptyMusicArtistDraft,
} from "../../../../src/components/music/musicCreationTypes";
import type { MusicCreationFlowState } from "../../../../src/components/music/musicCreationTypes";
import * as musicApi from "../../../../src/api/musicV1";

enableAutoUnmount(afterEach);

const createFlowState = (
	overrides: Partial<MusicCreationFlowState> = {},
): MusicCreationFlowState => ({
	step: "albumImport",
	draft: {
		artist: {
			id: "artist-seeded",
			disambiguation: "",
			avatarUrl: "",
			kind: "person",
			legalName: "Seeded Artist",
			avatarAsset: null,
			stageNames: [
				{
					id: "stage-name-primary",
					name: "",
					isPrimary: true,
					startDateParts: {
						year: "",
						month: "",
						day: "",
					},
					endDateParts: {
						year: "",
						month: "",
						day: "",
					},
					startDateText: "",
					endDateText: "",
				},
			],
			nationality: "",
			birthPlace: "",
			birthDateParts: {
				year: "",
				month: "",
				day: "",
			},
			activeStartDateParts: {
				year: "",
				month: "",
				day: "",
			},
			activeEndDateParts: {
				year: "",
				month: "",
				day: "",
			},
			members: [],
			birthDate: "",
			bio: "",
			source: "https://example.test/seeded-artist",
		},
		albumImport: {
			importId: "import-1",
			inputMode: "archive",
			archiveName: "seed.zip",
			status: "pending_upload",
			stage: "upload",
			uploadProgress: 0,
			uploadSpeed: 0,
			files: [],
			totalBytesLoaded: 0,
			totalBytesTotal: 0,
			coverUrl: "",
			coverKey: "",
			derivedAlbumTitle: "",
			derivedCover: "",
			derivedTracks: [],
			lastSyncedAt: "",
			errorMessage: "",
		},
		albumSeed: {
			title: "",
			uploadedAssets: [],
		},
		albumDetails: {
			coverUrl: "https://img.test/default-cover.jpg",
			coverAsset: null,
			title: "",
			contributors: [
				{
					id: "contributor-artist-seeded",
					artistId: "artist-seeded",
					name: "Seeded Artist",
					avatarUrl: "",
					kind: "person",
					locked: false,
					roles: [{ id: "role-primary", role: "primary", label: "" }],
				},
			],
			releaseDateParts: {
				year: "2020",
				month: "01",
				day: "01",
			},
			releaseDate: "",
			type: "album",
			releaseYear: "",
			tags: [],
			bio: "",
			source: "资料来源",
		},
		tracks: [{ id: "track-default", sequence: 1, title: "Default Track", audioUrl: "https://cdn.test/track.mp3" }],
	},
	tracksCustomized: false,
	titleCustomized: false,
	dirty: false,
	assetUploading: false,
	submitting: false,
	errorMessage: "",
	...overrides,
});

const drawerMocks = {
	state: ref({
		artistId: null as string | null,
		creationFlow: null as MusicCreationFlowState | null,
		creationFlows: {} as Record<string, MusicCreationFlowState>,
	}),
	openMusicCreationFlow: vi.fn(),
	completeMusicContributorFlow: vi.fn(),
	closeMusicCreationFlow: vi.fn(),
	refreshArtist: vi.fn(),
	refreshAlbum: vi.fn(),
	refreshSong: vi.fn(),
	openArtist: vi.fn(),
	openNestedAction: vi.fn(),
	isLayerActive: vi.fn(),
	isLayerShifted: vi.fn(),
	isTopLayer: vi.fn(),
	returnToLayer: vi.fn(),
	isMainShifted: computed(() => false),
	setMusicCreationStep: vi.fn(),
	routerPush: vi.fn(),
	routerReplace: vi.fn(),
};

vi.mock("../../../../src/api/musicV1", async () => {
	const actual = await vi.importActual<
		typeof import("../../../../src/api/musicV1")
	>("../../../../src/api/musicV1");
	return {
		...actual,
		commitMusicAlbumImport: vi.fn(),
		saveMusicAlbumImportDraft: vi.fn().mockResolvedValue({ status: 'ready' }),
		completeMusicAlbumImportSession: vi.fn(),
		createMusicArtist: vi.fn(),
		getMusicArtist: vi.fn(),
		getMusicAlbum: vi.fn(),
		getMusicSongDetail: vi.fn(),
		submitArtistRevision: vi.fn(),
		submitAlbumRevision: vi.fn(),
		submitSongRevision: vi.fn(),
		convertMusicAlbumToSong: vi.fn(),
		convertMusicSongToAlbum: vi.fn(),
		queueMusicSongAudioReplacement: vi.fn(),
	};
});

vi.mock("@/components/ui/PSheet.vue", () => ({
	default: {
		name: "PSheet",
		props: ["show", "width", "index"],
        template: '<section v-if="show"><slot /><footer data-testid="sheet-footer"><slot name="footer" /></footer></section>',
	},
}));

vi.mock("vue-router", () => ({
	useRouter: () => ({
		push: drawerMocks.routerPush,
		replace: drawerMocks.routerReplace,
	}),
}));

vi.mock("@/components/music/MusicCreationArtistStep.vue", () => ({
	__esModule: true,
	default: {
		name: "MusicCreationArtistStep",
		template: '<section data-testid="artist-step">artist step</section>',
	},
}));

// 流程测试只保留实际预览，避免等待无关表单组件的冷编译。
vi.mock("@/components/music/MusicCreationAlbumSeedStep.vue", () => ({
	__esModule: true,
	default: {
		name: "MusicCreationAlbumSeedStep",
		template: "<section />",
	},
}));

vi.mock("@/components/music/MusicCreationAlbumDetailsStep.vue", () => ({
	__esModule: true,
	default: {
		name: "MusicCreationAlbumDetailsStep",
		template: "<section />",
	},
}));

vi.mock("@/composables/useMusicDrawers", () => ({
	useMusicDrawers: () => ({
		state: drawerMocks.state,
		openMusicCreationFlow: drawerMocks.openMusicCreationFlow,
		completeMusicContributorFlow: drawerMocks.completeMusicContributorFlow,
		closeMusicCreationFlow: drawerMocks.closeMusicCreationFlow,
		refreshArtist: drawerMocks.refreshArtist,
		refreshAlbum: drawerMocks.refreshAlbum,
		refreshSong: drawerMocks.refreshSong,
		openArtist: drawerMocks.openArtist,
		openNestedAction: drawerMocks.openNestedAction,
		setMusicCreationStep: drawerMocks.setMusicCreationStep,
		isLayerActive: drawerMocks.isLayerActive,
		isLayerShifted: drawerMocks.isLayerShifted,
		isTopLayer: drawerMocks.isTopLayer,
		returnToLayer: drawerMocks.returnToLayer,
		isMainShifted: computed(() => false),
		isCreationFlowOpen: computed(
			() => drawerMocks.state.value.creationFlow !== null,
		),
	}),
}));

const commitMusicAlbumImportMock = vi.mocked(
	(
		musicApi as typeof musicApi & {
			commitMusicAlbumImport: ReturnType<typeof vi.fn>;
		}
	).commitMusicAlbumImport,
);
const createMusicArtistMock = vi.mocked(musicApi.createMusicArtist);
const getMusicArtistMock = vi.mocked(musicApi.getMusicArtist);
const getMusicAlbumMock = vi.mocked(musicApi.getMusicAlbum);
const getMusicSongDetailMock = vi.mocked(musicApi.getMusicSongDetail);
const submitArtistRevisionMock = vi.mocked(musicApi.submitArtistRevision);
const submitAlbumRevisionMock = vi.mocked(musicApi.submitAlbumRevision);
const submitSongRevisionMock = vi.mocked(musicApi.submitSongRevision);
const convertMusicAlbumToSongMock = vi.mocked(musicApi.convertMusicAlbumToSong);
const convertMusicSongToAlbumMock = vi.mocked(musicApi.convertMusicSongToAlbum);
const queueMusicSongAudioReplacementMock = vi.mocked(
	musicApi.queueMusicSongAudioReplacement,
);
const completeMusicAlbumImportSessionMock = vi.mocked(
	musicApi.completeMusicAlbumImportSession,
);

describe("MusicCreationFlowDrawer", () => {
	it("操作条位于独立页脚，不占用表单滚动区", () => {
		drawerMocks.state.value.creationFlow = createFlowState({step:"albumDetails"});
		const wrapper = mount(MusicCreationFlowDrawer);
		expect(wrapper.get('[data-testid="creation-flow-footer"]').element.closest("footer")).not.toBeNull();
		expect(wrapper.get(".drawer-body").find('[data-testid="creation-flow-footer"]').exists()).toBe(false);
	});
	beforeEach(() => {
		commitMusicAlbumImportMock.mockReset();
		createMusicArtistMock.mockReset();
		getMusicArtistMock.mockReset();
		getMusicAlbumMock.mockReset();
		getMusicSongDetailMock.mockReset();
		submitArtistRevisionMock.mockReset();
		submitAlbumRevisionMock.mockReset();
		submitSongRevisionMock.mockReset();
		convertMusicAlbumToSongMock.mockReset();
		convertMusicSongToAlbumMock.mockReset();
		queueMusicSongAudioReplacementMock.mockReset();
		completeMusicAlbumImportSessionMock.mockReset();
		completeMusicAlbumImportSessionMock.mockResolvedValue({
			importId: "import-1",
			status: "queued",
		} as never);
		drawerMocks.openMusicCreationFlow.mockReset();
		drawerMocks.closeMusicCreationFlow.mockReset();
		drawerMocks.closeMusicCreationFlow.mockImplementation(() => {
			drawerMocks.state.value.creationFlow = null;
		});
		drawerMocks.refreshArtist.mockReset();
		drawerMocks.refreshAlbum.mockReset();
		drawerMocks.refreshSong.mockReset();
		drawerMocks.openArtist.mockReset();
		drawerMocks.openNestedAction.mockReset();
		drawerMocks.setMusicCreationStep.mockReset();
		drawerMocks.routerPush.mockReset();
		drawerMocks.routerReplace.mockReset();
		drawerMocks.routerPush.mockResolvedValue(undefined);
		drawerMocks.routerReplace.mockResolvedValue(undefined);
		drawerMocks.setMusicCreationStep.mockImplementation(
			(step: MusicCreationFlowState["step"]) => {
				if (drawerMocks.state.value.creationFlow) {
					drawerMocks.state.value.creationFlow.step = step;
				}
			},
		);
		drawerMocks.isLayerActive.mockReset();
		drawerMocks.isLayerShifted.mockReset();
		drawerMocks.isTopLayer.mockReset();
		drawerMocks.returnToLayer.mockReset();
		drawerMocks.isLayerActive.mockReturnValue(true);
		drawerMocks.isLayerShifted.mockReturnValue(false);
		drawerMocks.isTopLayer.mockReturnValue(true);
		drawerMocks.state.value.creationFlows = {};
		drawerMocks.state.value.artistId = null;
		drawerMocks.state.value.creationFlow = createFlowState();
	});

	afterEach(() => {
		drawerMocks.state.value.creationFlow = null;
	});

	it("匹配进行时显示匹配中状态并禁用主按钮", () => {
		const baseFlow = createFlowState();
		drawerMocks.state.value.creationFlow = createFlowState({
			draft: {
				...baseFlow.draft,
				albumImport: {
					...baseFlow.draft.albumImport,
					status: "uploading",
					metadataMatchStatus: "matching",
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);

		expect(
			wrapper
				.find('[data-testid="music-creation-start-another-album"]')
				.exists(),
		).toBe(false);
		expect(wrapper.get('[data-testid="creation-flow-footer"]').text()).toContain("匹配中…");
		expect(wrapper.get('[data-testid="artist-next-button"]').attributes("disabled")).toBeDefined();
	});

	it("元信息已完成时不因音频仍在转码而显示匹配中", async () => {
		const baseFlow = createFlowState();
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "albumImport",
			draft: {
				...baseFlow.draft,
				albumImport: {
					...baseFlow.draft.albumImport,
					status: "transcoding",
					metadataMatchingStarted: true,
					metadataMatchStatus: "matching",
					metadataMatched: true,
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);

		expect(wrapper.get('[data-testid="creation-flow-footer"]').text()).not.toContain("匹配中…");
		await wrapper.get('[data-testid="artist-next-button"]').trigger("click");
		expect(drawerMocks.state.value.creationFlow?.step).toBe("albumDetails");
	});

	it("直接添加专辑时上传页不显示返回上一步", () => {
		const wrapper = mount(MusicCreationFlowDrawer);

		expect(wrapper.find('[data-testid="album-details-back-button"]').exists()).toBe(false);
	});

	it("填写完整信息并等待不会在用户提交前创建专辑", async () => {
		vi.useFakeTimers();
		try {
			const flow = createFlowState({ step: "albumDetails" });
			flow.draft.albumImport.status = "ready";
			flow.draft.albumDetails.title = "尚未提交";
			flow.draft.albumDetails.source = "https://example.test/album";
			drawerMocks.state.value.creationFlow = flow;
			mount(MusicCreationFlowDrawer);
			flow.draft.albumDetails.bio = "仍在编辑";
			await nextTick();
			await vi.advanceTimersByTimeAsync(1000);
			expect(commitMusicAlbumImportMock).not.toHaveBeenCalled();
			expect(drawerMocks.closeMusicCreationFlow).not.toHaveBeenCalled();
		} finally {
			vi.useRealTimers();
		}
	});

	it("信息页返回上传页并保留已有信息", async () => {
		const flow = createFlowState({ step: "albumDetails" });
		flow.draft.albumDetails.title = "保留标题";
		drawerMocks.state.value.creationFlow = flow;
		const wrapper = mount(MusicCreationFlowDrawer);
		await wrapper.get('[data-testid="album-details-back-button"]').trigger("click");
		expect(flow.step).toBe("albumImport");
		expect(flow.draft.albumDetails.title).toBe("保留标题");
	});

	it("导入匹配失败后保留本地曲目并停留填写页", async () => {
		const flow = createFlowState({ step: "albumDetails" });
		flow.draft.albumImport.status = "failed";
		flow.draft.albumImport.metadataMatchStatus = "unmatched";
		flow.draft.albumImport.metadataError = "外部元数据服务暂时不可用";
		drawerMocks.state.value.creationFlow = flow;

		mount(MusicCreationFlowDrawer);
		await flushPromises();

		expect(flow.step).toBe("albumDetails");
		expect(flow.draft.tracks).toEqual([{ id: "track-default", sequence: 1, title: "Default Track", audioUrl: "https://cdn.test/track.mp3" }]);
		expect(flow.draft.albumImport.metadataMatchStatus).toBe("unmatched");
		expect(flow.draft.albumImport.metadataError).toContain("外部元数据服务暂时不可用");
	});

	it("从创建艺术家入口开始时显示统一流程的第一步", () => {
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "artist",
			entity: "album",
			artistFirstFlow: true,
			draft: {
				...createFlowState().draft,
				artist: {
					...createFlowState().draft.artist,
					id: null,
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);

		expect(
			wrapper.get('[data-testid="creation-flow-progress-step-artist"]').text(),
		).toContain("创建艺术家");
		expect(
			wrapper.get('[data-testid="creation-flow-progress-step-artist"]').attributes("data-state"),
		).toBe("active");
	});

	it("创建艺术家写入后仍保留完整流程线", () => {
		const baseFlow = createFlowState();
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "albumImport",
			entity: "album",
			artistFirstFlow: true,
			draft: {
				...baseFlow.draft,
				artist: {
					...baseFlow.draft.artist,
					id: "artist-created",
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);

		expect(wrapper.get('[data-testid="creation-flow-progress"]').exists()).toBe(
			true,
		);
		expect(
			wrapper
				.get('[data-testid="creation-flow-progress-step-artist"]')
				.attributes("data-state"),
		).toBe("done");
		expect(
			wrapper
				.get('[data-testid="creation-flow-progress-step-upload"]')
				.attributes("data-state"),
		).toBe("active");
	});

	it("从独立创建入口提交艺术家后直接打开艺术家详情", async () => {
		const baseFlow = createFlowState();
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "artist",
			entity: "artist",
			draft: {
				...baseFlow.draft,
				artist: {
					...baseFlow.draft.artist,
					id: null,
					avatarUrl: "https://img.test/tyler.jpg",
					legalName: "Tyler Okonma",
					stageNames: [{
						...baseFlow.draft.artist.stageNames[0],
						name: "Tyler, The Creator",
					}],
					nationality: "美国",
					birthDateParts: { year: "1991", month: "03", day: "06" },
					source: "https://example.test/tyler",
				},
			},
		});
		createMusicArtistMock.mockResolvedValue({
			id: "artist-tyler",
			name: "Tyler, The Creator",
		} as never);

		const wrapper = mount(MusicCreationFlowDrawer);

		expect(wrapper.get('[data-testid="artist-next-button"]').text()).toBe("创建艺术家");
		await wrapper.get('[data-testid="artist-next-button"]').trigger("click");
		await flushPromises();

		expect(createMusicArtistMock).toHaveBeenCalledWith(
			expect.objectContaining({ name: "Tyler, The Creator" }),
		);
		expect(drawerMocks.refreshArtist).toHaveBeenCalledTimes(1);
		expect(drawerMocks.closeMusicCreationFlow).toHaveBeenCalledTimes(1);
		expect(drawerMocks.routerPush).toHaveBeenCalledWith("/music/artist/artist-tyler");
	});

	it("已有艺术家添加专辑时不显示创建艺术家步骤", () => {
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "albumImport",
			entity: "album",
		});

		const wrapper = mount(MusicCreationFlowDrawer);

		expect(wrapper.find('[data-testid="creation-flow-progress"]').exists()).toBe(true);
		expect(wrapper.find('[data-testid="creation-flow-progress-step-artist"]').exists()).toBe(false);
	});

	it("回填 ready import 的专辑标题和曲目", async () => {
		const wrapper = mount(MusicCreationFlowDrawer);

		drawerMocks.state.value.creationFlow = createFlowState({
			draft: {
				...createFlowState().draft,
				albumDetails: {
					...createFlowState().draft.albumDetails,
					title: "Imported Album",
				},
				albumImport: {
					...createFlowState().draft.albumImport,
					status: "ready",
					derivedAlbumTitle: "Imported Album",
					derivedCover: "https://img.test/cover.jpg",
					derivedTracks: [
						{
							songId: "song-a",
							title: "Track A",
							audioKey: "audio-a",
							origin: "import",
						},
						{
							songId: "song-b",
							title: "Track B",
							audioKey: "audio-b",
							origin: "import",
						},
					],
				},
			},
		});

		await flushPromises();

		const flow = drawerMocks.state.value.creationFlow;
		expect(flow?.draft.albumDetails.title).toBe("Imported Album");
		expect(flow?.draft.albumDetails.coverUrl).toBe(
			"https://img.test/cover.jpg",
		);
		expect(flow?.draft.albumImport.derivedCover).toBe(
			"https://img.test/cover.jpg",
		);
		expect(flow?.draft.tracks).toEqual([
			{
				id: "import-track-1",
				songId: "song-a",
				sequence: 1,
				title: "Track A",
				audioKey: "audio-a",
				origin: "import",
			},
			{
				id: "import-track-2",
				songId: "song-b",
				sequence: 2,
				title: "Track B",
				audioKey: "audio-b",
				origin: "import",
			},
		]);

		wrapper.unmount();
	});

	it("创建艺术家后打开已有专辑关联", async () => {
		const baseFlow = createFlowState();
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "artist",
			draft: {
				...baseFlow.draft,
				artist: {
					...baseFlow.draft.artist,
					id: null,
					avatarUrl: "https://img.test/artist.jpg",
					legalName: "Kanye Omari West",
					stageNames: [
						{
							...baseFlow.draft.artist.stageNames[0],
							name: "Ye",
							isPrimary: true,
						},
					],
					nationality: "美国",
					birthPlace: "Atlanta",
					birthDateParts: { year: "1977", month: "06", day: "08" },
					source: "https://example.test/ye",
				},
			},
		});
		createMusicArtistMock.mockResolvedValue({
			id: "artist-created",
			name: "Ye",
		} as never);

		const wrapper = mount(MusicCreationFlowDrawer);
		expect(wrapper.get('[data-testid="artist-next-button"]').text()).toBe(
			"创建专辑/歌曲",
		);
		await wrapper
			.get('[data-testid="artist-link-album-button"]')
			.trigger("click");
		await flushPromises();

		expect(createMusicArtistMock).toHaveBeenCalledWith(
			expect.objectContaining({
				name: "Ye",
				legal_name: "Kanye Omari West",
				image_url: "https://img.test/artist.jpg",
				nationality: "美国",
				birth_place: "Atlanta",
				birth_date: "1977-06-08",
				artist_form: "person",
				stage_names: [
					expect.objectContaining({ name: "Ye", is_primary: true }),
				],
				members: [],
				sources: [{ type: "url", url: "https://example.test/ye" }],
			}),
		);
		expect(drawerMocks.closeMusicCreationFlow).not.toHaveBeenCalled();
		expect(drawerMocks.openArtist).not.toHaveBeenCalled();
		expect(drawerMocks.openNestedAction).toHaveBeenCalledWith("link_album", {
			artistId: "artist-created",
			artistName: "Ye",
			completeCreationFlow: true,
		});
		expect(drawerMocks.routerPush).not.toHaveBeenCalled();
	});

	it("关联已创建的艺术家时保留创建流以便取消后继续", async () => {
		const baseFlow = createFlowState();
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "artist",
			draft: {
				...baseFlow.draft,
				artist: {
					...baseFlow.draft.artist,
					id: "artist-existing",
					avatarUrl: "https://img.test/existing-artist.jpg",
					legalName: "Existing Artist",
					stageNames: [
						{
							...baseFlow.draft.artist.stageNames[0],
							name: "Existing Artist",
						},
					],
					nationality: "中国",
					birthDateParts: { year: "1990", month: "01", day: "01" },
					source: "https://example.test/existing-artist",
				},
				albumDetails: {
					...baseFlow.draft.albumDetails,
					contributors: [
						{
							id: "contributor-artist-existing",
							artistId: "artist-existing",
							name: "Existing Artist",
							avatarUrl: "",
							kind: "person",
							locked: true,
							roles: [
								{
									id: "role-existing-primary",
									role: "primary",
									label: "主艺术家",
								},
							],
						},
					],
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);
		await wrapper
			.get('[data-testid="artist-link-album-button"]')
			.trigger("click");
		await flushPromises();

		expect(createMusicArtistMock).not.toHaveBeenCalled();
		expect(drawerMocks.closeMusicCreationFlow).not.toHaveBeenCalled();
		expect(drawerMocks.openNestedAction).toHaveBeenCalledWith("link_album", {
			artistId: "artist-existing",
			artistName: "Existing Artist",
			completeCreationFlow: true,
		});
	});

	it("关联现有专辑时创建艺术家失败会保留当前表单", async () => {
		const baseFlow = createFlowState();
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "artist",
			draft: {
				...baseFlow.draft,
				artist: {
					...baseFlow.draft.artist,
					id: null,
					avatarUrl: "https://img.test/artist.jpg",
					legalName: "Test Artist",
					stageNames: [
						{ ...baseFlow.draft.artist.stageNames[0], name: "Test Artist" },
					],
					nationality: "中国",
					birthDateParts: { year: "1990", month: "01", day: "01" },
					source: "https://example.test/artist",
				},
			},
		});
		createMusicArtistMock.mockRejectedValue(
			new Error("创建艺术家失败，请检查资料后重试"),
		);

		const wrapper = mount(MusicCreationFlowDrawer);
		await wrapper
			.get('[data-testid="artist-link-album-button"]')
			.trigger("click");
		await flushPromises();

		expect(drawerMocks.closeMusicCreationFlow).not.toHaveBeenCalled();
		expect(
			wrapper.get('[data-testid="music-creation-error"]').text(),
		).toContain("创建艺术家失败");
	});

	it("创建专辑/歌曲无需等待艺术家接口并保留未知日期", async () => {
		const baseFlow = createFlowState();
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "artist",
			draft: {
				...baseFlow.draft,
				albumDetails: {
					...baseFlow.draft.albumDetails,
					contributors: [],
				},
				artist: {
					...baseFlow.draft.artist,
					id: null,
					avatarUrl: "https://img.test/artist.jpg",
					legalName: "Unknown Date Artist",
					stageNames: [
						{
							...baseFlow.draft.artist.stageNames[0],
							name: "Unknown Date Artist",
						},
					],
					nationality: "中国",
					birthDateParts: { year: "----", month: "--", day: "--" },
					source: "https://example.test/artist",
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);
		await wrapper.get('[data-testid="artist-next-button"]').trigger("click");
		await nextTick();

		expect(createMusicArtistMock).not.toHaveBeenCalled();
		expect(drawerMocks.state.value.creationFlow?.step).toBe("albumImport");
		expect(
			drawerMocks.state.value.creationFlow?.draft.albumDetails.contributors[0],
		).toEqual(
			expect.objectContaining({
				artistId: null,
				name: "Unknown Date Artist",
			}),
		);
		expect(drawerMocks.closeMusicCreationFlow).not.toHaveBeenCalled();
		expect(drawerMocks.openArtist).not.toHaveBeenCalled();
		expect(drawerMocks.openNestedAction).not.toHaveBeenCalled();
	});

	it("opens a nested album creation sheet from the artist creation layer", async () => {
		const parentKey = "creation:create:album:new";
		const parentFlow = createFlowState({
			step: "artist",
			draft: {
				...createFlowState().draft,
				artist: {
					...createFlowState().draft.artist,
					id: null,
					avatarUrl: "https://img.test/artist.jpg",
					legalName: "Stacked Artist",
					nationality: "中国",
					birthDateParts: { year: "1990", month: "01", day: "01" },
					source: "https://example.test/artist",
					stageNames: [
						{
							...createFlowState().draft.artist.stageNames[0],
							name: "Stacked Artist",
						},
					],
				},
			},
		});
		const childFlow = createFlowState({
			step: "albumDetails",
			parentKey,
		});
		drawerMocks.state.value.creationFlow = parentFlow;
		drawerMocks.state.value.creationFlows[parentKey] = parentFlow;
		drawerMocks.openMusicCreationFlow.mockImplementation((_seed, options) => {
			if (options?.artistDraft) childFlow.draft.artist = options.artistDraft;
			return childFlow;
		});

		const wrapper = mount(MusicCreationFlowDrawer, {
			props: {
				layer: {
					key: parentKey,
					kind: "creation",
					title: "创建音乐条目",
					payload: { startStep: "artist" },
				},
			},
		});

		await wrapper.get('[data-testid="artist-next-button"]').trigger("click");

		expect(drawerMocks.openMusicCreationFlow).toHaveBeenCalledWith(
			expect.objectContaining({
				startStep: "albumImport",
				parentKey,
			}),
			expect.objectContaining({ artistDraft: parentFlow.draft.artist }),
		);
		expect(childFlow.draft.albumDetails.contributors[0]).toEqual(
			expect.objectContaining({ name: "Stacked Artist", artistId: null }),
		);
	});

	it("直接创建专辑不显示艺术家步骤并保留后端匹配状态", async () => {
		const flow = createFlowState({
			step: "albumDetails",
			draft: {
				...createFlowState().draft,
				artist: {
					...createFlowState().draft.artist,
					id: null,
					legalName: "",
					stageNames: [{
						...createFlowState().draft.artist.stageNames[0],
						name: "",
					}],
				},
				albumImport: {
					...createFlowState().draft.albumImport,
					derivedAlbumTitle: "IGOR",
					derivedTracks: [{ title: "EARFQUAKE", audioKey: "", origin: "local_preview:1" }],
					},
			},
		});
		flow.draft.albumImport.status = "ready";
		flow.draft.albumImport.metadataMatchStatus = "unmatched";
		flow.draft.tracks = [{ id: "track-1", sequence: 1, title: "EARFQUAKE", origin: "local_preview:1" }];
		drawerMocks.state.value.creationFlow = flow;

		mount(MusicCreationFlowDrawer);
		await flushPromises();

		expect(flow.step).toBe("albumDetails");
	});

	it("修改艺术家复用创建表单并提交完整修订", async () => {
		drawerMocks.state.value.creationFlow = createFlowState({
			mode: "edit",
			entity: "artist",
			targetId: "artist-1",
			step: "artist",
		});
		getMusicArtistMock.mockResolvedValue({
			id: "artist-1",
			name: "Jean Grae",
			legal_name: "Tsidi Ibrahim",
			image_url: "https://img.test/jean.jpg",
			nationality: "US",
			birth_date: "1976-11-26",
			birth_date_precision: "day",
			artist_form: "person",
			stage_names_json: '[{"name":"Jean Grae","is_primary":true}]',
			sources: [{ type: "url", url: "https://example.test/jean" }],
			member_groups: { current: [], former: [] },
			entry_status: "open",
		});
		submitArtistRevisionMock.mockResolvedValue({ status: "approved" } as never);

		const wrapper = mount(MusicCreationFlowDrawer);
		await flushPromises();

		expect(
			wrapper.get('[data-testid="music-creation-finish-button"]').text(),
		).toBe("保存");
		expect(drawerMocks.state.value.creationFlow?.draft.artist.source).toBe("");
		expect(drawerMocks.state.value.creationFlow?.draft.artist.existingSources).toEqual([
			{ type: "url", url: "https://example.test/jean" },
		]);
		expect(drawerMocks.state.value.creationFlow?.draft.artist.nationality).toBe(
			"US",
		);
		expect(
			drawerMocks.state.value.creationFlow?.draft.artist.birthDateParts,
		).toEqual({ year: "1976", month: "11", day: "26" });
		if (!drawerMocks.state.value.creationFlow)
			throw new Error("creation flow missing");
		drawerMocks.state.value.creationFlow.draft.artist.source = "修正艺人资料";
		await wrapper
			.get('[data-testid="music-creation-finish-button"]')
			.trigger("click");
		await flushPromises();

		expect(submitArtistRevisionMock).toHaveBeenCalledWith(
			"artist-1",
			expect.objectContaining({
				name: "Jean Grae",
				legal_name: "Tsidi Ibrahim",
				artist_form: "person",
				birth_date: "1976-11-26",
				reason: "修正艺人资料",
				sources: [{ type: "url", url: "https://example.test/jean" }],
			}),
		);
		expect(drawerMocks.refreshArtist).toHaveBeenCalled();
	});

	it("修改专辑无需压缩包即可提交修订", async () => {
		const base = createFlowState();
		drawerMocks.state.value.creationFlow = createFlowState({
			mode: "edit",
			entity: "album",
			targetId: "album-1",
			step: "albumDetails",
			draft: {
				...base.draft,
				albumImport: {
					...base.draft.albumImport,
					importId: null,
					archiveName: "",
				},
			},
		});
		getMusicAlbumMock.mockResolvedValue({
			id: "album-1",
			title: "Attack of the Attacking Things",
			musicbrainz_matched: true,
			cover_url: "https://img.test/album.jpg",
			release_date: "2002-01-01",
			release_date_precision: "day",
			album_type: "album",
			description: "Album bio",
			sources: [{ type: "url", url: "https://example.test/album" }],
			artists: [{ id: "artist-1", name: "Jean Grae" }],
			songs: [
				{
					id: "song-1",
					title: "Track One",
					track_number: 1,
					status: "open",
					artist_credits: [],
				},
			],
		} as never);
		submitAlbumRevisionMock.mockResolvedValue({ status: "approved" } as never);

		const wrapper = mount(MusicCreationFlowDrawer);
		await flushPromises();

		expect(
			wrapper.get('[data-testid="music-creation-finish-button"]').text(),
		).toBe("保存");
		expect(
			drawerMocks.state.value.creationFlow?.draft.albumDetails.source,
		).toBe("");
		expect(
			drawerMocks.state.value.creationFlow?.draft.albumDetails.existingSources,
		).toEqual([{ type: "url", url: "https://example.test/album" }]);
		expect(
			drawerMocks.state.value.creationFlow?.draft.albumDetails.musicBrainzMatched,
		).toBe(true);
		if (!drawerMocks.state.value.creationFlow)
			throw new Error("creation flow missing");
		drawerMocks.state.value.creationFlow.draft.albumDetails.source =
			"修正专辑资料";
		await wrapper
			.get('[data-testid="music-creation-finish-button"]')
			.trigger("click");
		await flushPromises();

		expect(submitAlbumRevisionMock).toHaveBeenCalledWith(
			"album-1",
			expect.objectContaining({
				title: "Attack of the Attacking Things",
				release_date: "2002-01-01",
				reason: "修正专辑资料",
				sources: [{ type: "url", url: "https://example.test/album" }],
			}),
		);
		expect(drawerMocks.refreshAlbum).toHaveBeenCalled();
	});

	it("独立歌曲复用发行表单并通过歌曲修订保存", async () => {
		const base = createFlowState();
		drawerMocks.state.value.creationFlow = createFlowState({
			mode: "edit",
			entity: "song",
			targetId: "song-1",
			step: "albumDetails",
			draft: {
				...base.draft,
				albumImport: { ...base.draft.albumImport, importId: null },
			},
		});
		getMusicSongDetailMock.mockResolvedValue({
			song: {
				id: "song-1",
				title: "Standalone Song",
				description: "Optional description",
				release_type: "single",
				release_date: "2025-01-02",
				release_date_precision: "day",
				cover_url: "https://img.test/song.jpg",
				audio_url: "https://audio.test/song.mp3",
				sources: [{ type: "url", url: "https://example.test/song" }],
				entry_status: "open",
			},
			artists: [
				{ id: "artist-1", name: "Test Artist", role: "primary", position: 1 },
			],
			playable: true,
		} as never);
		submitSongRevisionMock.mockResolvedValue({ status: "approved" } as never);

		const wrapper = mount(MusicCreationFlowDrawer);
		await flushPromises();
		await nextTick();

		expect(wrapper.get('[data-testid="music-creation-finish-button"]').text()).toBe("保存");
		const flow = drawerMocks.state.value.creationFlow;
		if (!flow) throw new Error("creation flow missing");
		expect(flow.draft.albumDetails).toMatchObject({
			title: "Standalone Song",
			bio: "Optional description",
			type: "single",
			source: "",
		});
		expect(flow.draft.tracks).toEqual([
			expect.objectContaining({
				songId: "song-1",
				title: "Standalone Song",
				discNumber: 1,
				sequence: 1,
			}),
		]);
		flow.draft.albumDetails.source = "修正歌曲资料";
		await wrapper
			.get('[data-testid="music-creation-finish-button"]')
			.trigger("click");
		await flushPromises();

		expect(submitSongRevisionMock).toHaveBeenCalledWith(
			"song-1",
			expect.objectContaining({
				title: "Standalone Song",
				description: "Optional description",
				release_type: "single",
				release_date: "2025-01-02",
				sources: [{ type: "url", url: "https://example.test/song" }],
				reason: "修正歌曲资料",
				artist_credits: [
					{
						artist_id: "artist-1",
						position: 1,
						roles: [{ role: "primary" }],
					},
				],
			}),
		);
		expect(drawerMocks.refreshSong).toHaveBeenCalled();
		expect(drawerMocks.routerReplace).toHaveBeenCalledWith(
			"/music/song/song-1",
		);
	});

	it("独立歌曲选择专辑类型时通过转换接口保存", async () => {
		const base = createFlowState();
		drawerMocks.state.value.creationFlow = createFlowState({
			mode: "edit",
			entity: "song",
			targetId: "song-1",
			step: "albumDetails",
			draft: {
				...base.draft,
				albumImport: { ...base.draft.albumImport, importId: null },
			},
		});
		getMusicSongDetailMock.mockResolvedValue({
			song: {
				id: "song-1",
				title: "Standalone Song",
				description: "Optional",
				release_type: "single",
				release_date: "2025-01-02",
				cover_url: "https://img.test/song.jpg",
				audio_url: "https://audio.test/song.mp3",
				sources: [{ type: "url", url: "https://example.test/song" }],
				entry_status: "open",
			},
			artists: [
				{ id: "artist-1", name: "Test Artist", role: "primary", position: 1 },
			],
			playable: true,
		} as never);
		convertMusicSongToAlbumMock.mockResolvedValue({
			entity_type: "album",
			id: "album-2",
		});

		const wrapper = mount(MusicCreationFlowDrawer);
		await flushPromises();
		const flow = drawerMocks.state.value.creationFlow;
		if (!flow) throw new Error("creation flow missing");
		flow.draft.albumDetails.type = "album";
		flow.draft.albumDetails.source = "转换为专辑";
		await nextTick();
		await wrapper
			.get('[data-testid="music-creation-finish-button"]')
			.trigger("click");
		await flushPromises();

		expect(convertMusicSongToAlbumMock).toHaveBeenCalledWith(
			"song-1",
			expect.objectContaining({
				title: "Standalone Song",
				release_type: "album",
				cover_url: "https://img.test/song.jpg",
			}),
		);
		expect(submitSongRevisionMock).not.toHaveBeenCalled();
		expect(drawerMocks.refreshAlbum).toHaveBeenCalled();
		expect(drawerMocks.routerReplace).toHaveBeenCalledWith(
			"/music/album/album-2",
		);
	});

	it("单轨专辑选择 single 时转换为独立歌曲", async () => {
		const base = createFlowState();
		drawerMocks.state.value.creationFlow = createFlowState({
			mode: "edit",
			entity: "album",
			targetId: "album-1",
			step: "albumDetails",
			draft: {
				...base.draft,
				albumImport: { ...base.draft.albumImport, importId: null },
			},
		});
		getMusicAlbumMock.mockResolvedValue({
			id: "album-1",
			title: "One Track",
			cover_url: "https://img.test/album.jpg",
			release_date: "2025-01-02",
			release_date_precision: "day",
			album_type: "album",
			description: "Optional",
			artists: [{ id: "artist-1", name: "Artist" }],
			songs: [
				{
					id: "song-1",
					title: "One Track",
					track_number: 1,
					status: "open",
					artist_credits: [],
				},
			],
		} as never);
		convertMusicAlbumToSongMock.mockResolvedValue({
			entity_type: "song",
			id: "song-1",
		});

		const wrapper = mount(MusicCreationFlowDrawer);
		await flushPromises();
		const flow = drawerMocks.state.value.creationFlow;
		if (!flow) throw new Error("creation flow missing");
		flow.draft.albumDetails.type = "single";
		flow.draft.albumDetails.existingSources = [
			{ type: "url", url: "https://example.test/song" },
		];
		flow.draft.albumDetails.source = "转换为独立歌曲";
		await nextTick();
		await wrapper
			.get('[data-testid="music-creation-finish-button"]')
			.trigger("click");
		await flushPromises();

		expect(convertMusicAlbumToSongMock).toHaveBeenCalledWith(
			"album-1",
			expect.objectContaining({
				title: "One Track",
				release_type: "single",
				cover_url: "https://img.test/album.jpg",
				sources: [{ type: "url", url: "https://example.test/song" }],
				reason: "转换为独立歌曲",
			}),
		);
		expect(submitAlbumRevisionMock).not.toHaveBeenCalled();
		expect(drawerMocks.refreshSong).toHaveBeenCalled();
		expect(drawerMocks.routerReplace).toHaveBeenCalledWith(
			"/music/song/song-1",
		);
	});

	it("预览步骤点击提交后只调用一次 commitMusicAlbumImport", async () => {
		commitMusicAlbumImportMock.mockResolvedValue({
			importId: "import-1",
			status: "committed",
		});
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "preview",
			draft: {
				...createFlowState().draft,
				albumDetails: {
					...createFlowState().draft.albumDetails,
					title: "Imported Album",
				},
				albumImport: {
					...createFlowState().draft.albumImport,
					importId: "import-1",
					status: "ready",
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);

		await wrapper
			.get('[data-testid="music-creation-finish-button"]')
			.trigger("click");
		await flushPromises();

		expect(commitMusicAlbumImportMock).toHaveBeenCalledTimes(1);
		expect(commitMusicAlbumImportMock).toHaveBeenCalledWith(
			"import-1",
			expect.objectContaining({
				artist_id: "artist-seeded",
				artist: expect.objectContaining({
					name: "Seeded Artist",
					legal_name: "Seeded Artist",
					bio: "",
					nationality: "",
					birth_date: "",
					stage_names: [],
					birth_place: "",
				}),
				artists: [
					expect.objectContaining({
						artist_id: "artist-seeded",
						name: "Seeded Artist",
						legal_name: "",
						bio: "",
						stage_names: [],
						birth_place: "",
						nationality: "",
						birth_date: "",
						artist_form: "person",
						active_start_date: "",
						active_end_date: "",
						members: [],
					}),
				],
				artist_source: "https://example.test/seeded-artist",
				album: expect.objectContaining({
					title: "Imported Album",
					description: "",
					album_type: "album",
					release_year: 2020,
					tracks: [{ title: "Default Track", disc_number: 1, track_number: 1 }],
				}),
				album_source: "资料来源",
			}),
		);
		const submittedInput = commitMusicAlbumImportMock.mock.calls[0]?.[1];
		expect(submittedInput.album).not.toHaveProperty("edition_type");
		expect(submittedInput.album).not.toHaveProperty("canonical_album_id");
		expect(submittedInput).toHaveProperty("artist_sources", [
			{ type: "url", url: "https://example.test/seeded-artist" },
		]);
		expect(submittedInput).toHaveProperty("album_sources", [
			{ type: "text", title: "资料来源" },
		]);
		expect(drawerMocks.state.value.creationFlow).toBeNull();
	});

	it("uses the selected primary contributor source when the artist is chosen on album details", async () => {
		commitMusicAlbumImportMock.mockResolvedValue({
			importId: "import-1",
			status: "committed",
		});
		const baseFlow = createFlowState();
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "preview",
			draft: {
				...baseFlow.draft,
				artist: {
					...baseFlow.draft.artist,
					id: "artist-seeded",
				},
				albumImport: {
					...baseFlow.draft.albumImport,
					importId: "import-1",
					status: "ready",
				},
				albumDetails: {
					...baseFlow.draft.albumDetails,
					title: "Kendrick Album",
					contributors: [
						{
							...baseFlow.draft.albumDetails.contributors[0],
							artistId: "artist-kendrick",
							name: "Kendrick Lamar",
							source: "https://example.test/kendrick",
							locked: false,
						},
					],
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);
		await wrapper
			.get('[data-testid="music-creation-finish-button"]')
			.trigger("click");
		await flushPromises();

		expect(commitMusicAlbumImportMock).toHaveBeenCalledWith(
			"import-1",
			expect.objectContaining({
				artist_id: "artist-kendrick",
				artist_source: "https://example.test/kendrick",
				artist_sources: [{ type: "url", url: "https://example.test/kendrick" }],
			}),
		);
	});

	it("提交新艺术家时按后端协议发送阶段名字段", async () => {
		commitMusicAlbumImportMock.mockResolvedValue({
			importId: "import-1",
			status: "committed",
		});
		const baseFlow = createFlowState();
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "preview",
			draft: {
				...baseFlow.draft,
				artist: {
					...baseFlow.draft.artist,
					id: null,
					legalName: "宋冬野",
					stageNames: [
						{
							...baseFlow.draft.artist.stageNames[0],
							name: "宋冬野",
							isPrimary: true,
							startDateText: "2010",
							endDateText: "2026",
						},
					],
				},
				albumImport: {
					...baseFlow.draft.albumImport,
					importId: "import-1",
					status: "ready",
				},
				albumDetails: {
					...baseFlow.draft.albumDetails,
					title: "再想想",
					contributors: [
						{
							...baseFlow.draft.albumDetails.contributors[0],
							artistId: null,
							name: "宋冬野",
						},
					],
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);
		await wrapper
			.get('[data-testid="music-creation-finish-button"]')
			.trigger("click");
		await flushPromises();

		expect(commitMusicAlbumImportMock).toHaveBeenCalledWith(
			"import-1",
			expect.objectContaining({
				artist: expect.objectContaining({
					stage_names: [
						{
							name: "宋冬野",
							is_primary: true,
							start_date_text: "2010",
							end_date_text: "2026",
						},
					],
				}),
				artists: [
					expect.objectContaining({
						name: "宋冬野",
						stage_names: [
							{
								name: "宋冬野",
								is_primary: true,
								start_date_text: "2010",
								end_date_text: "2026",
							},
						],
					}),
				],
				album: expect.objectContaining({ title: "再想想" }),
			}),
		);
		wrapper.unmount();
	});

	it("提交排队后进入导入中心", async () => {
		commitMusicAlbumImportMock.mockResolvedValue({
			importId: "import-1",
			targetAlbumId: "album-1",
			status: "queued",
		});
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "preview",
			draft: {
				...createFlowState().draft,
				albumDetails: {
					...createFlowState().draft.albumDetails,
					title: "Imported Album",
				},
				albumImport: {
					...createFlowState().draft.albumImport,
					status: "ready",
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);
		await wrapper
			.get('[data-testid="music-creation-finish-button"]')
			.trigger("click");
		await flushPromises();

		expect(drawerMocks.routerPush).toHaveBeenCalledWith("/music/imports");
	});

	it("新建艺术家的专辑排队后关闭父流程并进入导入中心", async () => {
		const parentKey = "creation:create:album:new";
		const childKey = `${parentKey}:child:${parentKey}`;
		commitMusicAlbumImportMock.mockResolvedValue({
			importId: "import-1",
			artistId: "artist-created",
			status: "queued",
		});
		const childFlow = createFlowState({
			parentKey,
			step: "preview",
			draft: {
				...createFlowState().draft,
				albumDetails: {
					...createFlowState().draft.albumDetails,
					title: "Created Album",
				},
				albumImport: {
					...createFlowState().draft.albumImport,
					status: "ready",
				},
			},
		});
		drawerMocks.state.value.creationFlow = childFlow;
		drawerMocks.state.value.creationFlows[childKey] = childFlow;

		const wrapper = mount(MusicCreationFlowDrawer, {
			props: {
				layer: {
					key: childKey,
					kind: "creation",
					title: "创建专辑",
					payload: { parentKey, startStep: "albumDetails" },
				},
			},
		});
		await wrapper.get('[data-testid="music-creation-finish-button"]').trigger("click");
		await flushPromises();

		expect(drawerMocks.closeMusicCreationFlow).toHaveBeenCalledWith(parentKey);
		expect(drawerMocks.routerPush).toHaveBeenCalledWith("/music/imports");
	});

	it("提交时不保存本地封面预览，并保留改名曲目的音频文件 ID", async () => {
		commitMusicAlbumImportMock.mockResolvedValue({ importId: "import-1", status: "committed" });
		const base = createFlowState();
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "preview",
			draft: {
				...base.draft,
				albumImport: { ...base.draft.albumImport, status: "ready" },
				albumDetails: { ...base.draft.albumDetails, title: "C4", coverUrl: "https://assets.atoman.org/cover.webp", coverAsset: { url: "blob:https://www.atoman.org/local-cover" } },
				tracks: [{ id: "local-track", title: "用户改名", sequence: 17, importFileId: "file-welcome", originalTitle: "Welcome to C4", titleCustomized: true }],
			},
		});
		const wrapper = mount(MusicCreationFlowDrawer);
		await wrapper.get('[data-testid="music-creation-finish-button"]').trigger("click");
		await flushPromises();
		const input = commitMusicAlbumImportMock.mock.calls[0]?.[1];
		expect(input).toBeDefined();
		expect(input.album).not.toHaveProperty("cover_url");
		expect(input.album.tracks[0]).toMatchObject({ title: "用户改名", file_id: "file-welcome", original_title: "Welcome to C4" });
	});

	it("提交时携带已上传的艺人头像和专辑封面", async () => {
		commitMusicAlbumImportMock.mockResolvedValue({
			importId: "import-1",
			status: "committed",
		});
		const base = createFlowState();
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "preview",
			draft: {
				...base.draft,
				artist: {
					...base.draft.artist,
					id: null,
					avatarUrl:
						"https://assets.atoman.test/music/covers/uploads/avatar.webp",
					legalName: "Kanye Omari West",
					stageNames: [
						{
							...base.draft.artist.stageNames[0],
							name: "Ye",
						},
					],
				},
				albumImport: {
					...base.draft.albumImport,
					importId: "import-1",
					status: "ready",
				},
				albumDetails: {
					...base.draft.albumDetails,
					title: "The College Dropout",
					coverUrl:
						"https://assets.atoman.test/music/covers/uploads/cover.webp",
					contributors: [
						{
							id: "contributor-new",
							artistId: null,
							name: "Ye",
							avatarUrl:
								"https://assets.atoman.test/music/covers/uploads/avatar.webp",
							kind: "person",
							locked: true,
							roles: [{ id: "role-primary", role: "primary", label: "" }],
						},
					],
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);
		await wrapper
			.get('[data-testid="music-creation-finish-button"]')
			.trigger("click");
		await flushPromises();

		expect(commitMusicAlbumImportMock).toHaveBeenCalledWith(
			"import-1",
			expect.objectContaining({
				artist: expect.objectContaining({
					image_url:
						"https://assets.atoman.test/music/covers/uploads/avatar.webp",
				}),
				artists: [
					expect.objectContaining({
						image_url:
							"https://assets.atoman.test/music/covers/uploads/avatar.webp",
					}),
				],
				album: expect.objectContaining({
					cover_url:
						"https://assets.atoman.test/music/covers/uploads/cover.webp",
				}),
			}),
		);
	});

	it("详情完成后进入独立预览步骤，预览展示导入结果并提交", async () => {
		commitMusicAlbumImportMock.mockResolvedValue({
			importId: "import-1",
			status: "committed",
		});
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "albumDetails",
			draft: {
				...createFlowState().draft,
				albumDetails: {
					...createFlowState().draft.albumDetails,
					title: "Preview Album",
				},
				albumImport: {
					...createFlowState().draft.albumImport,
					importId: "import-1",
					status: "ready",
					metadataMatchingStarted: true,
					metadataMatchStatus: "matched",
					coverUrl: "https://img.test/cover.jpg",
					metadataSourceUrl: "https://musicbrainz.org/release/release-id",
					derivedTracks: [
						{ title: "Preview Track", audioKey: "audio-1", origin: "import" },
					],
					files: [
						{
							fileId: "file-failed",
							relativePath: "broken.mp3",
							fileName: "broken.mp3",
							role: "audio",
							detectedFormat: "mp3",
							size: 1,
							uploadStatus: "failed",
							processingStatus: "failed",
							discNumber: 1,
							trackNumber: 1,
							title: "",
							errorMessage: "上传失败",
						},
					],
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);
		await wrapper.get('[data-testid="artist-next-button"]').trigger("click");
		await flushPromises();

		expect(drawerMocks.state.value.creationFlow?.step).toBe("preview");
		await vi.dynamicImportSettled();
		await nextTick();
		expect(
			wrapper.get('[data-testid="album-import-preview-step"]').text(),
		).toContain("Preview Track");
		expect(
			wrapper
				.get('[data-testid="album-import-metadata-source"] a')
				.attributes("href"),
		).toBe("https://musicbrainz.org/release/release-id");
		expect(wrapper.get('img[alt="专辑封面预览"]').attributes("src")).toBe(
			"https://img.test/default-cover.jpg",
		);
		expect(wrapper.text()).toContain("broken.mp3");

		await wrapper
			.get('[data-testid="music-creation-finish-button"]')
			.trigger("click");
		await flushPromises();
		expect(commitMusicAlbumImportMock).toHaveBeenCalledWith(
			"import-1",
			expect.any(Object),
		);
	});

	it("导入在处理中时仍可从详情进入预览", async () => {
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "albumDetails",
			draft: {
				...createFlowState().draft,
				albumDetails: {
					...createFlowState().draft.albumDetails,
					title: "Still Processing",
				},
				albumImport: {
					...createFlowState().draft.albumImport,
					importId: "import-1",
					status: "extracting",
					stage: "extracting",
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);
		const nextButton = wrapper.get('[data-testid="artist-next-button"]');

		expect(nextButton.attributes("disabled")).toBeUndefined();
		expect(nextButton.text()).toBe("继续");
		await nextButton.trigger("click");

		expect(drawerMocks.state.value.creationFlow?.step).toBe("preview");
	});

	it.each([
		["uploading", [{ fileId: "file-1", uploadStatus: "uploading" }]],
		["extracting", []],
	] as const)(
		"%s 状态可提前提交且不重复完成上传会话",
		async (status, files) => {
			commitMusicAlbumImportMock.mockResolvedValue({
				importId: "import-1",
				status,
				files,
			});
			drawerMocks.state.value.creationFlow = createFlowState({
				step: "preview",
				draft: {
					...createFlowState().draft,
					albumDetails: {
						...createFlowState().draft.albumDetails,
						title: "Background Upload Album",
					},
					albumImport: {
						...createFlowState().draft.albumImport,
						importId: "import-1",
						status,
					},
				},
			});

			const wrapper = mount(MusicCreationFlowDrawer);
			const finishButton = wrapper.get(
				'[data-testid="music-creation-finish-button"]',
			);
			expect(finishButton.attributes("disabled")).toBeUndefined();

			await finishButton.trigger("click");
			await flushPromises();

			expect(commitMusicAlbumImportMock).toHaveBeenCalledWith(
				"import-1",
				expect.any(Object),
			);
			expect(completeMusicAlbumImportSessionMock).not.toHaveBeenCalled();
			expect(drawerMocks.closeMusicCreationFlow).toHaveBeenCalled();
			expect(drawerMocks.routerPush).toHaveBeenCalledWith("/music/imports");
		},
	);

	it("提前提交时所有文件已上传则立即完成上传会话并进入导入中心", async () => {
		commitMusicAlbumImportMock.mockResolvedValue({
			importId: "import-1",
			status: "uploading",
			files: [{ fileId: "file-1", uploadStatus: "uploaded" }],
		});
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "preview",
			draft: {
				...createFlowState().draft,
				albumDetails: {
					...createFlowState().draft.albumDetails,
					title: "Uploaded Album",
				},
				albumImport: {
					...createFlowState().draft.albumImport,
					importId: "import-1",
					status: "uploading",
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);
		await wrapper
			.get('[data-testid="music-creation-finish-button"]')
			.trigger("click");
		await flushPromises();

		expect(completeMusicAlbumImportSessionMock).toHaveBeenCalledTimes(1);
		expect(completeMusicAlbumImportSessionMock).toHaveBeenCalledWith(
			"import-1",
		);
		expect(drawerMocks.routerPush).toHaveBeenCalledWith("/music/imports");
	});

	it("从已有艺术家进入时提交 artist_id 复用现有艺术家", async () => {
		commitMusicAlbumImportMock.mockResolvedValue({
			importId: "import-1",
			status: "committed",
		});
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "preview",
			draft: {
				...createFlowState().draft,
				artist: {
					...createFlowState().draft.artist,
					id: "artist-existing",
					legalName: "",
					stageNames: [
						{
							id: "stage-name-primary",
							name: "",
							isPrimary: true,
							startDateParts: {
								year: "",
								month: "",
								day: "",
							},
							endDateParts: {
								year: "",
								month: "",
								day: "",
							},
							startDateText: "",
							endDateText: "",
						},
					],
				},
				albumImport: {
					...createFlowState().draft.albumImport,
					importId: "import-1",
					status: "ready",
				},
				albumDetails: {
					...createFlowState().draft.albumDetails,
					title: "Graduation",
					contributors: [
						{
							...createFlowState().draft.albumDetails.contributors[0],
							artistId: "artist-existing",
						},
					],
					releaseDateParts: {
						year: "2007",
						month: "",
						day: "",
					},
					releaseYear: "",
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);

		await wrapper
			.get('[data-testid="music-creation-finish-button"]')
			.trigger("click");
		await flushPromises();

		expect(commitMusicAlbumImportMock).toHaveBeenCalledWith(
			"import-1",
			expect.objectContaining({
				artist_id: "artist-existing",
				artist: expect.objectContaining({
					name: "",
					legal_name: "",
					bio: "",
					nationality: "",
					birth_date: "",
					stage_names: [],
					birth_place: "",
				}),
				artists: [
					expect.objectContaining({
						artist_id: "artist-existing",
						name: "Seeded Artist",
						legal_name: "",
						bio: "",
						stage_names: [],
						birth_place: "",
						nationality: "",
						birth_date: "",
						artist_form: "person",
						active_start_date: "",
						active_end_date: "",
						members: [],
					}),
				],
				artist_source: "https://example.test/seeded-artist",
				album: expect.objectContaining({
					title: "Graduation",
					description: "",
					album_type: "album",
					release_year: 2007,
					tracks: [{ title: "Default Track", disc_number: 1, track_number: 1 }],
				}),
				album_source: "资料来源",
			}),
		);
	});

	it("独立创作者层完成时回填父级而不是切换同层步骤", async () => {
		const child = createFlowState({ step: "artist", entity: "artist", parentKey: "parent", contributorLayer: true, editingContributorId: "temp" });
		child.draft.albumDetails.contributors = [{
			id: "temp", artistId: null, name: "初始名字", avatarUrl: "", kind: "person", locked: false,
			newArtistDraft: createEmptyMusicArtistDraft({ name: "新艺术家" }),
			roles: [{ id: "primary", role: "primary", label: "" }],
		}];
		drawerMocks.state.value.creationFlow = child;
		const wrapper = mount(MusicCreationFlowDrawer);
		expect(wrapper.get('[data-testid="artist-next-button"]').text()).toBe("完成创作者");
		await wrapper.get('[data-testid="artist-next-button"]').trigger("click");
		await flushPromises();
		expect(drawerMocks.completeMusicContributorFlow).toHaveBeenCalledWith(child);
		expect(child.draft.albumDetails.contributors[0].name).toBe("新艺术家");
		expect(child.step).toBe("artist");
		expect(child.editingContributorId).toBe("temp");
		expect(createMusicArtistMock).not.toHaveBeenCalled();
	});

	it("非主创作者只填写名称即可返回专辑草稿", async () => {
		const base = createFlowState();
		const contributor = {
			id: "new-contributor-producer",
			artistId: null,
			name: "New Producer",
			avatarUrl: "",
			kind: "person" as const,
			locked: false,
			newArtistDraft: createEmptyMusicArtistDraft({ name: "New Producer" }),
			roles: [{ id: "role-producer", role: "producer" as const, label: "" }],
		};
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "artist",
			draft: {
				...base.draft,
				albumDetails: {
					...base.draft.albumDetails,
					contributors: [...base.draft.albumDetails.contributors, contributor],
				},
			},
			editingContributorId: contributor.id,
		});

		const wrapper = mount(MusicCreationFlowDrawer);
		await wrapper.get('[data-testid="artist-next-button"]').trigger("click");
		await flushPromises();

		expect(drawerMocks.state.value.creationFlow?.step).toBe("albumDetails");
		expect(drawerMocks.state.value.creationFlow?.editingContributorId).toBeNull();
		expect(
			drawerMocks.state.value.creationFlow?.draft.albumDetails.contributors.find(
				(item) => item.id === contributor.id,
			)?.name,
		).toBe("New Producer");
	});

	it("提交多个新创作者时分别使用各自的资料草稿", async () => {
		commitMusicAlbumImportMock.mockResolvedValue({
			importId: "import-1",
			status: "committed",
		});
		const base = createFlowState();
		const producerDraft = createEmptyMusicArtistDraft({
			name: "Producer One",
			legalName: "Producer One Legal",
		});
		producerDraft.bio = "Producer bio";
		const writerDraft = createEmptyMusicArtistDraft({
			name: "Writer Two",
			legalName: "Writer Two Legal",
		});
		writerDraft.nationality = "US";
		const newContributors = [
			{
				id: "new-producer",
				artistId: null,
				name: "Producer One",
				avatarUrl: "",
				kind: "person" as const,
				locked: false,
				newArtistDraft: producerDraft,
				roles: [{ id: "role-producer", role: "producer" as const, label: "" }],
			},
			{
				id: "new-writer",
				artistId: null,
				name: "Writer Two",
				avatarUrl: "",
				kind: "person" as const,
				locked: false,
				newArtistDraft: writerDraft,
				roles: [{ id: "role-writer", role: "writer" as const, label: "" }],
			},
		];
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "preview",
			draft: {
				...base.draft,
				albumImport: {
					...base.draft.albumImport,
					status: "ready",
				},
				albumDetails: {
					...base.draft.albumDetails,
					title: "Credit Test Album",
					contributors: [...base.draft.albumDetails.contributors, ...newContributors],
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);
		await wrapper.get('[data-testid="music-creation-finish-button"]').trigger("click");
		await flushPromises();

		const input = commitMusicAlbumImportMock.mock.calls[0]?.[1];
		expect(input.artists).toEqual(expect.arrayContaining([
			expect.objectContaining({
				name: "Producer One",
				legal_name: "Producer One Legal",
				bio: "Producer bio",
			}),
			expect.objectContaining({
				name: "Writer Two",
				legal_name: "Writer Two Legal",
				nationality: "US",
			}),
		]));
	});

	it("填写发行日期时会同时提交 release_date 和推导后的 release_year", async () => {
		commitMusicAlbumImportMock.mockResolvedValue({
			importId: "import-1",
			status: "committed",
		});
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "preview",
			draft: {
				...createFlowState().draft,
				albumImport: {
					...createFlowState().draft.albumImport,
					importId: "import-1",
					status: "ready",
				},
				albumDetails: {
					...createFlowState().draft.albumDetails,
					title: "Late Registration",
					releaseDateParts: {
						year: "2005",
						month: "08",
						day: "30",
					},
					releaseDate: "1999-01-01",
					releaseYear: "1999",
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);

		await wrapper
			.get('[data-testid="music-creation-finish-button"]')
			.trigger("click");
		await flushPromises();

		expect(commitMusicAlbumImportMock).toHaveBeenCalledWith(
			"import-1",
			expect.objectContaining({
				artist_id: "artist-seeded",
				artist: expect.objectContaining({
					name: "Seeded Artist",
					legal_name: "Seeded Artist",
					bio: "",
					nationality: "",
					birth_date: "",
					stage_names: [],
					birth_place: "",
				}),
				artists: [
					expect.objectContaining({
						artist_id: "artist-seeded",
						name: "Seeded Artist",
						legal_name: "",
						bio: "",
						stage_names: [],
						birth_place: "",
						nationality: "",
						birth_date: "",
						artist_form: "person",
						active_start_date: "",
						active_end_date: "",
						members: [],
					}),
				],
				artist_source: "https://example.test/seeded-artist",
				album: expect.objectContaining({
					title: "Late Registration",
					description: "",
					album_type: "album",
					release_date: "2005-08-30",
					release_year: 2005,
					tracks: [{ title: "Default Track", disc_number: 1, track_number: 1 }],
				}),
				album_source: "资料来源",
			}),
		);
	});

	it("提交时保留艺术家和专辑的补充信息", async () => {
		commitMusicAlbumImportMock.mockResolvedValue({
			importId: "import-1",
			status: "committed",
		});
		const base = createFlowState();
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "preview",
			draft: {
				...base.draft,
				artist: {
					...base.draft.artist,
					id: null,
					legalName: "Tahliah Debrett Barnett",
					nationality: "英国",
					birthDateParts: { year: "1988", month: "01", day: "16" },
					bio: "英国歌手",
					source: "https://example.com/artist",
					stageNames: [
						{ ...base.draft.artist.stageNames[0], name: "FKA twigs" },
					],
				},
				albumImport: {
					...base.draft.albumImport,
					importId: "import-1",
					status: "ready",
				},
				albumDetails: {
					...base.draft.albumDetails,
					title: "LP1",
					type: "ep",
					bio: "首张录音室专辑",
					source: "https://example.com/album",
					contributors: [
						{
							id: "new-artist",
							artistId: null,
							name: "FKA twigs",
							avatarUrl: "",
							kind: "person",
							locked: true,
							roles: [{ id: "role-primary", role: "primary", label: "" }],
						},
					],
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);
		await wrapper
			.get('[data-testid="music-creation-finish-button"]')
			.trigger("click");
		await flushPromises();

		expect(commitMusicAlbumImportMock).toHaveBeenCalledWith(
			"import-1",
			expect.objectContaining({
				artist: expect.objectContaining({
					bio: "英国歌手",
					nationality: "英国",
					birth_date: "1988-01-16",
				}),
				artists: [
					expect.objectContaining({
						bio: "英国歌手",
						nationality: "英国",
						birth_date: "1988-01-16",
					}),
				],
				artist_source: "https://example.com/artist",
				album: expect.objectContaining({
					description: "首张录音室专辑",
					album_type: "ep",
				}),
				album_source: "https://example.com/album",
			}),
		);
	});

	it("提交时按当前曲目顺序重新生成连续 track_number", async () => {
		commitMusicAlbumImportMock.mockResolvedValue({
			importId: "import-1",
			status: "committed",
		});
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "preview",
			draft: {
				...createFlowState().draft,
				albumImport: {
					...createFlowState().draft.albumImport,
					importId: "import-1",
					status: "ready",
				},
				albumDetails: {
					...createFlowState().draft.albumDetails,
					title: "Dragged Album",
				},
				tracks: [
					{ id: "track-9", songId: "song-outro", audioKey: "audio-outro", sequence: 9, title: "Outro" },
					{ id: "track-3", songId: "song-intro", audioKey: "audio-intro", sequence: 3, title: "Intro" },
					{
						id: "track-5",
						songId: "song-middle",
						audioKey: "audio-middle",
						sequence: 5,
						title: "Middle",
					},
				],
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);

		await wrapper
			.get('[data-testid="music-creation-finish-button"]')
			.trigger("click");
		await flushPromises();

		expect(commitMusicAlbumImportMock).toHaveBeenCalledWith(
			"import-1",
			expect.objectContaining({
				artists: [
					expect.objectContaining({
						artist_id: "artist-seeded",
					}),
				],
				album: expect.objectContaining({
					title: "Dragged Album",
					tracks: [
						{
							song_id: "song-outro",
							audio_key: "audio-outro",
							title: "Outro",
							disc_number: 1,
							track_number: 1,
						},
						{
							song_id: "song-intro",
							audio_key: "audio-intro",
							title: "Intro",
							disc_number: 1,
							track_number: 2,
						},
						{
							song_id: "song-middle",
							audio_key: "audio-middle",
							title: "Middle",
							disc_number: 1,
							track_number: 3,
						},
					],
				}),
			}),
		);
	});

	it("提交流里会带上多个创作者，并保留锁定的新艺人", async () => {
		commitMusicAlbumImportMock.mockResolvedValue({
			importId: "import-1",
			status: "committed",
		});
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "preview",
			draft: {
				...createFlowState().draft,
				artist: {
					...createFlowState().draft.artist,
					id: null,
					kind: "group",
					legalName: "",
					stageNames: [
						{
							...createFlowState().draft.artist.stageNames[0],
							name: "Sweet Trip",
						},
					],
				},
				albumImport: {
					...createFlowState().draft.albumImport,
					importId: "import-1",
					status: "ready",
				},
				albumDetails: {
					...createFlowState().draft.albumDetails,
					title: "You Will Never Know Why",
					contributors: [
						{
							id: "contributor-new-artist",
							artistId: null,
							name: "Sweet Trip",
							avatarUrl: "",
							kind: "group",
							locked: true,
							roles: [{ id: "role-primary", role: "primary", label: "" }],
						},
						{
							id: "contributor-artist-2",
							artistId: "artist-2",
							name: "Roby Burgos",
							avatarUrl: "",
							kind: "person",
							locked: false,
							roles: [{ id: "role-featured", role: "featured", label: "" }],
						},
					],
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);

		await wrapper
			.get('[data-testid="music-creation-finish-button"]')
			.trigger("click");
		await flushPromises();

		expect(commitMusicAlbumImportMock).toHaveBeenCalledWith(
			"import-1",
			expect.objectContaining({
				artists: [
					expect.objectContaining({
						artist_id: "",
						name: "Sweet Trip",
						artist_form: "group",
					}),
					expect.objectContaining({
						artist_id: "artist-2",
						name: "Roby Burgos",
					}),
				],
			}),
		);
	});

	it("处理失败后保留本地填写的专辑资料和曲目", async () => {
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "albumDetails",
			draft: {
				...createFlowState().draft,
				albumDetails: {
					...createFlowState().draft.albumDetails,
					title: "Original Album",
					source: "Manual source",
				},
				tracks: [{ id: "local-1", sequence: 1, title: "Original Track" }],
				albumImport: {
					...createFlowState().draft.albumImport,
					status: "needs_attention",
					stage: "failed",
					errorMessage: "处理失败",
					derivedTracks: [],
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);
		await flushPromises();

		const flow = drawerMocks.state.value.creationFlow;
		expect(flow?.draft.albumDetails.title).toBe("Original Album");
		expect(flow?.draft.albumDetails.source).toBe("Manual source");
		expect(flow?.draft.tracks).toEqual([
			{ id: "local-1", sequence: 1, title: "Original Track" },
		]);

		wrapper.unmount();
	});

	it("ready import 不会覆盖已经手动调整过的曲目", async () => {
		const wrapper = mount(MusicCreationFlowDrawer);

		drawerMocks.state.value.creationFlow = createFlowState({
			tracksCustomized: true,
			draft: {
				...createFlowState().draft,
				tracks: [
					{ id: "manual-1", sequence: 1, title: "Manual Intro" },
					{ id: "manual-2", sequence: 2, title: "Manual Outro" },
				],
				albumImport: {
					...createFlowState().draft.albumImport,
					status: "ready",
					derivedAlbumTitle: "Imported Album",
					derivedCover: "https://img.test/cover.jpg",
					derivedTracks: [
						{ title: "Imported A", audioKey: "audio-a", origin: "import" },
						{ title: "Imported B", audioKey: "audio-b", origin: "import" },
					],
				},
			},
		});

		await flushPromises();

		const flow = drawerMocks.state.value.creationFlow;
		expect(flow?.draft.albumDetails.title).toBe("Imported Album");
		expect(flow?.draft.albumDetails.coverUrl).toBe(
			"https://img.test/cover.jpg",
		);
		expect(flow?.draft.albumImport.derivedCover).toBe(
			"https://img.test/cover.jpg",
		);
		expect(flow?.draft.tracks).toEqual([
			{ id: "manual-1", sequence: 1, title: "Manual Intro" },
			{ id: "manual-2", sequence: 2, title: "Manual Outro" },
		]);

		wrapper.unmount();
	});

	it("编辑资料加载完成后未修改内容，关闭不提示未保存", async () => {
		const base = createFlowState();
		drawerMocks.state.value.creationFlow = createFlowState({
			mode: "edit",
			entity: "album",
			targetId: "album-unchanged",
			step: "albumDetails",
			draft: {
				...base.draft,
				albumImport: {
					...base.draft.albumImport,
					importId: null,
					archiveName: "",
				},
			},
		});
		getMusicAlbumMock.mockResolvedValue({
			id: "album-unchanged",
			title: "Unchanged Album",
			cover_url: "https://img.test/album.jpg",
			release_date: "2002-01-01",
			release_date_precision: "day",
			album_type: "album",
			description: "Album bio",
			artists: [{ id: "artist-1", name: "Artist" }],
			songs: [{
				id: "song-1",
				title: "Track One",
				track_number: 1,
				status: "open",
				artist_credits: [],
			}],
		} as never);

		const wrapper = mount(MusicCreationFlowDrawer);
		await flushPromises();
		await wrapper.get('[data-testid="music-creation-close-button"]').trigger("click");

		expect(drawerMocks.closeMusicCreationFlow).toHaveBeenCalled();
		expect(wrapper.getComponent({ name: "PConfirm" }).props("show")).toBe(false);
	});

	it("仅填写新的生日分段字段时，关闭前仍会视为有未保存内容", async () => {
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "artist",
			draft: {
				...createFlowState().draft,
				albumImport: {
					...createFlowState().draft.albumImport,
					archiveName: "",
				},
				artist: {
					...createFlowState().draft.artist,
					legalName: "",
					stageNames: [
						{
							...createFlowState().draft.artist.stageNames[0],
							name: "",
						},
					],
					birthDateParts: {
						year: "2001",
						month: "06",
						day: "08",
					},
					birthDate: "",
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);

		await wrapper
			.get('[data-testid="music-creation-close-button"]')
			.trigger("click");
		await flushPromises();

		const confirm = wrapper.getComponent({ name: "PConfirm" });
		expect(confirm.props("show")).toBe(true);
		expect(confirm.props("abovePlayer")).toBe(true);
		expect(drawerMocks.closeMusicCreationFlow).not.toHaveBeenCalled();

		confirm.vm.$emit("cancel");
		await flushPromises();
		expect(confirm.props("show")).toBe(false);
		expect(drawerMocks.closeMusicCreationFlow).not.toHaveBeenCalled();
	});

	it("提交失败时保留抽屉并显示错误", async () => {
		commitMusicAlbumImportMock.mockRejectedValue(new Error("commit failed"));
		drawerMocks.state.value.creationFlow = createFlowState({
			step: "preview",
			draft: {
				...createFlowState().draft,
				albumDetails: {
					...createFlowState().draft.albumDetails,
					title: "Failure Album",
				},
				albumImport: {
					...createFlowState().draft.albumImport,
					importId: "import-1",
					status: "ready",
				},
			},
		});

		const wrapper = mount(MusicCreationFlowDrawer);

		await wrapper
			.get('[data-testid="music-creation-finish-button"]')
			.trigger("click");
		await flushPromises();

		expect(commitMusicAlbumImportMock).toHaveBeenCalledTimes(1);
		expect(drawerMocks.closeMusicCreationFlow).not.toHaveBeenCalled();
		expect(drawerMocks.state.value.creationFlow).not.toBeNull();
		expect(
			wrapper.get('[data-testid="music-creation-error"]').text(),
		).toContain("commit failed");
	});

	it("owns horizontal scoped progress nav styles inside MusicCreationProgressNav", () => {
		const navSource = readFileSync(
			resolve(__dirname, "../../../../src/components/music/MusicCreationProgressNav.vue"),
			"utf8",
		);
		const drawerCssSource = readFileSync(
			resolve(__dirname, "../../../../src/components/music/musicCreationFlowDrawer.css"),
			"utf8",
		);
		expect(navSource).toContain("<style scoped>");
		expect(navSource).toContain("list-style: none;");
		expect(navSource).toContain("display: flex;");
		expect(navSource).toContain(".creation-progress__index");
		expect(drawerCssSource).not.toContain(".creation-progress");
	});
});
