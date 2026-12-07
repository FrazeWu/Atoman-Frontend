import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { mount, config } from "@vue/test-utils";
import { describe, it, expect } from "vitest";
import { createTestingPinia } from "@pinia/testing";
import { nextTick } from "vue";
// @ts-expect-error Vitest resolves Vue SFC imports through Vite, outside tsconfig's src-only include.
import PSheet from "../../../src/components/ui/PSheet.vue";

const directorySource = readFileSync(
	resolve(process.cwd(), "src/components/ui/PDirectoryNav.vue"),
	"utf8",
);

config.global.plugins = [createTestingPinia({ stubActions: false })];

describe("PSheet.vue", () => {
  it("移动详情保留内容切换按钮和边界状态", async () => {
    document.documentElement.dataset.atomanApp = "mobile";
    const wrapper = mount(PSheet, {
      props: { show: true, title: "专辑", navigation: { previous: null, next: { label: "下一张专辑" } } },
    });
    try {
      const navigation = wrapper.get('.p-sheet-mobile-page__navigation');
      expect(navigation.get('[data-navigation="previous"]').attributes('disabled')).toBeDefined();
      await navigation.get('[data-navigation="next"]').trigger('click');
      expect(wrapper.emitted('navigate')).toEqual([['next']]);
    } finally {
      wrapper.unmount();
      delete document.documentElement.dataset.atomanApp;
    }
  });
  it("keeps an explicit above-player mobile sheet exempt from the bottom player offset", async () => {
    document.documentElement.dataset.atomanApp = "mobile";
    document.documentElement.dataset.playerActive = "true";
    const wrapper = mount(PSheet, {props:{show:true,title:"编辑",abovePlayer:true}});
    try {
      expect(wrapper.get(".p-sheet-mobile-page").classes()).toContain("p-sheet-mobile-page--above-player");
      await wrapper.setProps({abovePlayer:false});
      expect(wrapper.get(".p-sheet-mobile-page").classes()).not.toContain("p-sheet-mobile-page--above-player");
    } finally {
      wrapper.unmount();
      delete document.documentElement.dataset.atomanApp;
      delete document.documentElement.dataset.playerActive;
    }
  });
	it("uses the full viewport as the desktop sheet backdrop", () => {
		const source = readFileSync(
			resolve(process.cwd(), "src/components/ui/PSheet.vue"),
			"utf8",
		);

		expect(source).toMatch(
			/\.p-sheet-backdrop\s*\{[\s\S]*?left:\s*0/,
		);
		expect(source).not.toMatch(/\.p-sheet-backdrop\s*\{[\s\S]*?left:\s*var\(--a-sidebar-width\)/);
		expect(source).toMatch(
			/\.p-sheet-panel\s*\{[\s\S]*?transition:\s*left var\(--a-motion-state\)/,
		);
		expect(source).toMatch(
			/\.slide-right-enter-active\s*\{[\s\S]*?animation:\s*p-sheet-right-enter var\(--a-motion-emphasis\)/,
		);
		expect(source).toMatch(
			/\.slide-right-enter-from,[\s\S]*?transform:\s*translateX\(100%\)/,
		);
		expect(source).toMatch(
			/@keyframes p-sheet-right-enter\s*\{[\s\S]*?72%\s*\{[\s\S]*?transform:\s*translateX\(-1\.25rem\)/,
		);
		expect(source).toMatch(
			/\.slide-right-leave-active\s*\{[\s\S]*?transition:\s*transform var\(--a-motion-overlay-exit\)/,
		);
		 expect(source).toMatch(
			/<Transition :name="transitionName" appear>\s*<section\s+v-if="isMobile && show"/,
		);
		expect(source).toMatch(/:class="\[panelClass, `is-\$\{side\}`, `is-\$\{mode\}`, \{\x27p-sheet-mobile-page--above-player\x27:effectiveAbovePlayer\}\]"/);
		expect(source).toMatch(
			/\.p-sheet-mobile-page\s*\{[\s\S]*?position:\s*fixed[\s\S]*?right:\s*0[\s\S]*?width:\s*min\(28rem, 100vw\)/,
		);
		expect(source).not.toContain("prefers-reduced-motion: reduce");
	});

	it("keeps mobile directory sheets on the right instead of the bottom", () => {
		expect(directorySource).toMatch(
			/\.p-directory-sheet\.p-sheet-mobile-page\.is-right\s*\{[\s\S]*?top:\s*0[;\s\S]*?right:\s*0[;\s\S]*?bottom:\s*0[;\s\S]*?left:\s*auto/,
		);
		expect(directorySource).toMatch(
			/\.p-directory-sheet\.p-sheet-mobile-page\.is-right\s*\{[\s\S]*?border-left:\s*1px/,
		);
	});

	it("gives mobile partial sheets the shared width and backdrop", () => {
		expect(readFileSync(resolve(process.cwd(), "src/components/ui/PSheet.vue"), "utf8")).toMatch(
			/:class="\[panelClass, `is-\$\{side\}`, `is-\$\{mode\}`, \{\x27p-sheet-mobile-page--above-player\x27:effectiveAbovePlayer\}\]"/,
		);
		expect(readFileSync(resolve(process.cwd(), "src/components/ui/PSheet.vue"), "utf8")).toMatch(
			/\.p-sheet-mobile-page\.is-partial\s*\{[\s\S]*?width:\s*min\(var\(--a-comment-sheet-width\), calc\(100vw - 1rem\)\)/,
		);
		expect(readFileSync(resolve(process.cwd(), "src/components/ui/PSheet.vue"), "utf8")).toMatch(
			/\.p-sheet-mobile-backdrop\s*\{[\s\S]*?position:\s*fixed[\s\S]*?z-index:/,
		);
	});

	it("keeps an explicit top when a partial sheet is layered over another sheet", () => {
		const source = readFileSync(
			resolve(process.cwd(), "src/components/ui/PSheet.vue"),
			"utf8",
		);

		expect(source).toMatch(/const top = topAnchorRect \? `\$\{topAnchorRect\.top\}px` : props\.top/);
		expect(source).toContain("partialTopAnchor?: HTMLElement | null");
		expect(source).toContain("props.partialTopAnchor?.getBoundingClientRect()");
	});

	it("renders body content and the vertical page rail", () => {
		const wrapper = mount(PSheet, {
			props: { show: true, title: "TEST TITLE" },
			slots: {
				default: "<p>Sheet body</p>",
			},
		});
		expect(wrapper.find(".p-sheet-panel").exists()).toBe(true);
		expect(wrapper.text()).toContain("Sheet body");
		expect(wrapper.get(".sheet-layer-title").text()).toBe("TEST TITLE");
		expect(wrapper.find(".sheet-header").exists()).toBe(false);
		expect(wrapper.find(".sheet-close-btn-bookmark").exists()).toBe(true);
		expect(wrapper.get(".p-sheet-panel").attributes("aria-label")).toBe(
			"TEST TITLE",
		);
	});

	it("renders footer actions below the scrollable sheet content", () => {
		const wrapper = mount(PSheet, {
			props: { show: true, title: "发布前准备" },
			slots: {
				default: "<p>Publication details</p>",
				footer: "<button>确认发布</button>",
			},
		});

		const content = wrapper.get(".sheet-content").element;
		const footer = wrapper.get(".p-sheet-footer").element;
		expect(footer.textContent).toContain("确认发布");
		expect(footer.parentElement).toBe(content.parentElement);
		expect(content.contains(footer)).toBe(false);

		const source = readFileSync(
			resolve(process.cwd(), "src/components/ui/PSheet.vue"),
			"utf8",
		);
		expect(source).toMatch(/\.sheet-content\s*\{[\s\S]*?min-height:\s*0/);
	});

	it("renders previous and next navigation in the title rail", async () => {
		const wrapper = mount(PSheet, {
			props: {
				show: true,
				title: "专辑-当前",
				navigation: {
					previous: { label: "专辑-上一张" },
					next: { label: "专辑-下一张" },
				},
			},
		});

		const buttons = wrapper.findAll(".sheet-navigation-button");
		expect(buttons).toHaveLength(2);
		expect(buttons[0].attributes("aria-label")).toContain("专辑-上一张");
		expect(buttons[1].attributes("aria-label")).toContain("专辑-下一张");

		await buttons[0].trigger("click");
		await buttons[1].trigger("click");
		expect(wrapper.emitted("navigate")?.map(([direction]) => direction)).toEqual([
			"previous",
			"next",
		]);
	});

	it("disables navigation at the list boundary", () => {
		const wrapper = mount(PSheet, {
			props: {
				show: true,
				navigation: {
					previous: null,
					next: { label: "下一项" },
				},
			},
		});

		expect(wrapper.get('[data-navigation="previous"]').attributes("disabled")).toBeDefined();
		expect(wrapper.get('[data-navigation="next"]').attributes("disabled")).toBeUndefined();
	});

	it("keeps the close control and title centered as one group", () => {
		const source = readFileSync(
			resolve(process.cwd(), "src/components/ui/PSheet.vue"),
			"utf8",
		);

		expect(source).toMatch(
			/\.sheet-layer-rail\s*\{[\s\S]*?align-items:\s*center/,
		);
		expect(source).toMatch(/\.sheet-layer-rail\s*\{[\s\S]*?width:\s*32px/);
		expect(source).toMatch(
			/\.sheet-layer-controls\s*\{[\s\S]*?flex-direction:\s*column[\s\S]*?align-self:\s*center[\s\S]*?align-items:\s*flex-start/,
		);
		expect(source).not.toMatch(
			/\.sheet-layer-rail \.sheet-close-btn-bookmark\s*\{/,
		);
	});

	it("renders custom header content when header slot is provided", () => {
		const wrapper = mount(PSheet, {
			props: { show: true },
			slots: {
				header: "<strong>Custom header</strong>",
			},
		});
		expect(wrapper.text()).toContain("Custom header");
		expect(wrapper.find(".sheet-content-header-inline").exists()).toBe(true);
	});

	it("centers header and body inside a configurable content width", () => {
		const wrapper = mount(PSheet, {
			props: { show: true, contentMaxWidth: "64rem" },
			slots: {
				header: "<strong>Centered header</strong>",
				default: "<p>Centered body</p>",
			},
		});

		const content = wrapper.get(".sheet-content-inner");
		expect((content.element as HTMLElement).style.maxWidth).toBe("64rem");
		expect(content.text()).toContain("Centered header");
		expect(content.text()).toContain("Centered body");
	});

	it("keeps right sheets on the page rail when header close type is requested", () => {
		const wrapper = mount(PSheet, {
			props: { show: true, closeType: "header", title: "Inspect" },
		});
		expect(wrapper.find(".sheet-content-header-inline").exists()).toBe(false);
		expect(wrapper.find(".sheet-close-btn-floating").exists()).toBe(false);
		expect(wrapper.find(".sheet-close-btn-bookmark").exists()).toBe(true);
		expect(wrapper.get(".sheet-content").classes()).toContain(
			"sheet-content--has-bookmark-close",
		);
	});

	it("applies shifted class when isShifted prop is true", () => {
		const wrapper = mount(PSheet, {
			props: { show: true, isShifted: true },
		});
		expect(wrapper.find(".p-sheet-panel").classes()).toContain("is-shifted");
	});

	it("moves each new layer right by one tighter page rail", () => {
		const wrapper = mount(PSheet, {
			props: {
				show: true,
				width: "900px",
				isShifted: true,
				layerIndex: 0,
				stackSize: 3,
			},
		});

		const panel = wrapper.get(".p-sheet-panel").element as HTMLElement;
		expect(panel.style.left).toBe("calc(var(--a-sidebar-width) + 0px)");
		expect(panel.style.right).toBe("0px");
		expect(panel.style.width).toBe("auto");
	});

	it("raises the visual layer for stacked sheets", () => {
		const wrapper = mount(PSheet, {
			props: { show: true, layerIndex: 1 },
		});

		expect(
			(wrapper.get(".p-sheet-panel").element as HTMLElement).style.zIndex,
		).toBe("calc(var(--a-z-sheet) + 1)");
	});

	it("keeps a 42rem partial sheet in the lower sheet's right gutter with a transparent backdrop", async () => {
		const originalWidth = window.innerWidth;
		const originalHeight = window.innerHeight;
		Object.defineProperty(window, "innerWidth", { configurable: true, value: 1000 });
		Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });

		const parentPanel = document.createElement("div");
		parentPanel.className = "p-sheet-panel";
		parentPanel.dataset.layerIndex = "0";
		const parentContent = document.createElement("div");
		parentContent.dataset.pSheetContent = "";
		parentPanel.append(parentContent);
		document.body.append(parentPanel);

		Object.defineProperty(parentPanel, "getBoundingClientRect", {
			configurable: true,
			value: () => ({ left: 0, right: 1000, top: 56, bottom: 800, width: 1000, height: 744 }),
		});
		Object.defineProperty(parentContent, "getBoundingClientRect", {
			configurable: true,
			value: () => ({ left: 100, right: 700, top: 56, bottom: 800, width: 600, height: 744 }),
		});

		const wrapper = mount(PSheet, {
			props: { show: true, mode: "partial", layerIndex: 1 },
		});
		await nextTick();
		await nextTick();

		const panel = wrapper.get(".p-sheet-panel").element as HTMLElement;
		expect(wrapper.get(".p-sheet-root").classes()).toContain("p-sheet-root--partial");
		expect(panel.style.left).toContain("var(--a-comment-sheet-width)");
		expect(panel.style.right).toBe("0px");
		expect(wrapper.find(".p-sheet-backdrop").exists()).toBe(true);
		expect((wrapper.get(".p-sheet-backdrop").element as HTMLElement).style.zIndex).toBe(
			"calc(var(--a-z-sheet) + 1 - 2)",
		);

		wrapper.unmount();
		parentPanel.remove();
		Object.defineProperty(window, "innerWidth", { configurable: true, value: originalWidth });
		Object.defineProperty(window, "innerHeight", { configurable: true, value: originalHeight });
	});

	it("uses the shared width with a standalone content anchor for a partial sheet", async () => {
		const originalWidth = window.innerWidth;
		const originalHeight = window.innerHeight;
		Object.defineProperty(window, "innerWidth", { configurable: true, value: 1200 });
		Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });

		const anchor = document.createElement("article");
		document.body.append(anchor);
		Object.defineProperty(anchor, "getBoundingClientRect", {
			configurable: true,
			value: () => ({ left: 220, right: 800, top: 56, bottom: 800, width: 580, height: 744 }),
		});

		const wrapper = mount(PSheet, {
			props: { show: true, mode: "partial", partialAnchor: anchor },
		});
		await nextTick();
		await nextTick();

		const panel = wrapper.get(".p-sheet-panel").element as HTMLElement;
		expect(wrapper.get(".p-sheet-root").classes()).toContain("p-sheet-root--partial");
		expect(panel.style.left).toContain("var(--a-comment-sheet-width)");
		expect(panel.style.right).toBe("0px");
		expect(wrapper.find(".p-sheet-backdrop").exists()).toBe(true);

		wrapper.unmount();
		anchor.remove();
		Object.defineProperty(window, "innerWidth", { configurable: true, value: originalWidth });
		Object.defineProperty(window, "innerHeight", { configurable: true, value: originalHeight });
	});

	it("keeps a partial sheet narrow when no content anchor is available", async () => {
		const originalWidth = window.innerWidth;
		Object.defineProperty(window, "innerWidth", { configurable: true, value: 1200 });

		const wrapper = mount(PSheet, {
			props: { show: true, mode: "partial", partialWidth: "42rem" },
		});
		await nextTick();
		await nextTick();

		const panel = wrapper.get(".p-sheet-panel").element as HTMLElement;
		expect(wrapper.get(".p-sheet-root").classes()).toContain("p-sheet-root--partial");
		expect(panel.style.left).toContain("42rem");
		expect(wrapper.emitted("mode-change")).toContainEqual(["partial"]);

		wrapper.unmount();
		Object.defineProperty(window, "innerWidth", { configurable: true, value: originalWidth });
	});

	it("derives panel width from the left edge instead of custom widths", () => {
		const bottom = mount(PSheet, {
			props: {
				show: true,
				width: "900px",
				layerIndex: 0,
				stackSize: 3,
			},
		});
		const top = mount(PSheet, {
			props: {
				show: true,
				width: "900px",
				layerIndex: 2,
				stackSize: 3,
			},
		});

		expect((bottom.get(".p-sheet-panel").element as HTMLElement).style.left).toBe(
			"calc(var(--a-sidebar-width) + 0px)",
		);
		expect((top.get(".p-sheet-panel").element as HTMLElement).style.left).toBe(
			"calc(var(--a-sidebar-width) + 64px)",
		);
		expect((top.get(".p-sheet-panel").element as HTMLElement).style.top).toBe(
			"calc(var(--a-topbar-height) + 8px)",
		);
	});

	it("ignores custom width for adaptive right sheets", () => {
		const wrapper = mount(PSheet, {
			props: { show: true, width: "900px" },
		});
		const panel = wrapper.find(".p-sheet-panel").element as HTMLElement;
		expect(panel.style.width).toBe("auto");
		expect(panel.style.maxWidth).toBe("none");
	});

	it("pins desktop right sheets from the topbar to the viewport bottom", () => {
		const wrapper = mount(PSheet, {
			props: { show: true, side: "right" },
		});
		const panel = wrapper.get(".p-sheet-panel").element as HTMLElement;

		expect(panel.style.top).toBe("calc(var(--a-topbar-height) + 0px)");
		expect(panel.style.bottom).toBe("0px");
	});

	it("keeps comment sheets on the shared comment width", () => {
		const source = readFileSync(
			resolve(process.cwd(), "src/components/comment/CommentSideSheet.vue"),
			"utf8",
		);
		const audioPlayerSource = readFileSync(
			resolve(process.cwd(), "src/components/music/AudioPlayer.vue"),
			"utf8",
		);
		const styleSource = readFileSync(resolve(process.cwd(), "src/style.css"), "utf8");

		expect(styleSource).toContain("--a-comment-sheet-width: 42rem");
		expect(source).toContain("partialWidth: 'var(--a-comment-sheet-width)'");
		expect(audioPlayerSource).toContain('partial-width="var(--a-comment-sheet-width)"');
		expect(audioPlayerSource).not.toContain('partial-width="42rem"');
	});

	it("uses compact content spacing when there is no header bar", () => {
		const wrapper = mount(PSheet, {
			props: { show: true, title: "VIEW" },
		});
		expect(wrapper.find(".sheet-content").classes()).toContain(
			"sheet-content--compact",
		);
	});

	it("uses compact spacing for right sheets without a custom header slot", () => {
		const wrapper = mount(PSheet, {
			props: { show: true, closeType: "header", title: "Inspect" },
		});
		expect(wrapper.find(".sheet-content").classes()).toContain(
			"sheet-content--compact",
		);
	});

	it("uses a header close affordance for bottom sheets by default", async () => {
		const wrapper = mount(PSheet, {
			props: { show: true, side: "bottom", title: "MORE" },
			slots: {
				default: "<div>content</div>",
			},
		});

		const panel = wrapper.get(".p-sheet-panel");
		expect(panel.classes()).toContain("is-bottom");
		expect(wrapper.find(".sheet-content-header-inline").exists()).toBe(false);
		expect(wrapper.find(".sheet-close-btn-floating").exists()).toBe(true);
		expect(wrapper.find(".sheet-close-btn-bookmark").exists()).toBe(false);
		expect(wrapper.find(".sheet-content").classes()).not.toContain(
			"sheet-content--compact",
		);

		await wrapper.find(".sheet-close-btn-floating").trigger("click");
		expect(wrapper.emitted()).toHaveProperty("close");
	});

	it("emits close event when backdrop is clicked", async () => {
		const wrapper = mount(PSheet, {
			props: { show: true },
		});
		await wrapper.find(".p-sheet-backdrop").trigger("click");
		expect(wrapper.emitted()).toHaveProperty("close");
	});

	it("does not close the top right sheet when its blank content area is clicked", async () => {
		const wrapper = mount(PSheet, {
			props: { show: true, side: "right" },
		});

		await wrapper.get(".sheet-content").trigger("click");
		expect(wrapper.emitted("close")).toBeUndefined();
	});

	it("does not close a right sheet when its content is clicked", async () => {
		const wrapper = mount(PSheet, {
			props: { show: true, side: "right", contentMaxWidth: "40rem" },
			slots: { default: '<button class="sheet-action">保存</button>' },
		});

		await wrapper.get(".sheet-action").trigger("click");
		expect(wrapper.emitted("close")).toBeUndefined();
	});

	it("emits close event from the page rail for right sheets", async () => {
		const wrapper = mount(PSheet, {
			props: { show: true, closeType: "header" },
		});
		await wrapper.get(".sheet-close-btn-bookmark").trigger("click");
		expect(wrapper.emitted()).toHaveProperty("close");
	});

	it("does not close when the sheet rail is clicked", async () => {
		const wrapper = mount(PSheet, {
			props: { show: true, title: "专辑详情" },
		});

		await wrapper.get(".sheet-layer-rail").trigger("click");
		expect(wrapper.emitted("close")).toBeUndefined();
	});

	it("emits close event when tab is clicked", async () => {
		const wrapper = mount(PSheet, {
			props: { show: true, closeType: "bookmark" },
		});
		await wrapper.find(".sheet-close-btn-bookmark").trigger("click");
		expect(wrapper.emitted()).toHaveProperty("close");
	});

	it("calculates dynamic offsets based on index prop", () => {
		const wrapper = mount(PSheet, {
			props: { show: true, index: 1 },
		});
		const panel = wrapper.find(".p-sheet-panel").element as HTMLElement;
		expect(panel.style.left).toBe("calc(var(--a-sidebar-width) + 32px)");
		expect(panel.style.width).toBe("auto");
	});

	it("defaults to index 0 styles", () => {
		const wrapper = mount(PSheet, {
			props: { show: true },
		});
		const panel = wrapper.find(".p-sheet-panel").element as HTMLElement;
		expect(panel.style.left).toBe("calc(var(--a-sidebar-width) + 0px)");
		expect(panel.style.width).toBe("auto");
	});

	it("exposes the top layer as a non-modal dialog so lower rails remain reachable", () => {
		const wrapper = mount(PSheet, {
			props: { show: true, title: "专辑详情", isTopLayer: true, layerIndex: 2 },
		});
		const panel = wrapper.get(".p-sheet-panel");
		expect(panel.attributes("role")).toBe("dialog");
		expect(panel.attributes("aria-modal")).toBeUndefined();
		expect(panel.attributes("aria-label")).toBe("专辑详情");
		expect(panel.attributes("data-layer-index")).toBe("2");
	});

	it("keeps a lower rail actionable while making its content inert", async () => {
		const wrapper = mount(PSheet, {
			props: {
				show: true,
				title: "艺术家 · Kanye West",
				isShifted: true,
				isTopLayer: false,
				layerIndex: 0,
				stackSize: 3,
			},
			slots: { default: '<button class="body-action">正文操作</button>' },
		});

		const content = wrapper.get(".sheet-content");
		expect(content.attributes("inert")).toBeDefined();
		expect(content.attributes("aria-hidden")).toBe("true");
		expect(
			wrapper.get(".sheet-close-btn-bookmark").attributes("aria-label"),
		).toContain("及上方页面");

		await wrapper.get(".sheet-layer-title--action").trigger("click");
		expect(wrapper.emitted("activate")).toHaveLength(1);
		await wrapper.get(".sheet-layer-rail").trigger("click");
		expect(wrapper.emitted("close")).toBeUndefined();
	});

	it("places a top-layer backdrop between lower panels and the active panel", () => {
		const source = readFileSync(
			resolve(process.cwd(), "src/components/ui/PSheet.vue"),
			"utf8",
		);
		expect(source).toMatch(
			/\.p-sheet-panel\.is-shifted\s*\{[\s\S]*?pointer-events:\s*none/,
		);
		expect(source).toMatch(
			/\.p-sheet-panel\.is-shifted\s+\.sheet-layer-rail\s*\{[\s\S]*?pointer-events:\s*auto/,
		);
		expect(source).toMatch(
			/:style="\{ top: backdropTop, zIndex: backdropZIndex, left: backdropLeft \}"/,
		);
	});

	it("keeps the top backdrop below the lower sheet rail", () => {
		const wrapper = mount(PSheet, {
			props: { show: true, isTopLayer: true, layerIndex: 1 },
		});

		expect((wrapper.get(".p-sheet-backdrop").element as HTMLElement).style.zIndex).toBe(
			"calc(var(--a-z-sheet) + 1 - 2)",
		);
	});

	it("prevents wheel scrolling on lower sheet layers", () => {
		const wrapper = mount(PSheet, {
			props: { show: true, isTopLayer: false },
		});

		const event = new WheelEvent("wheel", { cancelable: true });
		wrapper.get(".p-sheet-panel").element.dispatchEvent(event);

		expect(event.defaultPrevented).toBe(true);
	});

	it("keeps the active sheet content from chaining scroll to the page", () => {
		const source = readFileSync(
			resolve(process.cwd(), "src/components/ui/PSheet.vue"),
			"utf8",
		);

		expect(source).toMatch(
			/\.sheet-content\s*\{[\s\S]*?overscroll-behavior:\s*contain/,
		);
	});

	it("only lets the top layer close with Escape", async () => {
		const top = mount(PSheet, { props: { show: true, isTopLayer: true } });
		const shifted = mount(PSheet, { props: { show: true, isTopLayer: false } });
		await top.get(".p-sheet-panel").trigger("keydown", { key: "Escape" });
		await shifted.get(".p-sheet-panel").trigger("keydown", { key: "Escape" });
		expect(top.emitted("close")).toHaveLength(1);
		expect(shifted.emitted("close")).toBeUndefined();
	});

	it("uses a labelled icon close control", () => {
		const wrapper = mount(PSheet, {
			props: { show: true, title: "历史记录", closeType: "header" },
		});
		expect(wrapper.get('[aria-label="关闭历史记录"]')).toBeTruthy();
		expect(wrapper.text()).not.toContain("CLOSE");
	});

	it("accepts a panel class and height for a constrained bottom sheet", () => {
		const wrapper = mount(PSheet, {
			props: {
				show: true,
				side: "bottom",
				panelClass: "site-footer-sheet",
				height: "400px",
			},
		});
		const panel = wrapper.get(".p-sheet-panel");
		expect(panel.classes()).toContain("site-footer-sheet");
		expect(panel.attributes("style")).toContain("height: 400px");
	});

	it("can render above player overlays when explicitly requested", () => {
		const wrapper = mount(PSheet, {
			props: { show: true, abovePlayer: true },
		});

		expect(wrapper.get(".p-sheet-root").classes()).toContain(
			"p-sheet-root--above-player",
		);
	});

	it("focuses the close control when a header sheet opens", async () => {
		const wrapper = mount(PSheet, {
			props: { show: true, side: "bottom", title: "关于" },
		});
		document.body.appendChild(wrapper.get(".p-sheet-root").element);

		await wrapper.setProps({ show: false });
		await wrapper.setProps({ show: true });
		await nextTick();

		const closeButton = document.querySelector(".sheet-close-btn-floating");
		expect(closeButton).toBeInstanceOf(HTMLButtonElement);
		expect(document.activeElement).toBe(closeButton);
		wrapper.unmount();
	});
	it("traps focus in the active sheet and restores it on close", async () => {
		const trigger = document.createElement("button");
		document.body.append(trigger);
		trigger.focus();
		const wrapper = mount(PSheet, {
			props: { show: true, side: "bottom", title: "关于" },
		});
		const panel = wrapper.get(".p-sheet-panel").element;
		document.body.appendChild(panel);
		await nextTick();
		const closeButton = panel.querySelector<HTMLButtonElement>(
			".sheet-close-btn-floating",
		);
		expect(closeButton).toBeInstanceOf(HTMLButtonElement);
		expect(document.activeElement).toBe(closeButton);

		panel.dispatchEvent(
			new KeyboardEvent("keydown", { key: "Tab", bubbles: true }),
		);
		expect(document.activeElement).toBe(closeButton);

		await wrapper.setProps({ show: false });
		await nextTick();
		expect(document.activeElement).toBe(trigger);

		wrapper.unmount();
		trigger.remove();
	});

	it("does not let a lower full sheet steal focus or Escape from a partial sheet or nested modal", async () => {
		const originalWidth = window.innerWidth;
		Object.defineProperty(window, "innerWidth", { configurable: true, value: 1200 });

		const fullWrapper = mount(PSheet, {
			attachTo: document.body,
			props: { show: true, title: "编辑文章", mode: "full" },
			slots: { default: '<input id="full-input" />' },
		});
		await nextTick();
		await nextTick();

		const partialWrapper = mount(PSheet, {
			attachTo: document.body,
			props: { show: true, title: "发布设置", mode: "partial", partialWidth: "42rem", layerIndex: 1 },
			slots: { default: '<input id="partial-input" />' },
		});
		await nextTick();
		await nextTick();

		const partialInput = document.getElementById("partial-input") as HTMLInputElement;
		partialInput.focus();
		expect(document.activeElement).toBe(partialInput);

		// Simulate focusin inside partial sheet: lower full sheet must not steal focus back.
		const focusinEvent = new FocusEvent("focusin", { bubbles: true, cancelable: true });
		Object.defineProperty(focusinEvent, "target", { value: partialInput });
		document.dispatchEvent(focusinEvent);
		expect(document.activeElement).toBe(partialInput);

		// Pressing Escape closes only the top partial sheet, not the lower full sheet.
		partialInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
		await nextTick();
		expect(partialWrapper.emitted("close")).toHaveLength(1);
		expect(fullWrapper.emitted("close")).toBeUndefined();

		partialWrapper.unmount();
		fullWrapper.unmount();
		Object.defineProperty(window, "innerWidth", { configurable: true, value: originalWidth });
	});

	it("does not close a partial sheet when Escape is handled by a nested modal", async () => {
		const originalWidth = window.innerWidth;
		Object.defineProperty(window, "innerWidth", { configurable: true, value: 1200 });

		const PModal = (await import("../../../src/components/ui/PModal.vue")).default;
		const partialWrapper = mount(PSheet, {
			attachTo: document.body,
			props: { show: true, title: "评论", mode: "partial", partialWidth: "42rem" },
			slots: { default: '<button id="open-report">举报</button>' },
		});
		await nextTick();
		await nextTick();

		const modalWrapper = mount(PModal, {
			attachTo: document.body,
			props: { show: true, title: "举报评论" },
			slots: { default: '<textarea id="report-reason" />' },
		});
		await nextTick();
		await nextTick();

		const reasonInput = document.getElementById("report-reason") as HTMLTextAreaElement;
		reasonInput.focus();
		reasonInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
		await nextTick();

		expect(modalWrapper.emitted("close")).toHaveLength(1);
		expect(partialWrapper.emitted("close")).toBeUndefined();

		modalWrapper.unmount();
		partialWrapper.unmount();
		Object.defineProperty(window, "innerWidth", { configurable: true, value: originalWidth });
	});
});
