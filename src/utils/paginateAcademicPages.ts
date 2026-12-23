export interface AcademicPage {
  leftHtml: string
  rightHtml: string
}

export interface MeasuredAcademicBlock {
  html: string
  height: number
  marginTop: number
  marginBottom: number
  isHeading: boolean
}

export interface AcademicPaginationOptions {
  firstPageColHeight: number
  otherPageColHeight: number
  columnGap?: number
}

const HEADING_TAGS = new Set(['H1', 'H2', 'H3', 'H4'])

function unpackFootnoteSection(sectionEl: HTMLElement): string[] | null {
  const ol = Array.from(sectionEl.children).find((child) => child.tagName === 'OL') as HTMLOListElement | undefined
  if (!ol) return null
  const items = Array.from(ol.children).filter((child) => child.tagName === 'LI')
  if (!items.length) return null

  const headerNodes = Array.from(sectionEl.children).filter((child) => child !== ol)
  const baseStart = Number.parseInt(ol.getAttribute('start') || '1', 10) || 1
  const ownerDoc = sectionEl.ownerDocument

  return items.map((li, index) => {
    const fragment = ownerDoc.createElement('section')
    for (const attr of Array.from(sectionEl.attributes)) {
      fragment.setAttribute(attr.name, attr.value)
    }
    fragment.classList.add(
      'footnotes',
      'footnote-fragment',
      index === 0 ? 'footnote-fragment--first' : 'footnote-fragment--cont',
    )
    if (index === 0) {
      for (const header of headerNodes) {
        fragment.appendChild(header.cloneNode(true))
      }
    }
    const singleOl = ownerDoc.createElement('ol')
    for (const attr of Array.from(ol.attributes)) {
      if (attr.name !== 'start') singleOl.setAttribute(attr.name, attr.value)
    }
    singleOl.setAttribute('start', String(baseStart + index))
    singleOl.appendChild(li.cloneNode(true))
    fragment.appendChild(singleOl)
    return fragment.outerHTML
  })
}

function unpackListElement(listEl: HTMLElement): string[] | null {
  const items = Array.from(listEl.children).filter((child) => child.tagName === 'LI')
  if (items.length <= 1 || items.length !== listEl.children.length) return null

  const isOrdered = listEl.tagName === 'OL'
  const baseStart = isOrdered ? Number.parseInt(listEl.getAttribute('start') || '1', 10) || 1 : 1
  const ownerDoc = listEl.ownerDocument

  return items.map((li, index) => {
    const singleList = ownerDoc.createElement(listEl.tagName.toLowerCase())
    for (const attr of Array.from(listEl.attributes)) {
      if (attr.name !== 'start') singleList.setAttribute(attr.name, attr.value)
    }
    if (isOrdered) singleList.setAttribute('start', String(baseStart + index))
    const posClass = index === 0
      ? 'academic-list-fragment--first'
      : index === items.length - 1
        ? 'academic-list-fragment--last'
        : 'academic-list-fragment--mid'
    singleList.classList.add('academic-list-fragment', posClass)
    singleList.appendChild(li.cloneNode(true))
    return singleList.outerHTML
  })
}

export function extractAcademicBlocks(content: string): string[] {
  if (!content || typeof document === 'undefined') return content ? [content] : []
  const doc = document.implementation.createHTMLDocument('academic-reader')
  doc.body.innerHTML = content
  const root = doc.body.querySelector(':scope > [data-atoman-sanitize-root]') ?? doc.body
  const blocks: string[] = []
  for (const child of Array.from(root.children)) {
    const el = child as HTMLElement
    if (el.tagName === 'HR' && el.hasAttribute('data-footnotes')) continue
    if (el.tagName === 'SECTION' && (el.classList.contains('footnotes') || el.hasAttribute('data-footnotes'))) {
      const unpacked = unpackFootnoteSection(el)
      if (unpacked) {
        blocks.push(...unpacked)
        continue
      }
    }
    if (el.tagName === 'OL' || el.tagName === 'UL') {
      const unpacked = unpackListElement(el)
      if (unpacked) {
        blocks.push(...unpacked)
        continue
      }
    }
    if (el.outerHTML) blocks.push(el.outerHTML)
  }
  return blocks.length ? blocks : [content]
}

export function paginateAcademicContentFallback(
  content: string,
  maxCharsPerColumn = 900,
): AcademicPage[] {
  if (!content) return []
  const blocks = extractAcademicBlocks(content)
  if (!blocks.length) return []

  const pages: AcademicPage[] = []
  let left: string[] = []
  let right: string[] = []
  let col: 'left' | 'right' = 'left'
  let colLen = 0

  const stripTextLen = (html: string) => {
    if (typeof document !== 'undefined') {
      const div = document.createElement('div')
      div.innerHTML = html
      return div.textContent?.trim().length ?? 0
    }
    return html.replace(/<[^>]+>/g, '').trim().length
  }

  for (const html of blocks) {
    const len = stripTextLen(html)
    const hasItems = col === 'left' ? left.length > 0 : right.length > 0
    if (hasItems && colLen + len > maxCharsPerColumn) {
      if (col === 'left') {
        col = 'right'
        colLen = 0
      } else {
        pages.push({ leftHtml: left.join(''), rightHtml: right.join('') })
        left = []
        right = []
        col = 'left'
        colLen = 0
      }
    }
    if (col === 'left') left.push(html)
    else right.push(html)
    colLen += len
  }

  if (left.length || right.length) {
    pages.push({ leftHtml: left.join(''), rightHtml: right.join('') })
  }
  return pages
}

export function paginateBlocksByHeight(
  blocks: MeasuredAcademicBlock[],
  options: AcademicPaginationOptions,
): AcademicPage[] {
  if (!blocks.length) return []

  const firstLimit = Math.max(options.firstPageColHeight, 120)
  const otherLimit = Math.max(options.otherPageColHeight, 120)

  const pages: AcademicPage[] = []
  let left: string[] = []
  let right: string[] = []
  let col: 'left' | 'right' = 'left'
  let pageIndex = 0
  let usedHeight = 0
  let prevMarginBottom = 0

  const currentLimit = () => (pageIndex === 0 ? firstLimit : otherLimit)
  const currentColEmpty = () => (col === 'left' ? left.length === 0 : right.length === 0)

  const advanceColumn = () => {
    if (col === 'left') {
      col = 'right'
    } else {
      pages.push({ leftHtml: left.join(''), rightHtml: right.join('') })
      left = []
      right = []
      col = 'left'
      pageIndex += 1
    }
    usedHeight = 0
    prevMarginBottom = 0
  }

  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i]
    const collapsedTop = currentColEmpty() ? 0 : Math.max(prevMarginBottom, block.marginTop)
    const addedHeight = collapsedTop + block.height
    const limit = currentLimit()

    // Keep headings with the following block when possible so headings are not orphaned at column bottoms.
    if (block.isHeading && !currentColEmpty() && i + 1 < blocks.length) {
      const next = blocks[i + 1]
      const gapToNext = Math.max(block.marginBottom, next.marginTop)
      if (usedHeight + addedHeight + gapToNext + next.height > limit) {
        advanceColumn()
      }
    }

    const activeLimit = currentLimit()
    const recomputedGap = currentColEmpty() ? 0 : Math.max(prevMarginBottom, block.marginTop)
    if (!currentColEmpty() && usedHeight + recomputedGap + block.height > activeLimit) {
      advanceColumn()
    }

    const finalGap = currentColEmpty() ? 0 : Math.max(prevMarginBottom, block.marginTop)
    if (col === 'left') left.push(block.html)
    else right.push(block.html)
    usedHeight += finalGap + block.height
    prevMarginBottom = block.marginBottom
  }

  if (left.length || right.length) {
    pages.push({ leftHtml: left.join(''), rightHtml: right.join('') })
  }
  return pages
}

export function measureAndPaginateAcademicContent(
  content: string,
  containerEl: HTMLElement,
  mastheadHeight: number,
): AcademicPage[] | null {
  if (!content || typeof window === 'undefined') return null
  const containerWidth = containerEl.getBoundingClientRect().width
  if (containerWidth < 100) return null

  const remPx = Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16
  const maxPaperWidth = 52 * remPx
  const paperWidth = Math.min(containerWidth, maxPaperWidth)
  if (paperWidth <= 640) {
    return [{ leftHtml: content, rightHtml: '' }]
  }

  const paperPadX = 2.25 * remPx * 2
  const paperPadTop = 1.5 * remPx
  const paperPadBottom = 1.25 * remPx
  const headerHeight = 1.8 * remPx + 1.0 * remPx
  const footerHeight = 2.0 * remPx + 1.1 * remPx
  const colGap = 2.0 * remPx
  const innerWidth = paperWidth - paperPadX
  const colWidth = Math.max(160, (innerWidth - colGap) / 2)
  const paperHeight = Math.round((paperWidth * 297) / 210)
  const baseColHeight = Math.max(200, paperHeight - paperPadTop - paperPadBottom - headerHeight - footerHeight - 4)
  const firstPageColHeight = Math.max(140, baseColHeight - mastheadHeight)

  const blocksHtml = extractAcademicBlocks(content)
  if (!blocksHtml.length) return []

  const scopeAttrs = Array.from(containerEl.attributes).filter((attr) => attr.name.startsWith('data-v-'))
  const probeBody = document.createElement('div')
  probeBody.className = 'academic-paper__body prose-blog prose-blog-academic academic-pagination-probe'
  probeBody.setAttribute('aria-hidden', 'true')
  probeBody.style.cssText = [
    'position:absolute',
    'left:-99999px',
    'top:0',
    `width:${colWidth}px`,
    'visibility:hidden',
    'pointer-events:none',
    'box-sizing:border-box',
  ].join(';')
  const probe = document.createElement('div')
  probe.className = 'academic-paper__col'
  for (const attr of scopeAttrs) {
    probeBody.setAttribute(attr.name, attr.value)
    probe.setAttribute(attr.name, attr.value)
  }
  probe.innerHTML = blocksHtml.join('')
  probeBody.appendChild(probe)
  containerEl.appendChild(probeBody)

  try {
    const children = Array.from(probe.children) as HTMLElement[]
    if (!children.length) return null
    const measured: MeasuredAcademicBlock[] = children.map((el) => {
      const style = window.getComputedStyle(el)
      const rect = el.getBoundingClientRect()
      return {
        html: el.outerHTML,
        height: rect.height,
        marginTop: Number.parseFloat(style.marginTop) || 0,
        marginBottom: Number.parseFloat(style.marginBottom) || 0,
        isHeading: HEADING_TAGS.has(el.tagName),
      }
    })
    if (measured.every((item) => item.height <= 0)) return null
    return paginateBlocksByHeight(measured, {
      firstPageColHeight,
      otherPageColHeight: baseColHeight,
      columnGap: colGap,
    })
  } finally {
    probeBody.remove()
  }
}
