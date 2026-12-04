import type { DebateResourceKind } from '@/types'

export const resourceKinds = [
  'post',
  'short_note',
  'thread',
  'debate',
  'feed',
  'article',
  'artist',
  'album',
  'song',
  'playlist',
  'podcast',
  'episode',
  'video',
  'person',
  'event',
  'channel',
  'collection',
  'comment',
] as const satisfies readonly DebateResourceKind[]

export const resourceKindLabels: Record<DebateResourceKind, string> = {
  post: '文章',
  short_note: '短笺',
  thread: '主题',
  debate: '辩题',
  feed: '订阅源',
  article: '资讯',
  artist: '艺术家',
  album: '专辑',
  song: '歌曲',
  playlist: '歌单',
  podcast: '播客',
  episode: '单集',
  video: '视频',
  person: '人物',
  event: '事件',
  channel: '频道',
  collection: '合集',
  comment: '评论',
}

export interface ReferenceDisplayInfo {
  label?: string
  href?: string
  available?: boolean
  rejected?: boolean
}

export type InlineReferenceSegment =
  | { type: 'text'; text: string }
  | {
      type: 'reference'
      raw: string
      kind: DebateResourceKind
      kindLabel: string
      id: string
      qualifier: ResourceReferenceQualifier
      label: string
      href?: string
      available: boolean
      rejected: boolean
    }

export type ResourceReferenceQualifier = '' | 'support' | 'oppose'

export interface ResourceReference {
  raw: string
  kind: DebateResourceKind
  id: string
  qualifier: ResourceReferenceQualifier
  from: number
  to: number
}

const resourceKindSet = new Set<string>(resourceKinds)
const uuidPattern = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}'
const referencePattern = new RegExp(
  `@([a-z_]+):(${uuidPattern})(?::([a-z]+))?`,
  'g',
)
const candidateReferencePattern = /@[a-z_]+:[^\s`<>，。；、：！？）)》」』"'.,]+/gi
const startBoundaryCharacter = /[\p{L}\p{N}_@-]/u
const endBoundaryCharacter = /[\p{L}\p{N}_-]/u

interface TextRange {
  from: number
  to: number
}

const blockHtmlTags = new Set([
  'address', 'article', 'aside', 'base', 'basefont', 'blockquote', 'body', 'caption',
  'center', 'col', 'colgroup', 'dd', 'details', 'dialog', 'dir', 'div', 'dl', 'dt',
  'fieldset', 'figcaption', 'figure', 'footer', 'form', 'frame', 'frameset',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'head', 'header', 'hr', 'html', 'iframe',
  'legend', 'li', 'link', 'main', 'menu', 'menuitem', 'nav', 'noframes', 'ol',
  'optgroup', 'option', 'p', 'param', 'pre', 'script', 'search', 'section',
  'style', 'summary', 'table', 'tbody', 'td', 'textarea', 'tfoot', 'th', 'thead',
  'title', 'tr', 'track', 'ul',
])

function skipQuotedTitle(content: string, start: number): number | null {
  const quote = content[start]
  if (quote !== '"' && quote !== '\'' && quote !== '(') return null
  const closeChar = quote === '(' ? ')' : quote
  let i = start + 1
  while (i < content.length) {
    if (content[i] === '\\' && i + 1 < content.length) {
      i += 2
      continue
    }
    if (content[i] === closeChar) return i + 1
    if (content[i] === '\n') return null
    i += 1
  }
  return null
}

function collectExcludedRanges(content: string): TextRange[] {
  const ranges: TextRange[] = []
  let i = 0
  let lineStart = true
  let fenceChar = ''
  let fenceLen = 0
  let fenceStart = -1

  while (i < content.length) {
    if (lineStart) {
      let indent = 0
      let j = i
      while (j < content.length && (content[j] === ' ' || content[j] === '\t')) {
        indent += content[j] === '\t' ? 4 : 1
        j += 1
      }

      if (fenceChar) {
        let closeCount = 0
        while (j + closeCount < content.length && content[j + closeCount] === fenceChar) {
          closeCount += 1
        }
        const afterFence = content.slice(j + closeCount).match(/^[^\n]*/)
        if (indent < 4 && closeCount >= fenceLen && (!afterFence || /^[ \t]*$/.test(afterFence[0]))) {
          const lineEnd = content.indexOf('\n', j + closeCount)
          const to = lineEnd === -1 ? content.length : lineEnd
          ranges.push({ from: fenceStart, to })
          fenceChar = ''
          fenceLen = 0
          fenceStart = -1
          i = lineEnd === -1 ? content.length : lineEnd + 1
          lineStart = true
          continue
        }
        const lineEnd = content.indexOf('\n', i)
        i = lineEnd === -1 ? content.length : lineEnd + 1
        lineStart = true
        continue
      }

      if (indent < 4 && j < content.length && (content[j] === '`' || content[j] === '~')) {
        const ch = content[j]
        let count = 0
        while (j + count < content.length && content[j + count] === ch) {
          count += 1
        }
        if (count >= 3) {
          const lineEnd = content.indexOf('\n', j + count)
          const info = lineEnd === -1 ? content.slice(j + count) : content.slice(j + count, lineEnd)
          if (ch !== '`' || !info.includes('`')) {
            fenceChar = ch
            fenceLen = count
            fenceStart = i
            i = lineEnd === -1 ? content.length : lineEnd + 1
            lineStart = true
            continue
          }
        }
      }

      if (indent >= 4 && j < content.length && content[j] !== '\n') {
        const lineEnd = content.indexOf('\n', i)
        const to = lineEnd === -1 ? content.length : lineEnd
        ranges.push({ from: i, to })
        i = lineEnd === -1 ? content.length : lineEnd + 1
        lineStart = true
        continue
      }

      if (indent < 4 && content[j] === '<') {
        const blockTagMatch = content.slice(j).match(/^<\/?([a-zA-Z][a-zA-Z0-9-]*)(?:[\s/>]|$)/)
        if (blockTagMatch && blockHtmlTags.has(blockTagMatch[1]!.toLowerCase())) {
          const emptyLineIdx = content.indexOf('\n\n', j)
          const to = emptyLineIdx === -1 ? content.length : emptyLineIdx
          ranges.push({ from: i, to })
          i = emptyLineIdx === -1 ? content.length : emptyLineIdx + 2
          lineStart = true
          continue
        }
      }
    }

    const ch = content[i]
    if (ch === '\n') {
      lineStart = true
      i += 1
      continue
    }
    lineStart = false

    if (ch === '\\' && i + 1 < content.length) {
      i += 2
      continue
    }

    if (ch === '`') {
      let tickLen = 0
      while (i + tickLen < content.length && content[i + tickLen] === '`') {
        tickLen += 1
      }
      const closeRe = new RegExp(`(?<!\`)\`{${tickLen}}(?!\`)`, 'g')
      closeRe.lastIndex = i + tickLen
      const closeMatch = closeRe.exec(content)
      if (closeMatch) {
        const spanEnd = closeMatch.index + tickLen
        ranges.push({ from: i, to: spanEnd })
        i = spanEnd
        continue
      }
      i += tickLen
      continue
    }

    if (ch === '<') {
      if (content.startsWith('<!--', i)) {
        const endComment = content.indexOf('-->', i + 4)
        const to = endComment === -1 ? content.length : endComment + 3
        ranges.push({ from: i, to })
        i = to
        continue
      }
      if (content.startsWith('<?', i)) {
        const endPi = content.indexOf('?>', i + 2)
        const to = endPi === -1 ? content.length : endPi + 2
        ranges.push({ from: i, to })
        i = to
        continue
      }
      const autolinkOrTag = content.slice(i).match(/^<(?:[a-zA-Z][a-zA-Z0-9+.-]*:[^>\s]+|\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s+[^<>]*?)?\s*\/?)>/)
      if (autolinkOrTag) {
        const to = i + autolinkOrTag[0].length
        ranges.push({ from: i, to })
        i = to
        continue
      }
    }

    if (ch === ']' && content[i + 1] === '(') {
      let pos = i + 2
      while (pos < content.length && (content[pos] === ' ' || content[pos] === '\t')) pos += 1
      let depth = 0
      let validDest = false
      while (pos < content.length) {
        const c = content[pos]
        if (c === '\\' && pos + 1 < content.length) {
          pos += 2
          continue
        }
        if (c === '\n') break
        if (c === '(') depth += 1
        if (c === ')') {
          if (depth === 0) {
            validDest = true
            pos += 1
            break
          }
          depth -= 1
        }
        if (depth === 0 && (c === ' ' || c === '\t')) {
          let titlePos = pos
          while (titlePos < content.length && (content[titlePos] === ' ' || content[titlePos] === '\t')) titlePos += 1
          if (titlePos < content.length) {
            const afterTitle = skipQuotedTitle(content, titlePos)
            if (afterTitle !== null) {
              pos = afterTitle
              while (pos < content.length && (content[pos] === ' ' || content[pos] === '\t')) pos += 1
              if (content[pos] === ')') {
                validDest = true
                pos += 1
              }
              break
            }
          }
        }
        pos += 1
      }
      if (validDest) {
        ranges.push({ from: i + 1, to: pos })
        i = pos
        continue
      }
    }

    if ((ch === 'h' || ch === 'H') && /^https?:\/\/[^\s<>\])"']+/.test(content.slice(i))) {
      const urlMatch = content.slice(i).match(/^https?:\/\/[^\s<>\])"']+/)!
      const to = i + urlMatch[0].length
      ranges.push({ from: i, to })
      i = to
      continue
    }

    i += 1
  }

  if (fenceStart !== -1) {
    ranges.push({ from: fenceStart, to: content.length })
  }

  return ranges
}

function previousCharacter(content: string, index: number) {
  if (index === 0) return ''
  const lastUnit = content.charCodeAt(index - 1)
  const start = lastUnit >= 0xDC00 && lastUnit <= 0xDFFF && index > 1
    ? index - 2
    : index - 1
  return content.slice(start, index)
}

function nextCharacter(content: string, index: number) {
  if (index >= content.length) return ''
  return String.fromCodePoint(content.codePointAt(index)!)
}

function hasValidBoundaries(content: string, from: number, to: number) {
  const before = previousCharacter(content, from)
  const after = nextCharacter(content, to)
  return (!before || !startBoundaryCharacter.test(before))
    && (!after || (after !== ':' && !endBoundaryCharacter.test(after)))
}

function overlapsExcludedRange(from: number, to: number, ranges: TextRange[]) {
  return ranges.some(range => from < range.to && to > range.from)
}

export function parseResourceReferences(content: string): ResourceReference[] {
  const references: ResourceReference[] = []
  const excludedRanges = collectExcludedRanges(content)

  for (const match of content.matchAll(referencePattern)) {
    const kind = match[1]
    const id = match[2]
    const qualifier = match[3] ?? ''
    if (!kind || !id || match.index === undefined || !resourceKindSet.has(kind)) continue
    const from = match.index
    const to = from + match[0].length
    if (!hasValidBoundaries(content, from, to) || overlapsExcludedRange(from, to, excludedRanges)) continue
    if (kind === 'debate') {
      if (qualifier !== '' && qualifier !== 'support' && qualifier !== 'oppose') continue
    } else if (qualifier !== '') {
      continue
    }

    references.push({
      raw: match[0],
      kind: kind as DebateResourceKind,
      id,
      qualifier: qualifier as ResourceReferenceQualifier,
      from,
      to,
    })
  }

  return references
}

export function hasInvalidDebateReferenceSyntax(content: string) {
  const validReferences = new Set(
    parseResourceReferences(content).map(reference => reference.raw),
  )
  const excludedRanges = collectExcludedRanges(content)
  for (const match of content.matchAll(candidateReferencePattern)) {
    const index = match.index
    const candidate = match[0]
    if (index === undefined) continue
    if (overlapsExcludedRange(index, index + candidate.length, excludedRanges)) continue
    if (!validReferences.has(candidate)) return true
  }
  return false
}

export function segmentTextWithReferences(
  content: string,
  lookup?: ReadonlyMap<string, ReferenceDisplayInfo>,
): InlineReferenceSegment[] {
  if (!content) return []
  const parsed = parseResourceReferences(content)
  if (parsed.length === 0) {
    return [{ type: 'text', text: content }]
  }

  const segments: InlineReferenceSegment[] = []
  let cursor = 0
  for (const reference of parsed) {
    if (reference.from > cursor) {
      segments.push({ type: 'text', text: content.slice(cursor, reference.from) })
    }
    const key = `${reference.kind}:${reference.id}`
    const info = lookup?.get(key)
    const kindLabel = resourceKindLabels[reference.kind] || reference.kind
    const available = info?.available !== false
    const href = available && info?.href && info.href !== '#' ? info.href : undefined
    segments.push({
      type: 'reference',
      raw: reference.raw,
      kind: reference.kind,
      kindLabel,
      id: reference.id,
      qualifier: reference.qualifier,
      label: info?.label?.trim() || `站内${kindLabel}`,
      href,
      available,
      rejected: Boolean(info?.rejected),
    })
    cursor = reference.to
  }
  if (cursor < content.length) {
    segments.push({ type: 'text', text: content.slice(cursor) })
  }
  return segments
}

export function humanizeReferenceTokens(
  content: string,
  lookup?: ReadonlyMap<string, ReferenceDisplayInfo>,
): string {
  return segmentTextWithReferences(content, lookup)
    .map((segment) => (
      segment.type === 'text'
        ? segment.text
        : `「${segment.kindLabel} · ${segment.label}」`
    ))
    .join('')
}

export function removeReferenceToken(content: string, rawToken: string): string {
  const parsed = parseResourceReferences(content)
  const match = parsed.find((item) => item.raw === rawToken)
  if (!match) return content
  const before = content.slice(0, match.from)
  const after = content.slice(match.to)
  return `${before}${after}`.replace(/[ \t]{2,}/g, ' ').trim()
}
