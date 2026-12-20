export interface TextHighlightSegment {
  text: string
  match: boolean
}

const cjkConnectors = new Set('的了与和及在是之为于而或对跟被把给到从')

function cjkFallbackTokens(token: string): string[] {
  if (!/^[\u4e00-\u9fff]{4,}$/.test(token)) return []
  const segments = Array.from(token)
    .reduce<string[][]>((acc, ch) => {
      if (cjkConnectors.has(ch)) {
        if (acc[acc.length - 1]?.length) acc.push([])
        return acc
      }
      if (!acc.length) acc.push([])
      acc[acc.length - 1].push(ch)
      return acc
    }, [])
    .filter((seg) => seg.length >= 2)

  const seen = new Set<string>()
  const out: string[] = []
  const pushUnique = (value: string) => {
    if (seen.has(value) || out.length >= 4) return
    seen.add(value)
    out.push(value)
  }

  for (const seg of segments) {
    if (seg.length === 4 || seg.length === 6) {
      for (let i = 0; i < seg.length; i += 2) {
        pushUnique(seg.slice(i, i + 2).join(''))
      }
    } else {
      pushUnique(seg.join(''))
    }
  }
  return out.length >= 2 ? out : []
}

/**
 * Splits text into segments marking matches with the given query tokens.
 * Matches are case-insensitive and whitespace-separated keywords are each matched.
 * Falls back to segmented CJK sub-terms when an unspaced Chinese query is absent verbatim.
 */
export function highlightSegments(text: string, query?: string): TextHighlightSegment[] {
  if (!text) return []
  if (!query) return [{ text, match: false }]

  let tokens = query
    .trim()
    .split(/\s+/)
    .filter(Boolean)

  if (!tokens.length) return [{ text, match: false }]

  if (tokens.length === 1 && !text.toLowerCase().includes(tokens[0].toLowerCase())) {
    const fallback = cjkFallbackTokens(tokens[0])
    if (fallback.length >= 2) {
      tokens = fallback
    }
  }

  const tokenSet = new Set(tokens.map((t) => t.toLowerCase()))
  const escaped = [...tokens]
    .sort((a, b) => b.length - a.length)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')
  const regex = new RegExp(`(${escaped})`, 'gi')
  const parts = text.split(regex)

  return parts
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      match: tokenSet.has(part.toLowerCase()),
    }))
}
