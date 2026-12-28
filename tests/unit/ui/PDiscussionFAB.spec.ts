import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("PDiscussionFAB layout contract", () => {
	it("centers the desktop discussion button vertically on the right edge while keeping mobile static", () => {
		const source = readFileSync(
			resolve(process.cwd(), "src/components/ui/PDiscussionFAB.vue"),
			"utf8",
		);

		expect(source).toContain("top: 50%;");
		expect(source).toContain("transform: translateY(-50%);");
		expect(source).toContain("transform: translate(-2px, -50%);");
		expect(source).not.toContain("bottom: calc(2.5rem");
		expect(source).toMatch(/@media\s*\(max-width:\s*767px\)[\s\S]*?position:\s*static;/);
	});
});
