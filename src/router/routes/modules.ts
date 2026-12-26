import type { RouteRecordRaw } from "vue-router";
import type { ModuleRoomKey } from "@/config/moduleRooms";
import { settingRoutes } from "@/router/routes/settings";

const videoHomeView = () => import("@/views/video/VideoHomeView.vue");
const videoDetailRouteSheet = () => import("@/views/video/VideoDetailRouteSheet.vue");
const feedRecommendedView = () => import("@/views/feed/FeedRecommendedView.vue");
const booksHomeView = () => import("@/views/books/BooksDiscoverView.vue");
const bookCatalogSheet = () => import("@/views/books/BookCatalogRouteSheet.vue");
const forumHomeView = () => import("@/views/forum/ForumHomeView.vue");
const forumTopicRouteSheet = () => import("@/views/forum/ForumTopicRouteSheet.vue");
const podcastHomeView = () => import("@/views/podcast/PodcastHomeView.vue");
const podcastEpisodeRouteSheet = () => import("@/views/podcast/PodcastEpisodeRouteSheet.vue");
const moviesHomeView = () => import("@/views/movies/MoviesHomeView.vue");
const moviesDetailSheet = () => import("@/views/movies/MoviesDetailSheet.vue");

function musicBookmarksPath(path: string) {
	return path.startsWith("/music/") ? "/music/bookmarks" : "/bookmarks";
}

export function commonModuleRoutes(): RouteRecordRaw[] {
	return [
		{
			path: "/login",
			component: () => import("@/views/auth/LoginView.vue"),
			meta: { authLayout: true, guestOnly: true },
		},
		{
			path: "/register",
			component: () => import("@/views/auth/LoginView.vue"),
			meta: { authLayout: true, guestOnly: true },
		},
		{
			path: "/forgot-password",
			component: () => import("@/views/auth/ForgotPasswordView.vue"),
			meta: { authLayout: true, guestOnly: true },
		},
		{
			path: "/:pathMatch(.*)*",
			component: () => import("@/views/system/NotFoundView.vue"),
		},
	];
}

const oracleHomeView = () => import("@/views/oracle/OracleHomeView.vue");

export const moduleFeatureRoutes: Record<ModuleRoomKey, RouteRecordRaw[]> = {
    oracle: [{
        path: "/", component: () => import("@/views/oracle/OracleLayout.vue"), meta: { hasSidebar: true },
        children: [
            { path: "", component: oracleHomeView, meta: { restoreSession: true } },
            ...["catalog","practice","research","profile","entry"].map(path => ({path,component:oracleHomeView,meta:{restoreSession:true}})),
        ],
    }],
    movies: [{
        path: "/",
        component: () => import("@/views/movies/MoviesLayout.vue"),
        meta: { hasSidebar: true },
        children: [
            { path: "", component: moviesHomeView },
            ...["film","tv","people","rankings","lists"].map(path => ({path,component: moviesHomeView})),
            ...["work","person","list"].map(kind => ({path: kind+"/:id", components:{default: moviesHomeView, overlay: moviesDetailSheet},meta:{restoreSession:true,routeOverlay:true}})),
            {path:"me",component:moviesHomeView,meta:{requiresAuth:true}},
            {path:"manage",redirect:"/movies"},
        ],
    }],
	papers: [
		{ path: "/", component: () => import("@/views/papers/PapersHomeView.vue"), meta: { restoreSession: true } },
		{ path: "/invite", component: () => import("@/views/papers/PaperInviteView.vue"), meta: { restoreSession: true } },
		{ path: "/:projectId", component: () => import("@/views/papers/PaperWorkspaceView.vue"), meta: { playerPresentation: "topbar", requiresAuth: true, hideFooter: true, hideShortcutTrigger: true } },
	],
	blog: [
		{
			path: "/",
			component: () => import("@/views/blog/BlogLayout.vue"),
			meta: { hasSidebar: true },
			children: [
				{ path: "", component: () => import("@/views/blog/BlogHomeView.vue") },
				{ path: "articles", component: () => import("@/views/blog/BlogArticlesView.vue") },
				{
					path: "notes",
					component: () => import("@/views/blog/ShortNoteTimelineView.vue"),
				},
				{
					path: "notes/:id",
					component: () => import("@/views/blog/ShortNoteDetailView.vue"),
					beforeEnter: (to) => (to.params.id === "new" ? { path: "/posts/notes", query: to.query, hash: to.hash } : true),
				},
				{
					path: "notes/:id/edit",
					component: () => import("@/views/blog/ShortNoteComposerView.vue"),
					meta: { playerPresentation: "topbar", requiresAuth: true },
				},
				{
					path: "collections",
					redirect: () => ({ path: "/posts/bookmarks", query: { tab: "collection" } }),
				},
				{
					path: "subscriptions",
					component: () => import("@/views/blog/BlogSubscriptionsView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "bookmarks",
					component: () => import("@/views/blog/BookmarkView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "post/:id",
					component: () => import("@/views/blog/PostDetailRouteView.vue"),
					beforeEnter: (to) => (to.params.id === "new" ? "/__not_found__" : true),
				},
				{
					path: "channel/:slug",
					component: () => import("@/views/blog/ChannelView.vue"),
				},
				{
					path: "collection/:id",
					component: () => import("@/views/blog/CollectionView.vue"),
				},
			],
		},
	],
	music: [
		{
			path: "/",
			component: () => import("@/views/music/MusicLayout.vue"),
			meta: { hasSidebar: true },
			children: [
				{ path: "", component: () => import("@/views/music/DiscoverView.vue") },
				{
					path: "discover",
					component: () => import("@/views/music/DiscoverView.vue"),
				},
				{
					path: "albums",
					component: () => import("@/views/music/AlbumsView.vue"),
				},
				{
					path: "songs",
					component: () => import("@/views/music/SongsView.vue"),
				},
				{
					path: "tags",
					component: () => import("@/views/music/MusicTagsView.vue"),
				},
				{
					path: "tags/:tagId",
					component: () => import("@/views/music/MusicTagView.vue"),
				},
				{
					path: "artists",
					component: () => import("@/views/music/ArtistsView.vue"),
				},
				{
					path: "starred",
					redirect: (to) => ({
						path: musicBookmarksPath(to.path),
						query: to.query,
						hash: to.hash,
					}),
					meta: { requiresAuth: true },
				},
				{
					path: "library",
					redirect: (to) => ({
						path: musicBookmarksPath(to.path),
						query: to.query,
						hash: to.hash,
					}),
					meta: { requiresAuth: true },
				},
				{
					path: "playlists",
					component: () => import("@/views/music/PlaylistsView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "bookmarks",
					component: () => import("@/views/music/LibraryView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "history",
					component: () => import("@/views/music/HistoryView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "me",
					component: () => import("@/views/music/MusicProfileView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "archived",
					component: () => import("@/views/music/MusicArchivedView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "imports",
					component: () => import("@/views/music/ImportsView.vue"),
					meta: { playerPresentation: "topbar", requiresAuth: true },
				},
				{
					path: "more",
					component: () => import("@/views/music/MusicMoreView.vue"),
				},
				{
					path: "artist/new",
					redirect: (to) => {
						const query = new URLSearchParams({ editor: "artist-create" });
						if (typeof to.query.name === "string" && to.query.name.trim()) {
							query.set("name", to.query.name.trim());
						}
						return `/music?${query.toString()}`;
					},
					meta: { requiresAuth: true },
				},
				{
					path: "artist/:artistId",
					component: () => import("@/views/music/MusicArtistRouteView.vue"),
				},
				{
					path: "album/:albumId",
					component: () => import("@/views/music/MusicAlbumRouteView.vue"),
				},
				{
					path: "song/:songId",
					component: () => import("@/views/music/MusicSongRouteView.vue"),
				},
				{
					path: "playlist/:playlistId",
					component: () => import("@/views/music/MusicPlaylistRouteView.vue"),
				},
				{
					path: "album/:albumId/edit",
					redirect: (to) => `/music?editor=album-edit&album=${to.params.albumId}`,
					meta: { requiresAuth: true },
				},
			],
		},
	],
	books: [
		{
			path: "/",
			component: () => import("@/views/books/BooksLayout.vue"),
			meta: { hasSidebar: true },
			children: [
				{ path: "", component: booksHomeView, meta: { bookCatalog: true } },
				{ path: "search", component: booksHomeView, meta: { bookCatalog: true } },
				{ path: "new", components: { default: booksHomeView, overlay: bookCatalogSheet }, props: { overlay: { view: 'create' } }, meta: { playerPresentation: "topbar", bookCatalog: true, requiresAuth: true, featureGate: { module: "books", feature: "books.submit" } } },
				{ path: "work/:workId", components: { default: booksHomeView, overlay: bookCatalogSheet }, props: { overlay: { view: 'work' } }, meta: { bookCatalog: true, restoreSession: true } },
				{ path: "work/:workId/notes", component: () => import("@/views/books/BookWorkNotesView.vue"), meta: { playerPresentation: "topbar", requiresAuth: true } },
				{ path: "work/:workId/collections", component: () => import("@/views/books/BookNoteCollectionsView.vue"), meta: { requiresAuth: true } },
				{ path: "work/:workId/collections/:collectionId", component: () => import("@/views/books/BookNoteCollectionEditorView.vue"), meta: { playerPresentation: "topbar", requiresAuth: true } },
				{ path: "note-shares/:shareKey", component: () => import("@/views/books/BookNoteShareView.vue") },
				{ path: "shared-notes", component: () => import("@/views/books/BookNotePublicIndexView.vue") },
				{ path: "edition/:editionId", components: { default: booksHomeView, overlay: bookCatalogSheet }, props: { overlay: { view: 'edition' } }, meta: { bookCatalog: true } },
				{ path: "author/:personId", components: { default: booksHomeView, overlay: bookCatalogSheet }, props: { overlay: { view: 'author' } }, meta: { bookCatalog: true } },
				{
					path: "tags",
					redirect: "/books/lists",
				},
				{ path: "shelf", redirect: "/books/library" },
				{
					path: "library",
					component: () => import("@/views/books/BookPrivateLibraryView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "lists",
					component: () => import("@/views/books/BookListsView.vue"),
				},
				{ path: "lists/new", component: () => import("@/views/books/BookListEditorView.vue"), meta: { playerPresentation: "topbar", requiresAuth: true } },
				{ path: "lists/:listId/edit", component: () => import("@/views/books/BookListEditorView.vue"), meta: { playerPresentation: "topbar", requiresAuth: true } },
				{ path: "lists/:listId", component: () => import("@/views/books/BookListDetailView.vue") },
				{
					path: "notes",
					component: () => import("@/views/books/BookPrivateNotesView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "read",
					redirect: "/books/library",
				},
				{
					path: "read/:workId/:assetId/:revisionId",
					components: { default: booksHomeView, overlay: bookCatalogSheet },
					props: { overlay: { view: 'reader' } },
					meta: { playerPresentation: "topbar", bookCatalog: true, restoreSession: true },
				},
				{
					path: "read/:assetId",
					components: { default: booksHomeView, overlay: bookCatalogSheet },
					props: { overlay: { view: 'private-reader' } },
					meta: { playerPresentation: "topbar", bookCatalog: true, requiresAuth: true },
				},
				{
					path: "public-read/:assetId",
					components: { default: booksHomeView, overlay: bookCatalogSheet },
					props: { overlay: { view: 'public-reader' } },
					meta: { playerPresentation: "topbar", bookCatalog: true },
				},
			],
		},
	],
	feed: [
		{
			path: "/",
			component: () => import("@/views/feed/FeedLayout.vue"),
			meta: { hasSidebar: true },
			children: [
				// Exploration is the public feed landing; subscriptions remain available explicitly.
				{
					path: "",
					component: feedRecommendedView,
				},
				{
					path: "sources",
					component: () => import("@/views/feed/FeedView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "subscriptions",
					component: () => import("@/views/feed/FeedView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "explore",
					component: feedRecommendedView,
				},

				{
					path: "stats",
					component: () => import("@/views/feed/FeedStatsView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "item/:id",
					component: () => import("@/views/feed/FeedItemDetailView.vue"),
				},
				{
					path: "starred",
					component: () => import("@/views/feed/FeedStarredView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "reading-list",
					redirect: (to) => ({
						path: "/feed/starred",
						query: { ...to.query, type: "reading" },
					}),
					meta: { requiresAuth: true },
				},
			],
		},
	],
	forum: [
		{
			path: "/",
			component: () => import("@/views/forum/ForumLayout.vue"),
			meta: { hasSidebar: true },
			children: [
				{
					path: "",
					component: forumHomeView,
				},
				{
					path: "categories",
					component: () => import("@/views/forum/ForumCategoriesView.vue"),
				},
				{
					path: "me",
					component: () => import("@/views/forum/ForumMyView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "search",
					component: () => import("@/views/forum/ForumSearchView.vue"),
				},
				{
					path: "new",
					component: () => import("@/views/forum/ForumNewTopicView.vue"),
					meta: { playerPresentation: "topbar",
						requiresAuth: true,
						featureGate: { module: "forum", feature: "topic.create" },
					},
				},
				{
					path: "topic/:id",
					components: {
						default: forumHomeView,
						overlay: forumTopicRouteSheet,
					},
					meta: { routeOverlay: true },
				},
				{
					path: "topic/:id/edit",
					component: () => import("@/views/forum/ForumNewTopicView.vue"),
					meta: { playerPresentation: "topbar", requiresAuth: true },
				},
			],
		},
	],
	debate: [
		{
			path: "/",
			component: () => import("@/views/debate/DebateLayout.vue"),
			meta: { hasSidebar: true },
			children: [
				{
					path: "",
					component: () => import("@/views/debate/DebateHomeView.vue"),
				},
				{
					path: "search",
					component: () => import("@/views/debate/DebateSearchView.vue"),
				},
				{
					path: "me",
					component: () => import("@/views/debate/DebateMyView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "rules",
					component: () => import("@/views/debate/DebateRulesView.vue"),
				},
				{
					path: ":id",
					component: () => import("@/views/debate/DebateTopicView.vue"),
					meta: { restoreSession: true },
				},
			],
		},
	],
	timeline: [
		{
			path: "/",
			component: () => import("@/views/timeline/TimelineLayout.vue"),
			meta: { hasSidebar: true },
			children: [
				{
					path: "",
					component: () => import("@/views/timeline/TimelineHomeView.vue"),
				},
				{
					path: "map",
					component: () => import("@/views/timeline/TimelineMapWorkspaceView.vue"),
				},
				{
					path: "wiki",
					component: () => import("@/views/timeline/TimelineWikiHubView.vue"),
				},
				{
					path: "events",
					redirect: "/history/wiki?tab=events",
				},
				{
					path: "persons",
					component: () => import("@/views/timeline/PersonListView.vue"),
				},
				{
					path: "gazetteer",
					redirect: (to) => {
						if (to.query.polity) {
							return { path: "/history/wiki", query: { tab: "polities", polity: to.query.polity } };
						}
						if (to.query.place) {
							return { path: "/history/wiki", query: { tab: "places", place: to.query.place } };
						}
						return { path: "/history/wiki", query: { tab: "places" } };
					},
				},
				{
					path: "tools",
					component: () => import("@/views/timeline/TimelineToolsView.vue"),
				},
				{
					path: "import",
					redirect: "/history/wiki?import=1",
				},
				{
					path: "recent-changes",
					component: () => import("@/views/timeline/TimelineRecentChangesView.vue"),
				},
				{
					path: "search",
					component: () => import("@/views/timeline/TimelineSearchView.vue"),
				},
				{
					path: "me",
					component: () => import("@/views/timeline/TimelineMyView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "person/:id",
					component: () => import("@/views/timeline/PersonMapView.vue"),
				},
			],
		},
	],
	timelines: [
		{
			path: "/",
			component: () => import("@/views/timelineBoards/TimelineBoardsLayout.vue"),
			meta: { hasSidebar: true },
			children: [
				{
					path: "",
					component: () => import("@/views/timelineBoards/TimelineBoardsHomeView.vue"),
				},
				{
					path: ":boardId",
					component: () => import("@/views/timelineBoards/TimelineBoardWorkspaceView.vue"),
					meta: { restoreSession: true },
				},
			],
		},
	],
	podcast: [
		{
			path: "/",
			component: () => import("@/views/podcast/PodcastLayout.vue"),
			meta: { hasSidebar: true },
			children: [
				{
					path: "",
					component: podcastHomeView,
				},
				{
					path: "subscriptions",
					component: () => import("@/views/podcast/PodcastSubscriptionsView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "favorites",
					component: () => import("@/views/podcast/PodcastFavoritesView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "me",
					component: () => import("@/views/podcast/PodcastProfileView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "show/:channelSlug",
					component: () => import("@/views/podcast/PodcastShowView.vue"),
				},
				{
					path: "episode/:id",
					components: {
						default: podcastHomeView,
						overlay: podcastEpisodeRouteSheet,
					},
					meta: { routeOverlay: true },
				},
			],
		},
	],
	video: [
		{
			path: "/",
			component: () => import("@/views/video/VideoLayout.vue"),
			meta: { hasSidebar: true },
			children: [
				{
					path: "",
					component: videoHomeView,
				},
				{
					path: "search",
					component: () => import("@/views/video/VideoSearchView.vue"),
				},
				{
					path: "subscriptions",
					component: () => import("@/views/video/VideoSubscriptionsView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "favorites",
					component: () => import("@/views/video/VideoFavoritesView.vue"),
					meta: { requiresAuth: true },
				},
				{
					path: "collections/:id",
					component: () => import("@/views/video/VideoCollectionView.vue"),
				},
				{
					path: "watch/:id",
					components: {
						default: videoHomeView,
						overlay: videoDetailRouteSheet,
					},
					meta: { routeOverlay: true, playerPresentation: "background" },
				},
			],
		},
	],
};

export const moduleRoutes = Object.fromEntries(
	Object.entries(moduleFeatureRoutes).map(([module, routes]) => [
		module,
		[...settingRoutes, ...routes, ...commonModuleRoutes()],
	]),
) as Record<ModuleRoomKey, RouteRecordRaw[]>;
