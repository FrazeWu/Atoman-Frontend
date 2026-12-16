import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (relPath: string) =>
	readFileSync(resolve(process.cwd(), relPath), "utf8");

describe("extracted child component scoped CSS ownership", () => {
	it("imports subscriptionManage.css cleanly in extracted feed management panels", () => {
		for (const panelPath of [
			"src/components/feed/subscription-manage/SubscriptionGroupPanel.vue",
			"src/components/feed/subscription-manage/SubscriptionKeywordsPanel.vue",
			"src/components/feed/subscription-manage/SubscriptionSourcePanel.vue",
		]) {
			const src = read(panelPath);
			expect(src).toContain("<style scoped>");
			expect(src).toContain('@import "./subscriptionManage.css";');
		}
		const sheetSrc = read("src/components/feed/SubscriptionManageSheet.vue");
		expect(sheetSrc).not.toContain(".batch-tools--combined {");
	});

	it("removes default ordered list markers and indent on MusicCreationAlbumPreviewStep track list", () => {
		const previewSrc = read("src/components/music/MusicCreationAlbumPreviewStep.vue");
		const trackListRule = previewSrc.match(/\.album-preview-step__tracks\s*\{[^}]*\}/)?.[0] ?? "";
		expect(trackListRule).toContain("list-style: none;");
		expect(trackListRule).toContain("padding: 0;");
	});

	it("owns scoped styles on PostEditorDraftRecoveryModal, TimelineEventFormSection, and BookResourceVersions", () => {
		const modalSrc = read("src/components/blog/PostEditorDraftRecoveryModal.vue");
		expect(modalSrc).toContain("<style scoped>");
		expect(modalSrc).toContain(".draft-recovery-body");
		expect(modalSrc).toContain(".draft-recovery-actions");

		const timelineFormSrc = read("src/components/timeline/TimelineEventFormSection.vue");
		expect(timelineFormSrc).toContain("<style scoped>");
		expect(timelineFormSrc).toContain(".form-group");
		expect(timelineFormSrc).toContain(".form-label");

		const bookVersionsSrc = read("src/components/books/BookResourceVersions.vue");
		expect(bookVersionsSrc).toContain("@/views/books/bookPrivate.css");
		expect(bookVersionsSrc).toContain("@/views/books/bookCatalog.css");
		expect(bookVersionsSrc).toContain("<style scoped>");
		expect(bookVersionsSrc).toContain(".private-books__toolbar");
	});
});
