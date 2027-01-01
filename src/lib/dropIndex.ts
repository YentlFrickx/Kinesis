interface RowBox { top: number; bottom: number }

/**
 * Where the row at `from` goes when the pointer is at `y` during a live-reordering drag.
 * It only moves past a row once it would still be under the pointer afterwards. Swapping as soon as the pointer entered
 * a taller row put that row back under the pointer, so the two kept trading places on every move.
 * Above the first or below the last row means that end: a quick drag past it used to leave the row where it last was.
 */
export function dropIndex(rows: readonly RowBox[], from: number, y: number): number {
  if (!rows[from]) return from
  if (y < rows[0].top) return 0
  if (y > rows[rows.length - 1].bottom) return rows.length - 1
  const over = rows.findIndex((r) => y >= r.top && y <= r.bottom)
  if (over === -1 || over === from) return from
  const height = rows[from].bottom - rows[from].top
  if (over > from) return y >= rows[over].bottom - height ? over : over - 1
  return y <= rows[over].top + height ? over : over + 1
}
