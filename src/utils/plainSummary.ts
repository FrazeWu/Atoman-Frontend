const HTML_ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
}

/**
 * Strips raw Markdown/directive syntax (e.g. `:::music{...}`, `[^1]`, tables,
 * headings, links) and decodes common HTML entities for clean card summaries.
 */
export function sanitizeCardSummary(raw?: string | null): string {
  if (!raw) return ''
  let text = String(raw)
  // Decode HTML entities first (handles double-encoded &amp;amp; safely in one extra pass)
  for (let i = 0; i < 2; i += 1) {
    text = text.replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/gi, (m) => HTML_ENTITY_MAP[m.toLowerCase()] ?? m)
  }
  // Remove custom container directives like :::music{id="..."} ... :::
  text = text.replace(/:::\w+(?:\{[^}]*\})?[\s\S]*?:::/g, ' ')
  text = text.replace(/:::\w+(?:\{[^}]*\})?/g, ' ')
  // Remove fenced code blocks and inline code backticks
  text = text.replace(/```[\s\S]*?```/g, ' ')
  text = text.replace(/`([^`]+)`/g, '$1')
  // Remove markdown footnotes like [^1] or [^note]: ...
  text = text.replace(/\[\^[^\]]+\]:?/g, '')
  // Remove markdown table separator lines and pipe delimiters
  text = text.replace(/^\s*\|?(?:\s*:?-+:?\s*\|)+\s*$/gm, ' ')
  text = text.replace(/\|/g, ' ')
  // Convert markdown images/links to plain text
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  // Strip heading/quote/list/emphasis markers
  text = text.replace(/(^|\s)[#>*~_]+(?=\s|$)/g, ' ')
  text = text.replace(/(\*\*|__|\*|~~)/g, '')
  // Collapse whitespace
  return text.replace(/\s+/g, ' ').trim()
}
