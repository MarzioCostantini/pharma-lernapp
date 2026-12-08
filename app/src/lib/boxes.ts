/** One box per distinct question in queue order; a repeated question keeps its box and shows its latest answer. */
export function toBoxes<R>(ids: string[], results: Record<number, R>): { id: string; r?: R }[] {
  const boxes = new Map<string, R | undefined>()
  ids.forEach((id, pos) => boxes.set(id, results[pos] ?? boxes.get(id)))
  return [...boxes].map(([id, r]) => ({ id, r }))
}

/** Queue without further copies of the question at `i`; the position itself stays if it was already answered. */
export function dropFromQueue(ids: string[], i: number, answered: boolean): string[] {
  const keep = answered ? i + 1 : i
  return [...ids.slice(0, keep), ...ids.slice(keep).filter((id) => id !== ids[i])]
}
