/** One box per distinct question in queue order; a repeated question keeps its box and shows its latest answer. */
export function toBoxes<R>(ids: string[], results: Record<number, R>): { id: string; r?: R }[] {
  const boxes = new Map<string, R | undefined>()
  ids.forEach((id, pos) => boxes.set(id, results[pos] ?? boxes.get(id)))
  return [...boxes].map(([id, r]) => ({ id, r }))
}
