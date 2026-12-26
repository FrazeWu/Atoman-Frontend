export type ModuleRoomKey =
	| "feed"
	| "music"
	| "blog"
	| "books"
	| "movies"
	| "forum"
	| "debate"
	| "timeline"
	| "timelines"
	| "podcast"
	| "video"
	| "papers"
	| "oracle";

export type ModuleRoom = {
	key: ModuleRoomKey;
	homePath: "/";
	publicPathSegment: string;
	name: string;
	helper: string;
	homepageSub: string;
};

export const moduleRooms: Record<ModuleRoomKey, ModuleRoom> = {
	feed: {
		key: "feed",
		homePath: "/",
		publicPathSegment: "feed",
		name: "订阅",
		helper: "RSS 与更新流",
		homepageSub: "聚合你感兴趣的 RSS 订阅源与内容更新。",
	},
	music: {
		key: "music",
		homePath: "/",
		publicPathSegment: "music",
		name: "音乐",
		helper: "音乐档案",
		homepageSub: "整理专辑、歌曲与艺人资料。",
	},
	blog: {
		key: "blog",
		homePath: "/",
		publicPathSegment: "posts",
		name: "博客",
		helper: "内容视图",
		homepageSub: "",
	},
	books: {
		key: "books",
		homePath: "/",
		publicPathSegment: "books",
		name: "书籍",
		helper: "书目与阅读",
		homepageSub: "发现书目、整理书库与继续阅读。",
	},
    movies: {
        key: "movies",
        homePath: "/",
        publicPathSegment: "movies",
        name: "影视",
        helper: "影视资料与评价",
        homepageSub: "发现电影与剧集，记录观影和评价。",
    },
	forum: {
		key: "forum",
		homePath: "/",
		publicPathSegment: "forum",
		name: "论坛",
		helper: "讨论与发帖",
		homepageSub: "坐下来发帖、回复、搜索和闲谈。",
	},
	debate: {
		key: "debate",
		homePath: "/",
		publicPathSegment: "debate",
		name: "辩论",
		helper: "辩题讨论",
		homepageSub: "",
	},
	timeline: {
		key: "timeline",
		homePath: "/",
		publicPathSegment: "history",
		name: "纪年",
		helper: "人物时间线",
		homepageSub: "记录人物与事件，查看时间脉络和地图。",
	},
	timelines: {
		key: "timelines",
		homePath: "/",
		publicPathSegment: "timeline",
		name: "时间线",
		helper: "多轴梳理工具",
		homepageSub: "用泳道、表格与脉络图梳理历史、复盘、学习路线与剧情。",
	},
	podcast: {
		key: "podcast",
		homePath: "/",
		publicPathSegment: "podcasts",
		name: "播客",
		helper: "内容视图",
		homepageSub: "",
	},
	video: {
		key: "video",
		homePath: "/",
		publicPathSegment: "videos",
		name: "视频",
		helper: "内容视图",
		homepageSub: "",
	},
	oracle: { key: "oracle", homePath: "/", publicPathSegment: "oracle", name: "甲骨文", helper: "古文字学习与研究", homepageSub: "学习甲骨文字形、检索拓片、核查待释字证据。" },
	papers: {
		key: "papers",
		homePath: "/",
		publicPathSegment: "papers",
		name: "论文",
		helper: "私有 LaTeX 写作",
		homepageSub: "在线管理与编辑个人论文项目。",
	},
};

export const moduleNavOrder: ModuleRoomKey[] = [
	"feed",
	"blog",
	"books",
	"movies",
	"music",
	"forum",
	"debate",
	"timeline",
	"timelines",
	"podcast",
	"video",
	"papers",
	"oracle",
];

export const topbarNavOrder: ModuleRoomKey[] = [
	"feed",
	"blog",
	"music",
	"video",
	"podcast",
	"books",
	"movies",
	"timelines",
	"papers",
	"oracle",
];

export const notificationRoom = {
	name: "通知",
	helper: "通知与提醒",
	homepageSub: "通知与私信统一收纳在这里。",
} as const;

export const footbarLinks = [
	{ label: "关于", panel: "about", group: "primary" },
	{ label: "联系我们", panel: "contact", group: "primary" },
	{ label: "问题反馈", panel: "feedback", group: "primary" },
	{ label: "使用条款", panel: "terms", group: "secondary" },
	{ label: "隐私政策", panel: "privacy", group: "secondary" },
] as const;

export type FootbarPanel = (typeof footbarLinks)[number]["panel"];
