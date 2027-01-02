/** How close to an edge (px) a drag starts to scroll the page, and how fast it scrolls at the edge itself (px/s). */
const ZONE = 70
const MAX_SPEED = 700

/**
 * Scroll speed in px/s (negative = up) for a drag with the pointer at `y`, where `top`..`bottom` is the part of the
 * window that rows are visible in. The closer to the edge the faster; 0 away from both.
 */
export function edgeScroll(y: number, top: number, bottom: number): number {
  const up = Math.min(1, (top + ZONE - y) / ZONE)
  const down = Math.min(1, (y - (bottom - ZONE)) / ZONE)
  if (up <= 0 && down <= 0) return 0
  return up > down ? -up * MAX_SPEED : down * MAX_SPEED
}
