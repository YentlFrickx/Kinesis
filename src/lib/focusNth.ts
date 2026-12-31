/**
 * Focuses the `index`-th match of `selector` inside `root` once the current change is on screen: the last one when there
 * are fewer, `fallback` when there are none. Removing a row takes its focused button along, and keyboard and
 * screen-reader users were then back at the top of the page.
 */
export function focusNth(root: ParentNode | null, selector: string, index: number, fallback?: HTMLElement | null) {
  requestAnimationFrame(() => {
    const found = root?.querySelectorAll<HTMLElement>(selector)
    const target = found?.length ? found[Math.min(index, found.length - 1)] : fallback
    target?.focus()
  })
}
