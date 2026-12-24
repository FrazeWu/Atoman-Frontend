export type BibliographyInputFormat = 'auto' | 'bibtex' | 'gbt7714'
export type BibliographyStyle = 'gbt7714' | 'apa'

export interface ParsedBibliographyEntry {
  source: 'bibtex' | 'plain'
  entryType?: string
  key?: string
  authors?: string[]
  title?: string
  journal?: string
  booktitle?: string
  publisher?: string
  address?: string
  school?: string
  year?: string
  volume?: string
  number?: string
  pages?: string
  doi?: string
  url?: string
  raw: string
}

export interface TextEdit {
  from: number
  to: number
  insert: string
}

export interface BibliographyPlanItem {
  number: number
  key?: string
  formatted: string
  definitionLine: string
  replacedCount: number
}

export interface BibliographyInsertPlan {
  items: BibliographyPlanItem[]
  changes: TextEdit[]
  replacedTotal: number
  insertedCursorMarkers: boolean
  selectionAnchor: number
}

export function nextFootnoteNumber(docText: string): number {
  let max = 0
  const pattern = /\[\^(\d+)\]|(?:^|\n)[ \t]*\^(\d+):/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(docText)) !== null) {
    const value = Number.parseInt(match[1] || match[2] || '0', 10)
    if (Number.isFinite(value) && value > max) max = value
  }
  return max + 1
}

function cleanBibValue(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/\\&/g, '&')
    .replace(/\\%/g, '%')
    .replace(/\\_/g, '_')
    .replace(/\\['"`^~=.uvHcdbkr]\{?([A-Za-z])\}?/g, '$1')
    .replace(/[{}]/g, '')
    .trim()
}

function splitAuthors(raw?: string): string[] {
  if (!raw) return []
  return raw
    .split(/\s+and\s+/i)
    .map((part) => {
      const cleaned = cleanBibValue(part)
      if (!cleaned) return ''
      if (cleaned.includes(',')) {
        const [last, first] = cleaned.split(',', 2).map((s) => s.trim())
        return first ? `${first} ${last}` : last
      }
      return cleaned
    })
    .filter(Boolean)
}

function readBalancedBraced(input: string, start: number): { value: string; next: number } {
  let depth = 0
  let i = start
  while (i < input.length) {
    const ch = input[i]
    if (ch === '\\' && i + 1 < input.length) {
      i += 2
      continue
    }
    if (ch === '{') depth += 1
    else if (ch === '}') {
      depth -= 1
      if (depth === 0) {
        return { value: input.slice(start + 1, i), next: i + 1 }
      }
    }
    i += 1
  }
  return { value: input.slice(start + 1), next: input.length }
}

function readQuoted(input: string, start: number): { value: string; next: number } {
  let i = start + 1
  while (i < input.length) {
    const ch = input[i]
    if (ch === '\\' && i + 1 < input.length) {
      i += 2
      continue
    }
    if (ch === '"') {
      return { value: input.slice(start + 1, i), next: i + 1 }
    }
    i += 1
  }
  return { value: input.slice(start + 1), next: input.length }
}

function parseBibFields(body: string): Record<string, string> {
  const fields: Record<string, string> = {}
  let i = 0
  const len = body.length
  while (i < len) {
    while (i < len && /[\s,]/.test(body[i])) i += 1
    if (i >= len) break
    const nameStart = i
    while (i < len && /[A-Za-z0-9_-]/.test(body[i])) i += 1
    const fieldName = body.slice(nameStart, i).trim().toLowerCase()
    if (!fieldName) {
      i += 1
      continue
    }
    while (i < len && /\s/.test(body[i])) i += 1
    if (body[i] !== '=') {
      while (i < len && body[i] !== ',') i += 1
      continue
    }
    i += 1
    while (i < len && /\s/.test(body[i])) i += 1
    let value = ''
    if (body[i] === '{') {
      const read = readBalancedBraced(body, i)
      value = read.value
      i = read.next
    } else if (body[i] === '"') {
      const read = readQuoted(body, i)
      value = read.value
      i = read.next
    } else {
      const valStart = i
      while (i < len && body[i] !== ',' && body[i] !== '\n') i += 1
      value = body.slice(valStart, i)
    }
    fields[fieldName] = cleanBibValue(value)
    while (i < len && body[i] !== ',') i += 1
  }
  return fields
}

export function parseBibTeX(input: string): ParsedBibliographyEntry[] {
  const entries: ParsedBibliographyEntry[] = []
  let i = 0
  while (i < input.length) {
    const at = input.indexOf('@', i)
    if (at === -1) break
    let pos = at + 1
    while (pos < input.length && /[A-Za-z]/.test(input[pos])) pos += 1
    const entryType = input.slice(at + 1, pos).trim().toLowerCase()
    while (pos < input.length && /\s/.test(input[pos])) pos += 1
    if (!entryType || input[pos] !== '{') {
      i = at + 1
      continue
    }
    const block = readBalancedBraced(input, pos)
    i = block.next
    if (['comment', 'preamble', 'string'].includes(entryType)) continue
    const raw = input.slice(at, block.next).trim()
    const commaIdx = block.value.indexOf(',')
    if (commaIdx === -1) continue
    const key = block.value.slice(0, commaIdx).trim()
    const fields = parseBibFields(block.value.slice(commaIdx + 1))
    entries.push({
      source: 'bibtex',
      entryType,
      key: key || undefined,
      authors: splitAuthors(fields.author || fields.editor),
      title: fields.title || undefined,
      journal: fields.journal || fields.journaltitle || undefined,
      booktitle: fields.booktitle || undefined,
      publisher: fields.publisher || fields.organization || undefined,
      address: fields.address || fields.location || undefined,
      school: fields.school || fields.institution || undefined,
      year: fields.year || (fields.date ? fields.date.slice(0, 4) : undefined),
      volume: fields.volume || undefined,
      number: fields.number || fields.issue || undefined,
      pages: fields.pages ? fields.pages.replace(/--+/g, '-') : undefined,
      doi: fields.doi || undefined,
      url: fields.url || undefined,
      raw,
    })
  }
  return entries
}

export function parsePlainReferences(input: string): ParsedBibliographyEntry[] {
  const normalized = input.replace(/\r\n/g, '\n').trim()
  if (!normalized) return []
  const lines = normalized.split('\n')
  const markerPattern = /^\s*(?:\[\^\s*[A-Za-z0-9_-]+\s*\]:|\[\d+\]\s*|\d+[.、]\s+)/
  const hasMarkers = lines.some((line) => markerPattern.test(line))

  const chunks: string[] = []
  if (hasMarkers) {
    let current: string[] = []
    for (const line of lines) {
      if (!line.trim()) {
        if (current.length) {
          chunks.push(current.join(' '))
          current = []
        }
        continue
      }
      if (markerPattern.test(line) && current.length) {
        chunks.push(current.join(' '))
        current = [line.trim()]
      } else {
        current.push(line.trim())
      }
    }
    if (current.length) chunks.push(current.join(' '))
  } else {
    for (const line of lines) {
      const trimmed = line.trim()
      if (trimmed) chunks.push(trimmed)
    }
  }

  return chunks
    .map((chunk) => {
      const stripped = chunk
        .replace(/^\[\^\s*([A-Za-z0-9_-]+)\s*\]:\s*/, '')
        .replace(/^\[\d+\]\s*/, '')
        .replace(/^\d+[.、]\s*/, '')
        .replace(/\s+/g, ' ')
        .trim()
      if (!stripped) return null
      return {
        source: 'plain' as const,
        raw: stripped,
      }
    })
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
}

export function parseBibliography(
  input: string,
  format: BibliographyInputFormat = 'auto',
): ParsedBibliographyEntry[] {
  const trimmed = input.trim()
  if (!trimmed) return []
  if (format === 'bibtex') return parseBibTeX(trimmed)
  if (format === 'gbt7714') return parsePlainReferences(trimmed)
  if (/@[A-Za-z]+\s*\{/.test(trimmed)) {
    const parsed = parseBibTeX(trimmed)
    if (parsed.length) return parsed
  }
  return parsePlainReferences(trimmed)
}

function gbtTypeTag(entryType?: string): string {
  switch ((entryType || '').toLowerCase()) {
    case 'article':
      return '[J]'
    case 'book':
      return '[M]'
    case 'inproceedings':
    case 'conference':
    case 'incollection':
      return '[C]'
    case 'phdthesis':
    case 'mastersthesis':
      return '[D]'
    case 'techreport':
      return '[R]'
    case 'online':
    case 'misc':
    case 'electronic':
      return '[EB/OL]'
    default:
      return ''
  }
}

function formatAuthorsForGbt(authors?: string[]): string {
  if (!authors?.length) return ''
  if (authors.length > 3) return `${authors.slice(0, 3).join(', ')}, 等`
  return authors.join(', ')
}

function formatAuthorsForApa(authors?: string[]): string {
  if (!authors?.length) return ''
  if (authors.length === 1) return authors[0]
  if (authors.length === 2) return `${authors[0]} & ${authors[1]}`
  return `${authors.slice(0, -1).join(', ')}, & ${authors[authors.length - 1]}`
}

function doiLink(doi?: string): string {
  if (!doi) return ''
  const cleaned = doi.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').trim()
  return cleaned ? `https://doi.org/${cleaned}` : ''
}

export function formatBibliographyEntry(
  entry: ParsedBibliographyEntry,
  style: BibliographyStyle = 'gbt7714',
): string {
  if (entry.source === 'plain') return entry.raw

  const link = doiLink(entry.doi) || entry.url || ''
  if (style === 'apa') {
    const parts: string[] = []
    const authors = formatAuthorsForApa(entry.authors)
    if (authors) parts.push(`${authors}.`)
    if (entry.year) parts.push(`(${entry.year}).`)
    if (entry.title) parts.push(`${entry.title}.`)
    const venue = entry.journal || entry.booktitle || entry.publisher || entry.school || ''
    if (venue) {
      const volIssue = entry.volume
        ? entry.number
          ? `${entry.volume}(${entry.number})`
          : entry.volume
        : ''
      const venueParts = [venue, volIssue, entry.pages].filter(Boolean)
      parts.push(`${venueParts.join(', ')}.`)
    }
    if (link) parts.push(link)
    return parts.join(' ').trim() || entry.raw
  }

  // GB/T 7714-2015
  const authors = formatAuthorsForGbt(entry.authors)
  const tag = gbtTypeTag(entry.entryType)
  const headParts: string[] = []
  if (authors) headParts.push(`${authors}.`)
  if (entry.title) headParts.push(`${entry.title}${tag}.`)

  const details: string[] = []
  if (entry.journal) {
    let seg = entry.journal
    if (entry.year) seg += `, ${entry.year}`
    if (entry.volume) seg += `, ${entry.volume}${entry.number ? `(${entry.number})` : ''}`
    else if (entry.number) seg += `(${entry.number})`
    if (entry.pages) seg += `: ${entry.pages}`
    details.push(`${seg}.`)
  } else if (entry.booktitle) {
    let seg = `//${entry.booktitle}`
    if (entry.address && entry.publisher) seg += `. ${entry.address}: ${entry.publisher}`
    else if (entry.publisher) seg += `. ${entry.publisher}`
    if (entry.year) seg += `, ${entry.year}`
    if (entry.pages) seg += `: ${entry.pages}`
    details.push(`${seg}.`)
  } else if (entry.publisher || entry.school) {
    const org = entry.publisher || entry.school || ''
    const place = entry.address ? `${entry.address}: ${org}` : org
    details.push(`${place}${entry.year ? `, ${entry.year}` : ''}.`)
  } else if (entry.year) {
    details.push(`${tag === '[EB/OL]' ? `(${entry.year})` : entry.year}.`)
  }

  if (link) details.push(link)
  return [...headParts, ...details].join(' ').trim() || entry.raw
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function buildBibliographyInsertPlan(
  docText: string,
  input: string,
  options: {
    inputFormat?: BibliographyInputFormat
    style?: BibliographyStyle
    cursorFrom: number
    cursorTo: number
    insertMarkersAtCursor?: boolean
  },
): BibliographyInsertPlan {
  const entries = parseBibliography(input, options.inputFormat ?? 'auto')
  if (!entries.length) {
    return {
      items: [],
      changes: [],
      replacedTotal: 0,
      insertedCursorMarkers: false,
      selectionAnchor: options.cursorTo,
    }
  }

  const style = options.style ?? 'gbt7714'
  const startNum = nextFootnoteNumber(docText)
  const items: BibliographyPlanItem[] = []
  const replacements: TextEdit[] = []

  entries.forEach((entry, index) => {
    const number = startNum + index
    const formatted = formatBibliographyEntry(entry, style)
    let replacedCount = 0

    if (entry.key) {
      const escapedKey = escapeRegExp(entry.key)
      const patterns = [
        new RegExp(`\\\\cite\\{\\s*${escapedKey}\\s*\\}`, 'g'),
        new RegExp(`\\[\\^${escapedKey}\\](?!:)`, 'g'),
      ]
      for (const pattern of patterns) {
        let match: RegExpExecArray | null
        while ((match = pattern.exec(docText)) !== null) {
          replacements.push({
            from: match.index,
            to: match.index + match[0].length,
            insert: `[^${number}]`,
          })
          replacedCount += 1
        }
      }
    }

    items.push({
      number,
      key: entry.key,
      formatted,
      definitionLine: `[^${number}]: ${formatted}`,
      replacedCount,
    })
  })

  // Deduplicate and sort replacements so offsets stay clean and non-overlapping.
  replacements.sort((a, b) => a.from - b.from || b.to - a.to)
  const filteredReplacements: TextEdit[] = []
  let lastEnd = -1
  for (const edit of replacements) {
    if (edit.from < lastEnd) continue
    filteredReplacements.push(edit)
    lastEnd = edit.to
  }

  const replacedTotal = filteredReplacements.length
  const unlinkedMarkers = items.filter((item) => item.replacedCount === 0).map((item) => `[^${item.number}]`).join('')
  const shouldInsertMarkers = Boolean(options.insertMarkersAtCursor && unlinkedMarkers)
  const cursorOverlapsReplacement = filteredReplacements.some(
    (edit) => options.cursorFrom < edit.to && options.cursorTo > edit.from,
  )

  const changes: TextEdit[] = [...filteredReplacements]
  const definitionsBlock = items.map((item) => item.definitionLine).join('\n')
  const endsWithFootnote = /(?:^|\n)[ \t]*\[\^\d+\]:[^\n]*\s*$/.test(docText)
  const leadingBreaks = docText.length === 0
    ? ''
    : endsWithFootnote
      ? (docText.endsWith('\n') ? '' : '\n')
      : docText.endsWith('\n\n')
        ? ''
        : docText.endsWith('\n')
          ? '\n'
          : '\n\n'

  let insertedCursorMarkers = false
  if (shouldInsertMarkers && !cursorOverlapsReplacement && options.cursorTo < docText.length) {
    changes.push({ from: options.cursorFrom, to: options.cursorTo, insert: unlinkedMarkers })
    insertedCursorMarkers = true
  }

  if (shouldInsertMarkers && !cursorOverlapsReplacement && options.cursorTo === docText.length) {
    changes.push({
      from: options.cursorFrom,
      to: docText.length,
      insert: `${unlinkedMarkers}\n\n${definitionsBlock}`,
    })
    insertedCursorMarkers = true
  } else {
    changes.push({
      from: docText.length,
      to: docText.length,
      insert: `${leadingBreaks}${definitionsBlock}`,
    })
  }

  changes.sort((a, b) => a.from - b.from || a.to - b.to)

  let deltaBeforeCursor = 0
  for (const edit of changes) {
    if (edit.to <= options.cursorTo && edit.from < docText.length) {
      deltaBeforeCursor += edit.insert.length - (edit.to - edit.from)
    }
  }

  return {
    items,
    changes,
    replacedTotal,
    insertedCursorMarkers,
    selectionAnchor: Math.max(0, options.cursorTo + deltaBeforeCursor),
  }
}
