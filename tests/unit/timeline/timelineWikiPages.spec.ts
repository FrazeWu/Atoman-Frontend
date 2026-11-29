import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(__dirname, '../../..')

function listVueFiles(dir: string): string[] {
  const full = resolve(root, dir)
  return readdirSync(full)
    .filter((f) => f.endsWith('.vue'))
    .map((f) => `${dir}/${f}`)
}

describe('timeline wiki production copy and style contract', () => {
  const timelineVueFiles = [
    ...listVueFiles('src/views/timeline'),
    ...listVueFiles('src/components/timeline'),
  ]

  const bannedUiJargon = [
    'ST_Contains',
    'ST_Intersects',
    'ST_DWithin',
    'ST_IsValid',
    'PostGIS',
    'Dry-Run',
    '编辑说明',
    '审核理由',
    '投稿说明',
    '暂无数据',
  ]

  it('contains zero banned engineering/GIS jargon across all timeline views and components', () => {
    for (const file of timelineVueFiles) {
      const content = readFileSync(resolve(root, file), 'utf8')
      for (const word of bannedUiJargon) {
        expect(content, `${file} should not contain "${word}"`).not.toContain(word)
      }
    }
  })

  it('obeys Atoman design_system style limits across all timeline Vue files', () => {
    const heavyWeight = /font-weight:\s*(700|800|900|950)\b/
    const bannedRadius = /border-radius:\s*(8|10|12|16|20|24|999)px\b/
    const positiveShadow = /box-shadow:\s*(?!none\b)/

    for (const file of timelineVueFiles) {
      const content = readFileSync(resolve(root, file), 'utf8')
      expect(content, `${file} violates font-weight <= 600`).not.toMatch(heavyWeight)
      expect(content, `${file} violates border-radius token rule`).not.toMatch(bannedRadius)
      expect(content, `${file} violates box-shadow: none rule`).not.toMatch(positiveShadow)
    }
  })

  it('replaces all browser native dialogs and <select> controls with design system components', () => {
    const nativeDialog = /window\.(prompt|alert|confirm)\s*\(/
    const nativeSelect = /<select\b/
    const hardcodedPartialWidth = /partial-width="(?!var\(--a-comment-sheet-width\)")/

    for (const file of timelineVueFiles) {
      const content = readFileSync(resolve(root, file), 'utf8')
      expect(content, `${file} still calls browser native dialog`).not.toMatch(nativeDialog)
      expect(content, `${file} still renders native <select>`).not.toMatch(nativeSelect)
      expect(content, `${file} hardcodes PSheet partial-width instead of shared token`).not.toMatch(hardcodedPartialWidth)
    }
  })

  it('does not retain any legacy OpenLayers imports in timeline code', () => {
    for (const file of timelineVueFiles) {
      const content = readFileSync(resolve(root, file), 'utf8')
      expect(content, `${file} still imports OpenLayers`).not.toMatch(/from\s+['"]ol\//)
    }
  })
})
