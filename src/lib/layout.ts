import { layoutVersion } from '../../shared/policy.ts'
// Provisional concert layout. Coordinates are diagram units, not metres.
export type Block = { id: string; path: string; x: number; y: number; size: number; tier: number }
export const blocks: Block[] = []
const round = (x: number) => Math.round(x * 10) / 10
function block(id: string, points: number[][], x: number, y: number, size: number) {
  const path = 'M' + points.map((p) => p.map(round).join(' ')).join('L') + 'Z'
  blocks.push({ id, path, x: round(x), y: round(y), size, tier: Number(id[0]) || 0 })
}
// Each tier has a top and bottom straight joined by semicircular ends.
const splits = [201, 208, 212, 216, 223, 301, 310, 318, 327]
function range(start: number, end: number) {
  const ids = []
  for (let n = start; n <= end; n++) {
    if (splits.includes(n)) ids.push(n + 'A', n + 'B')
    else ids.push(String(n))
    if (n === 131) ids.push('131A')
  }
  return ids
}
function band(
  ids: string[],
  inner: number,
  outer: number,
  point: (t: number, r: number) => number[],
  size = 15,
) {
  ids.forEach((id, i) => {
    const t = i / ids.length,
      u = (i + 1) / ids.length
    const edge = (r: number) => Array.from({ length: 5 }, (_, j) => point(t + ((u - t) * j) / 4, r))
    const [x, y] = point((t + u) / 2, (inner + outer) / 2)
    block(id, [...edge(outer), ...edge(inner).reverse()], x, y, id.length === 4 ? 12 : size)
  })
}
const arc = (side: number) => (t: number, r: number) => [
  side * (150 + r * Math.sin(t * Math.PI)),
  -side * r * Math.cos(t * Math.PI),
]
const line = (side: number) => (t: number, r: number) => [side * (300 * t - 150), -side * r]
;[
  [110, 118, 128],
  [207, 216, 224],
  [309, 318, 326],
].forEach(([a, b, c], level) => {
  const radius = 175 + level * 43,
    first = 101 + level * 100
  ;[range(first, a), range(a + 1, b), range(b + 1, c), range(c + 1, first + 33)].forEach(
    (ids, i) => {
      band(
        ids,
        radius,
        radius + 40,
        [arc(-1), line(1), arc(1), line(-1)][i],
        ids.length > 9 ? 12 : 15,
      )
    },
  )
})
// Two rows of floor blocks on each side of the stage.
for (const [letter, side] of [
  ['C', 1],
  ['A', -1],
] as const) {
  for (const [start, n, y] of [
    [1, 7, 77],
    [8, 9, 122],
  ] as const) {
    band(
      range(start, start + n - 1).map((i) => letter + i),
      y - 20,
      y + 20,
      (t, r) => [(2 * t - 1) * side * (r - 18), -side * r],
      11,
    )
  }
}
for (const [letter, side] of [
  ['B', -1],
  ['D', 1],
] as const) {
  for (const [start, n, r1, r2] of [
    [1, 3, 0, 52],
    [4, 5, 56, 103],
    [9, 5, 107, 154],
  ] as const) {
    band(
      range(start, start + n - 1).map((i) => letter + i),
      r1,
      r2,
      (t, r) => {
        const f = 2 * t - 1
        return [side * (76 + r * 1.47 + (37 - r * 0.56) * f * f), side * (78 + r * 0.34) * f]
      },
      14,
    )
  }
}

// Do not silently coerce split sections such as 201A into a parent number.
export const byId = new Map(blocks.map((item) => [item.id, item]))
export function normalize(value: string) {
  return value
    .trim()
    .toUpperCase()
    .replace(/^(SECTION|SEKSYEN)\s*/, '')
    .replace(/\s/g, '')
}

// Never reuse a version for changed geometry. The registry is shared with the seeder.
export const drawings: Record<string, { blocks: Block[]; byId: Map<string, Block> }> = {
  [layoutVersion]: { blocks, byId },
}
