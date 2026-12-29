import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");
const sourceText = (directory: string): string =>
  readdirSync(resolve(root, directory))
    .flatMap((name) => {
      const relativePath = `${directory}/${name}`;
      const absolutePath = resolve(root, relativePath);
      return statSync(absolutePath).isDirectory()
        ? [sourceText(relativePath)]
        : /\.(?:css|vue)$/.test(name)
          ? [read(relativePath)]
          : [];
    })
    .join("\n");

describe("modern flat UI design-system contract", () => {
	it("defines shared motion tokens and explicit transition properties", () => {
		const css = read("src/style.css");
		const source = sourceText("src");

		expect(css).toContain("--a-motion-micro: 140ms;");
		expect(css).toContain("--a-motion-state: 220ms;");
		expect(css).toContain("--a-motion-navigation: 520ms;");
		expect(css).toContain("--a-motion-ease-enter: cubic-bezier(0.16, 1, 0.3, 1);");
		expect(css).not.toContain("prefers-reduced-motion: reduce");
		expect(source).not.toMatch(/transition:\s*all\b/);
	});

	it("defines the desktop content and recommendation layout contract", () => {
		const css = read("src/style.css");
		const rules = read(".claude/rules/design_system.md");

		expect(css).toContain("--a-content-max-width: 80rem;");
		expect(css).toContain("--a-recommendation-width: 20rem;");
		expect(css).toContain("--a-comment-sheet-width: 42rem;");
		expect(css).toContain("--a-content-column-gap: 2rem;");
		expect(css).toContain(".a-content-frame");
		expect(css).toContain("max-width: var(--a-content-max-width);");
		expect(rules).toContain("## Desktop Content Layout");
		expect(rules).toContain("## Desktop Sheet Scope");
		expect(rules).toContain("var(--a-recommendation-width)");
		expect(rules).toContain("所有 partial Sheet 都必须使用这个共享 token");
	});

	it("uses neutral semantic tokens and soft geometry", () => {
    const css = read("src/style.css");

    expect(css).toContain("--a-color-surface-muted: #f1f5f9;");
    expect(css).toContain("--a-color-text: #0f172a;");
    expect(css).toContain("--a-color-text-secondary: #334155;");
    expect(css).toContain("--a-color-border-soft: #e2e8f0;");
    expect(css).toContain("--a-font-sans:");
    expect(css).toContain("--a-font-mono:");
    expect(css).toContain("--a-radius-control: 4px;");
    expect(css).toContain("--a-shadow-sm: none;");
  });

  it("uses the active theme background for the application content", () => {
    const app = read("src/App.vue");

    expect(app).toContain("background: var(--a-color-bg);");
    expect(app).not.toMatch(/\.app-main\s*\{[^}]*background:\s*#fff;/s);
  });

  it("does not expose the retired paper and ink token vocabulary", () => {
    const css = read("src/style.css");

    expect(css).not.toMatch(/--a-color-(?:paper|ink|tape)/);
    expect(css).not.toMatch(/--a-font-(?:serif|meta)/);
    expect(css).not.toMatch(/--a-shadow-paper/);
  });

  it("keeps shared cards quiet until interaction", () => {
    const source = read("src/components/ui/PCard.vue");

    expect(source).toContain("border: 1px solid var(--a-color-border-soft);");
    expect(source).toContain("border-radius: var(--a-radius-card);");
    expect(source).not.toContain("box-shadow: var(--a-shadow-sm);");
    expect(source).not.toMatch(
      /dashed|border-left|text-decoration:\s*underline/,
    );
  });

  it("uses compact shared headings", () => {
    const pageHeader = read("src/components/ui/PPageHeader.vue");
    const sectionHeader = read("src/components/ui/PSectionHeader.vue");

    expect(pageHeader).toContain("font-size: 2rem;");
    expect(sectionHeader).toContain("font-size: 1.5rem;");
    expect(pageHeader).not.toMatch(/font-size:\s*3(?:\.\d+)?rem/);
    expect(sectionHeader).not.toMatch(/font-size:\s*2\.75rem/);
  });

  it("removes retired paper decoration from shared controls while preserving the academic reader", () => {
    const source = sourceText("src");
    const sharedControls = sourceText("src/components/ui");
    const reader = read("src/components/blog/BlogPostReader.vue");

    expect(existsSync(resolve(root, "src/assets/paper-ink.css"))).toBe(false);
    expect(sharedControls).not.toMatch(/paper-[\w-]+/);
    expect(source).not.toMatch(/\bdashed\b/);
    expect(source).not.toContain("var(--a-font-mono)");
    expect(sharedControls).not.toMatch(/repeating-linear-gradient/);
    expect(source).not.toMatch(/box-shadow:\s*-?\d+px\s+-?\d+px\s+0(?:px)?/);
    expect(reader).toContain('class="academic-paper"');
    expect(reader).not.toContain("aspect-ratio: 210 / 297;");
    expect(reader).toContain("height: auto;");
    expect(reader).toContain("grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);");
    expect(reader).not.toContain("column-count: 2;");
  });

  it("uses neutral shared field naming and standard form styling", () => {
    const choice = read("src/components/ui/PChoiceField.vue");
    const country = read("src/components/ui/PCountryRegionField.vue");
    const select = read("src/components/ui/PSelect.vue");
    const textarea = read("src/components/ui/PTextarea.vue");

    expect(choice).not.toMatch(/paper-|a-font-mono|choice-dot/);
    expect(country).not.toMatch(/paper-|a-font-mono|field-dot/);
    expect(select).not.toMatch(/a-font-mono|p-field-dot/);
    expect(textarea).not.toMatch(
      /a-font-mono|p-field-dot|Ruled lines|background-image/,
    );
    expect(textarea).toContain("border: 1px solid var(--a-color-border-soft);");
  });

  it("prohibits backdrop-filter blur across all source files", () => {
    const source = sourceText("src");
    expect(source).not.toMatch(/backdrop-filter:\s*blur/);
  });

  it("enforces pure-white surface and 4px radius on PToast and PDirectoryNav", () => {
    const toast = read("src/components/ui/PToast.vue");
    const nav = read("src/components/ui/PDirectoryNav.vue");
    const field = read("src/components/ui/PField.vue");

    expect(toast).not.toContain("border-radius: 8px");
    expect(nav).not.toContain("border-radius: 8px");
    expect(field).not.toMatch(/font-weight:\s*700/);
    expect(field).not.toContain("text-red-500");
  });
});
