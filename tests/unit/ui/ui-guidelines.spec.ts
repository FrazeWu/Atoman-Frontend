import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) =>
	readFileSync(resolve(process.cwd(), path), "utf8");

describe("UI 准则", () => {
	it("移动端顶栏隐藏模块导航并禁止导航文字换行", () => {
		const source = read("src/components/system/AppTopbar.vue");

		expect(source).toMatch(
			/@media \(max-width: 720px\)[\s\S]*?\.nav\s*\{[\s\S]*?display:\s*none/,
		);
		expect(source).toMatch(/\.nav-link-name\s*\{[\s\S]*?white-space:\s*nowrap/);
	});

	it("桌面应用框架保留呼吸线而不渲染底部横线", () => {
		const topbar = read("src/components/system/AppTopbar.vue");
		const globalStyle = read("src/style.css");

		expect(topbar).not.toMatch(/border-bottom\s*:/);
		// The approved topbar hides the resting line, revealing it on scroll.
		expect(topbar).toMatch(/\.topbar::after\s*\{[^}]*opacity:\s*0\s*;/);
		expect(topbar).toMatch(/\.topbar\.is-scrolled::after\s*\{[^}]*opacity:\s*1\s*;/);
		expect(topbar).toMatch(
			/\.topbar::after\s*\{[\s\S]*?left:\s*calc\(50%\s*\+\s*var\(--a-sidebar-width,\s*0px\)\s*\/\s*2\)[\s\S]*?width:\s*0[;\s]+height:\s*1px/,
		);
		expect(topbar).toMatch(
			/\.topbar\.is-scrolled::after\s*\{[\s\S]*?width:\s*calc\(\(100%\s*-\s*var\(--a-sidebar-width,\s*0px\)\)\s*\*\s*0\.75\)/,
		);
		expect(topbar).not.toMatch(/\.topbar\.is-scrolled\s*\{[^}]*box-shadow\s*:/);
		expect(globalStyle).toMatch(
			/\.a-sidebar::after,\s*\.p-sidebar::after\s*\{[\s\S]*?right:\s*0[\s\S]*?width:\s*1px[\s\S]*?height:\s*16px/,
		);
	});

	it("共享标题使用固定字号且全站字距归零", () => {
		const pageHeader = read("src/components/ui/PPageHeader.vue");
		const sectionHeader = read("src/components/ui/PSectionHeader.vue");
		const globalStyle = read("src/style.css");

		expect(pageHeader).not.toMatch(/font-size:\s*clamp\([^;]*vw/);
		expect(sectionHeader).not.toMatch(/font-size:\s*clamp\([^;]*vw/);
		expect(globalStyle).toMatch(/letter-spacing:\s*0\s*!important/);
	});

	it("页面级大标题不随视口连续缩放", () => {
		const sources = [
			"src/views/auth/LoginView.vue",
			"src/views/blog/PostEditorView.vue",
			"src/views/debate/DebateTopicView.vue",
			"src/views/feed/FeedItemDetailView.vue",
			"src/views/music/LibraryView.vue",
			"src/views/portal/PortalView.vue",
		].map(read);

		for (const source of sources) {
			expect(source).not.toMatch(/font-size:\s*clamp\([^;]*vw/);
		}
	});

	it("空状态和管理界面不暴露英文内部文案", () => {
		expect(read("src/components/ui/PEmpty.vue")).toContain("kicker: ''");
		expect(read("src/components/music/MusicSidebarPlaylists.vue")).not.toContain(
			"PLAYLISTS",
		);
		expect(read("src/views/forum/ForumLayout.vue")).not.toMatch(
			/CATEGORIES|TAGS/,
		);
		expect(
			read("src/components/setting/SettingFeedSourcePanel.vue"),
		).not.toContain("方便后台识别");
		expect(
			read("src/components/setting/SettingMusicReviewPanel.vue"),
		).not.toMatch(/后台审核|后台驳回|后台取消/);
		expect(
			read("src/components/music/MusicCreationAlbumSeedStep.vue"),
		).not.toContain("后台");
		expect(
			read("src/components/music/MusicCreationAlbumPreviewStep.vue"),
		).not.toContain("后台");
		expect(read("src/views/video/VideoImportsView.vue")).not.toContain(
			"后台",
		);
		expect(read("src/views/portal/PortalView.vue")).not.toContain(
			"查看真实内容",
		);
		expect(read("src/views/blog/ProfileView.vue")).not.toContain(
			"暂无此类型内容",
		);
	});

	it("用户可见界面不暴露 UUID 或后台处理等技术视角文案", () => {
		expect(read("src/components/music/AlbumDrawer.vue")).not.toMatch(/UUID|复制 UUID/);
		expect(read("src/components/music/SongDrawer.vue")).not.toMatch(/UUID|复制 UUID/);
		expect(read("src/components/music/MusicCreationFlowDrawer.vue")).not.toContain("后台处理");
		expect(read("src/views/studio/StudioChannelView.vue")).not.toMatch(/>UUID<|复制 UUID|UUID：/);
		expect(read("src/components/shared/PEditorRuntime.vue")).not.toContain("UUID");
	});

	it("门户不渲染焦点精选，直接展示模块内容", () => {
		const source = read("src/views/portal/PortalView.vue");

		expect(source).toContain("displaySections");
		expect(source).toContain("portal-hot__module-strip");
		expect(source).not.toContain("portal-hot__recommendations");
		expect(source).not.toContain("recommendedItemKeys");
		expect(source).not.toContain("portal-hot__spotlight");
	});

	it("页面不再渲染可见快捷键说明", () => {
		const sources = [
			"src/views/feed/FeedView.vue",
			"src/views/feed/FeedStarredView.vue",
			"src/views/feed/FeedReadingListView.vue",
			"src/views/blog/BlogSubscriptionsView.vue",
			"src/views/forum/ForumLayout.vue",
		].map(read);

		for (const source of sources) {
			expect(source).not.toMatch(/PShortcutHints|<kbd>/);
		}
	});

	it("代表页面不再使用档案纸装饰", () => {
		const login = read("src/views/auth/LoginView.vue");
		const timeline = read("src/views/timeline/TimelineHomeView.vue");
		const forum = read("src/views/forum/ForumHomeView.vue");
		const sidebar = read("src/components/system/AppSidebar.vue");

		expect(login).not.toMatch(
			/repeating-linear-gradient|box-shadow:\s*[268]px\s+[268]px\s+0/,
		);
		expect(timeline).not.toMatch(/repeating-linear-gradient/);
		expect(forum).not.toMatch(/<kbd>|sidebar-shortcuts/);
		expect(sidebar).not.toMatch(/CATEGORIES|TAGS|<kbd>|上下选择|打开话题/);
	});

	it("认证页面统一使用纯白极简底色背景", () => {
		const loginCss = read("src/views/auth/loginView.css");
		const login = read("src/views/auth/LoginView.vue");
		const forgot = read("src/views/auth/ForgotPasswordView.vue");

		expect(login).toContain('@import "./loginView.css"');
		expect(forgot).toContain('@import "./loginView.css"');
		expect(loginCss).toContain("background: var(--a-color-bg);");
		for (const source of [login, forgot, loginCss]) {
			expect(source).not.toContain("background-size: 24px 24px");
		}
	});

	it("论坛侧栏只显示有内容的分类与标签分组", () => {
		const source = read("src/components/system/AppSidebar.vue");

		expect(source).toContain('v-if="forumStore.categories.length > 0"');
		expect(source).toContain(
			'v-if="!sidebarCollapsed && popularTags.length > 0"',
		);
	});

	it("Studio 图标按钮具有可访问名称且页面不嵌套装饰卡片", () => {
		const collections = read("src/components/studio/StudioCollectionManager.vue");
		const channels = read("src/views/studio/StudioChannelView.vue");

		expect(collections).toMatch(/:aria-label="`编辑\$\{collection\.name\}`"/);
		expect(collections).toMatch(
			/v-if="!collection\.is_default"[\s\S]*?:aria-label="`删除\$\{collection\.name\}`"/,
		);
		expect(channels).toMatch(/:aria-label="`删除\$\{channel\.name\}`"/);
		for (const source of [collections, channels]) {
			expect(source).not.toMatch(/a-card|<PCard/);
		}
	});
});
