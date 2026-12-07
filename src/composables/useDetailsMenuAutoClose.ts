import { onBeforeUnmount, onMounted } from 'vue'

/**
 * Closes open native `<details>` dropdown menus when clicking outside them
 * or pressing Escape (including closing after clicking an internal action button).
 */
export function useDetailsMenuAutoClose(selector = 'details[open]') {
  const closeMenus = (exceptTarget?: EventTarget | null) => {
    if (typeof document === 'undefined') return
    document.querySelectorAll<HTMLDetailsElement>(selector).forEach((details) => {
      if (exceptTarget instanceof Node && details.contains(exceptTarget)) return
      details.open = false
    })
  }

  const handlePointerDown = (event: PointerEvent) => {
    closeMenus(event.target)
  }

  const handleKeydown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    const openMenus = typeof document !== 'undefined'
      ? Array.from(document.querySelectorAll<HTMLDetailsElement>(selector))
      : []
    if (!openMenus.length) return
    event.preventDefault()
    event.stopPropagation()
    openMenus.forEach((details) => {
      details.open = false
      details.querySelector<HTMLElement>('summary')?.focus()
    })
  }

  onMounted(() => {
    if (typeof document === 'undefined') return
    document.addEventListener('pointerdown', handlePointerDown, true)
    document.addEventListener('keydown', handleKeydown, true)
  })

  onBeforeUnmount(() => {
    if (typeof document === 'undefined') return
    document.removeEventListener('pointerdown', handlePointerDown, true)
    document.removeEventListener('keydown', handleKeydown, true)
  })
}
