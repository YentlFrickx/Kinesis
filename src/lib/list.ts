/** `list` without `v` when it is in there, otherwise with `v` added (chip groups with several choices). */
export const toggleIn = <T,>(list: readonly T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
