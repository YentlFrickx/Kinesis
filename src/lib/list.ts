/** `list` with `v` removed if present, otherwise appended (for multi-select chips). */
export const toggleIn = <T>(list: readonly T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
