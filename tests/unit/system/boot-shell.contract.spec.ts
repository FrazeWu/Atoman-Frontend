import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const readSource = (relativePath: string) =>
  readFileSync(path.resolve(process.cwd(), relativePath), 'utf8')

describe('boot shell and content reveal contract', () => {
  it('renders an inline shell skeleton on non-portal routes and styles SEO fallback cleanly', () => {
    const html = readSource('index.html')
    expect(html).toContain('document.documentElement.dataset.bootShell = ""')
    expect(html).toContain('html[data-boot-shell] #app > [data-seo-fallback]')
    expect(html).toContain('html[data-boot-shell] body::before')
    expect(html).toContain('html[data-boot-shell] #app::before')
    expect(html).toContain('[data-seo-fallback] img')
    expect(html).toContain('prefers-reduced-motion: reduce')
  })

  it('clears the boot shell on mount and error in both desktop and mobile entrypoints', () => {
    const helper = readSource('src/utils/bootShell.ts')
    expect(helper).toContain('delete document.documentElement.dataset.bootShell')
    for (const entry of ['src/main.ts', 'apps/mobile/main.ts']) {
      const source = readSource(entry)
      expect(source).toContain('clearBootShell();')
      expect(source).toContain('clearBootShell(true);')
    }
  })

  it('fades main and reader content in after the shell mounts', () => {
    expect(readSource('src/App.vue')).toContain('app-content-reveal')
    expect(readSource('src/components/blog/blogPostReader.css')).toContain('post-reader-content-reveal')
  })
})
