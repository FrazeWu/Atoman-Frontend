// 段落编号规则必须与后端 internal/modules/feed/summary_text.go 一致：
// 在正文中按文档顺序，取最外层的块级元素（不再进入其内部），文本非空才计数，编号从 1 开始。
const BLOCK_SELECTOR = 'p, li, h1, h2, h3, h4, h5, h6, blockquote, pre, figcaption, td, th, dd, dt'

export function collectReaderParagraphs(root: HTMLElement): HTMLElement[] {
  const result: HTMLElement[] = []
  root.querySelectorAll<HTMLElement>(BLOCK_SELECTOR).forEach((element) => {
    const parent = element.parentElement
    if (parent && parent !== root && parent.closest(BLOCK_SELECTOR) && root.contains(parent.closest(BLOCK_SELECTOR))) return
    if (!(element.textContent || '').trim()) return
    result.push(element)
  })
  return result
}
