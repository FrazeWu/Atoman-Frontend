import type { Component } from "vue";
import {
	Bookmark,
	BookOpen,
	Clock,
	Compass,
	Ellipsis,
	FileText,
	Film,
	Folder,
	Heart,
	ListMusic,
	MessageSquare,
	Music,
	Podcast,
	Rss,
	Scale,
	Search,
	UserRound,
	Video,
} from 'lucide-vue-next';
import { modulePathUrl, moduleUrl } from "@/router/siteUrls";
import type { ModuleRoomKey } from "@/config/moduleRooms";
import { unifiedSearchEnabled } from '@/utils/searchUrl';

export type MobilePrimaryTabKey = string;

export type MobilePrimaryTab = {
	key: MobilePrimaryTabKey;
	label: string;
	module: ModuleRoomKey;
	href: string;
	icon: Component;
};

export type MobileMoreItem = {
	module: ModuleRoomKey;
	label: string;
	href: string;
	icon: Component;
};

const tabs = (
	module: ModuleRoomKey,
	entries: Array<[string, string, string, Component]>,
): MobilePrimaryTab[] =>
	entries.map(([key, label, path, icon]) => ({
		key,
		label,
		module,
		href: path === "/" ? moduleUrl(module) : modulePathUrl(module, path),
		icon,
	}));

const MOBILE_PRIMARY_TABS: Record<ModuleRoomKey, MobilePrimaryTab[]> = {
	feed: tabs("feed", [
		["discover", "发现", "/", Compass],
		["subscriptions", "订阅", "/subscriptions", Rss],
		["reading-list", "稍后阅读", "/reading-list", Bookmark],
		["starred", "收藏", "/starred", Heart],
	]),
	blog: tabs("blog", [
		["discover", "发现", "/", Compass],
		["notes", "短笺", "/notes", MessageSquare],
		["subscriptions", "订阅", "/subscriptions", Rss],
		["bookmarks", "收藏", "/bookmarks", Bookmark],
	]),
	books: tabs("books", [
		["discover", "发现", "/", Compass],
		["library", "书架", "/library", BookOpen],
		["lists", "书单", "/lists", ListMusic],
		["notes", "笔记", "/notes", Bookmark],
	]),
    oracle: tabs("oracle", [["learn","学习","/",BookOpen],["catalog","检索","/catalog",Search],["research","研究","/research",FileText],["profile","我的","/profile",UserRound]]),
    movies: tabs("movies", [
        ["discover", "发现", "/", Compass],
        ["film", "电影", "/film", Video],
        ["tv", "剧集", "/tv", Video],
        ["me", "我的", "/me", UserRound],
    ]),
	music: tabs("music", [
		["discover", "发现", "/discover", Compass],
		["search", "搜索", "/songs", Search],
		["library", "歌单", "/playlists", ListMusic],
		["me", "我的", "/me", UserRound],
	]),
	forum: tabs("forum", [
		["topics", "话题", "/", MessageSquare],
		["categories", "分类", "/categories", Folder],
		["search", "搜索", "/search", Search],
		["me", "我的", "/me", UserRound],
	]),
	debate: tabs("debate", [
		["topics", "辩题", "/", Scale],
		["rules", "规则", "/rules", BookOpen],
		["search", "搜索", "/search", Search],
		["me", "我的", "/me", UserRound],
	]),
	timeline: tabs("timeline", [
		["timeline", "时间轴", "/", Clock],
		["persons", "人物", "/persons", UserRound],
		["search", "搜索", "/search", Search],
		["me", "我的", "/me", UserRound],
	]),
	timelines: tabs("timelines", [
		["mine", "我的", "/", Clock],
		["public", "公开", "/?scope=public", Compass],
		["search", "搜索", "/search", Search],
		["me", "我的", "/me", UserRound],
	]),
	podcast: tabs("podcast", [
		["discover", "发现", "/", Compass],
		["playlists", "播放列表", "/favorites", ListMusic],
		["subscriptions", "订阅", "/subscriptions", Rss],
		["me", "我的", "/me", UserRound],
	]),
	video: tabs("video", [
		["discover", "发现", "/", Compass],
		["search", "搜索", "/search", Search],
		["subscriptions", "订阅", "/subscriptions", Rss],
		["favorites", "收藏", "/favorites", Bookmark],
	]),
	papers: tabs("papers", [["projects", "论文", "/", BookOpen]]),
};

const MORE_ITEMS: MobileMoreItem[] = [
	{ module: "feed", label: "订阅", href: moduleUrl("feed"), icon: Rss },
	{ module: "blog", label: "博客", href: moduleUrl("blog"), icon: FileText },
	{ module: "books", label: "书籍", href: moduleUrl("books"), icon: BookOpen },
	{ module: "movies", label: "影视", href: moduleUrl("movies"), icon: Film },
	{ module: "music", label: "音乐", href: moduleUrl("music"), icon: Music },
	{
		module: "forum",
		label: "论坛",
		href: moduleUrl("forum"),
		icon: MessageSquare,
	},
	{
		module: "debate",
		label: "辩题",
		href: moduleUrl("debate"),
		icon: Scale,
	},
	{
		module: "timeline",
		label: "时间线",
		href: moduleUrl("timeline"),
		icon: Clock,
	},
	{
		module: "podcast",
		label: "播客",
		href: moduleUrl("podcast"),
		icon: Podcast,
	},
	{ module: "video", label: "视频", href: moduleUrl("video"), icon: Video },
	{ module: "papers", label: "论文", href: moduleUrl("papers"), icon: FileText },
	{ module: "oracle", label: "甲骨文", href: moduleUrl("oracle"), icon: BookOpen },
];

export const getMobilePrimaryTabs = (
	module?: ModuleRoomKey,
): MobilePrimaryTab[] =>
	module ? MOBILE_PRIMARY_TABS[module].map((tab) => ({
    ...tab,
    href: unifiedSearchEnabled && tab.key === 'search' ? `/search?module=${module}` : tab.href,
  })) : [];

const MOBILE_GLOBAL_TABS: MobilePrimaryTab[] = [
	{ key: 'feed', label: 'Feed', module: 'feed', href: moduleUrl('feed'), icon: Rss },
	{ key: 'blog', label: '博客', module: 'blog', href: moduleUrl('blog'), icon: FileText },
	{ key: 'music', label: '音乐', module: 'music', href: moduleUrl('music'), icon: Music },
	{ key: 'more', label: '更多', module: 'feed', href: '/modules', icon: Ellipsis },
];

export const getMobileGlobalTabs = (): MobilePrimaryTab[] =>
	MOBILE_GLOBAL_TABS.map((tab) => ({ ...tab }));

export const getMobileMoreItems = (
	isModuleVisible?: (module: ModuleRoomKey) => boolean,
): MobileMoreItem[] =>
	MORE_ITEMS
		.filter((item) => !isModuleVisible || isModuleVisible(item.module))
		.map((item) => ({ ...item }));
