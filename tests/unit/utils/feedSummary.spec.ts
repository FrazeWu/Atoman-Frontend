import { describe, expect, it } from "vitest";

import { collectReaderParagraphs } from "@/utils/feedSummary";

function paragraphsOf(html: string) {
	const root = document.createElement("div");
	root.innerHTML = html;
	return collectReaderParagraphs(root).map((node) => node.textContent?.trim());
}

describe("collectReaderParagraphs", () => {
	it("numbers outermost non-empty blocks in document order, matching the backend rule", () => {
		expect(
			paragraphsOf(
				"<div><h2>标题</h2><p>第一段 <b>加粗</b></p><ul><li>项一</li><li>项二</li></ul><p>  </p></div>",
			),
		).toEqual(["标题", "第一段 加粗", "项一", "项二"]);
	});

	it("counts a blockquote as one paragraph even when it wraps paragraphs", () => {
		expect(paragraphsOf("<blockquote><p>引文一</p><p>引文二</p></blockquote><p>正文</p>")).toEqual([
			"引文一引文二",
			"正文",
		]);
	});
});
