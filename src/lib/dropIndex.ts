export interface RowBox { top: number; bottom: number }

/**
 * Where the row at `from` goes when the pointer is at `y` during a live-reordering drag.
 * It only moves past a row once it would still be under the pointer afterwards. Swapping as soon as the pointer entered
 * a taller row put that row back under the pointer, so the two kept trading places on every move.
 */
export function dropIndex(rows: readonly RowBox[], from: number, y: number): number {
  const over = rows.findIndex((r) => y >= r.top && y <= r.bottom)
  if (over === -1 || over === from || !rows[from]) return from
  const height = rows[from].bottom - rows[from].top
  if (over > from) return y >= rows[over].bottom - height ? over : over - 1
  return y <= rows[over].top + height ? over : over + 1
}
