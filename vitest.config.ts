import path from "node:path";
import { defineConfig } from "vitest/config";
import vue from "@vitejs/plugin-vue";

// 保证异步编辑器和测试代码使用同一套 ESM 实例，避免跨 CJS/ESM 的 instanceof 失败。
const runtimeAliases = {
	'@codemirror/state': path.resolve(__dirname, 'node_modules/@codemirror/state/dist/index.js'),
	'@codemirror/view': path.resolve(__dirname, 'node_modules/@codemirror/view/dist/index.js'),
	'@codemirror/language': path.resolve(__dirname, 'node_modules/@codemirror/language/dist/index.js'),
	'pdfjs-dist/legacy/build/pdf.worker.mjs?url': path.resolve(__dirname, 'tests/unit/fixtures/pdfWorkerUrl.ts'),
	'node-unrar-js/dist/js/unrar.wasm?url': path.resolve(__dirname, 'tests/unit/fixtures/unrarWasmUrl.ts'),
	'maplibre-gl/dist/maplibre-gl-worker.mjs?url': path.resolve(__dirname, 'tests/unit/fixtures/maplibreWorkerUrl.ts'),
};

// Test workers must not inherit a production Vue runtime from the shell.
process.env.NODE_ENV = "test";

export const nodeOnlyTests = [
	"tests/unit/api/{client,dm,feedMembership,musicV1,musicV1.album-import-v2,musicV1.lyrics,musicV1.starred.integration,podcast-comments,references,transport,upload,useApi-contract,userProfile}.spec.ts",
	"tests/unit/components/AppTopbar.auth-loading.spec.ts",
	"tests/unit/composables/{useCommentDraft,useComments,useContentLifecycle,useGlobalSearch,useInteractions,useMarkdownRenderer.styles,useMediaCreationSteps,useMusicFavoritePlaylist,useMusicLyrics,useMusicRouteSelection,usePendingMusicLyricsAnnotations,useRequestGeneration,useVideoBookmarks,useVideoDeepLink}.spec.ts",
	"tests/unit/config/*.spec.ts",
	"tests/unit/e2e/*.spec.ts",
	"tests/unit/functions/*.spec.ts",
	"tests/unit/references/*.spec.ts",
	"tests/unit/router/{musicRoutes,routes,shortNoteRoutes,siteContext,studioRoutes}.spec.ts",
	"tests/unit/services/*.spec.ts",
	"tests/unit/stores/{adminFeedFulltext,dm,forum.topic-race,notification,playerPodcastAdapter}.spec.ts",
	"tests/unit/system/{ContentLayouts.sidebar,blog-layering,feed-item-actions-layering,feed-layering,feed-presentation-layering,layering-imports,media-editor-upload-layering,music-api-layering,navigation.contract,post-editor-layering,runtime-loading.contract,timeline-home-layering}.spec.ts",
	"tests/unit/ui/{design-system-contract,module-style-contract,music-shell-ui-compliance,overlay-layer-contract,ui-guidelines}.spec.ts",
	"tests/unit/utils/{audioWaveform,blogCollectionSelection,debateReferences,feedSourcePresentation,feedSubscriptions,feedTimelineQuery,logger,mediaUrl,musicImportDisplay,musicLyrics,musicLyricsDraft,musicLyricsVersionDiff,musicMedia,musicRecommendations,musicRedirect,resourceReferences}.spec.ts",
	"tests/unit/views/blog/{PostEditorView.layout,ShortNoteTimelineView}.spec.ts",
];

const jsdomOnlyTests = [
	"tests/unit/components/feed/{FeedArticleSheet,FeedContentFeedback,FeedReaderContent,FeedSourceIdentityCard}.spec.ts",
	"tests/unit/components/music/MusicCreationAlbumImportStep.spec.ts",
	"tests/unit/composables/useMarkdownRenderer.sanitize.spec.ts",
	"tests/unit/system/PSheet.spec.ts",
	"tests/unit/views/feed/FeedView.spec.ts",
	"tests/unit/views/system/GuidelinesView.sanitize.spec.ts",
	"tests/unit/views/video/VideoEditorView.spec.ts",
];

export default defineConfig({
	plugins: [vue()],
	resolve: {
		alias: {
			...runtimeAliases,
			"@": path.resolve(__dirname, "./src"),
			"@mobile": path.resolve(__dirname, "./apps/mobile"),
			"@atoman/module-config": path.resolve(
				__dirname,
				"./packages/module-config/src/index.ts",
			),
			"@atoman/api-client": path.resolve(
				__dirname,
				"./packages/api-client/src/index.ts",
			),
		},
	},
	test: {
		maxWorkers: 4,
		projects: [
			{
				plugins: [vue()],
				resolve: {
					alias: {
						...runtimeAliases,
						"@": path.resolve(__dirname, "./src"),
						"@mobile": path.resolve(__dirname, "./apps/mobile"),
						"@atoman/module-config": path.resolve(
							__dirname,
							"./packages/module-config/src/index.ts",
						),
						"@atoman/api-client": path.resolve(
							__dirname,
							"./packages/api-client/src/index.ts",
						),
					},
				},
				test: {
					server: { deps: { inline: [/@codemirror\//, /y-codemirror.next/] } },
					name: "node-contracts",
					environment: "node",
					env: { NODE_ENV: "test" },
					globals: true,
					setupFiles: ["./tests/unit/setup-node.ts"],
					include: nodeOnlyTests,
				},
			},
			{
				plugins: [vue()],
				resolve: {
					alias: {
						...runtimeAliases,
						"@": path.resolve(__dirname, "./src"),
						"@mobile": path.resolve(__dirname, "./apps/mobile"),
						"@atoman/module-config": path.resolve(
							__dirname,
							"./packages/module-config/src/index.ts",
						),
						"@atoman/api-client": path.resolve(
							__dirname,
							"./packages/api-client/src/index.ts",
						),
						"node-unrar-js/esm/js/unrar.wasm?url": path.resolve(
							__dirname,
							"./tests/unit/fixtures/unrarWasmUrl.ts",
						),
					},
				},
				test: {
					server: { deps: { inline: [/@codemirror\//, /y-codemirror.next/] } },
					name: "happy-dom",
					environment: "happy-dom",
					env: { NODE_ENV: "test" },
					globals: true,
					setupFiles: ["./tests/unit/setup.ts"],
					include: ["tests/unit/**/*.spec.ts", "src/**/*.spec.ts"],
					exclude: [...nodeOnlyTests, ...jsdomOnlyTests],
					clearMocks: true,
					restoreMocks: true,
					mockReset: true,
				},
			},
			{
				plugins: [vue()],
				resolve: {
					alias: {
						...runtimeAliases,
						"@": path.resolve(__dirname, "./src"),
						"@mobile": path.resolve(__dirname, "./apps/mobile"),
						"@atoman/module-config": path.resolve(
							__dirname,
							"./packages/module-config/src/index.ts",
						),
						"@atoman/api-client": path.resolve(
							__dirname,
							"./packages/api-client/src/index.ts",
						),
					},
				},
				test: {
					server: { deps: { inline: [/@codemirror\//, /y-codemirror.next/] } },
					name: "jsdom",
					environment: "jsdom",
					env: { NODE_ENV: "test" },
					globals: true,
					setupFiles: ["./tests/unit/setup.ts"],
					include: jsdomOnlyTests,
					clearMocks: true,
					restoreMocks: true,
					mockReset: true,
				},
			},
		],
	},
});
