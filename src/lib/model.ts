import { minimum, layoutVersion } from '../../shared/policy.ts'
export { minimum }
import { blocks, byId } from './layout.ts'

export type Night = 12 | 13
export type Test = 'flu' | 'covid'
export type View = { night: Night; test: Test; section: string }
export type Snapshot = Record<`${Night}${Test}`, Record<string, number>>

export const fills = ['#e8e8f0', '#ded3ff', '#b09af8', '#815bd8', '#4f289f']
export function bandFor(n?: number) {
  return n && n >= minimum ? Math.min(4, Math.floor(n / minimum)) : 0
}
export const days = [12, 13] as const

// Deterministic synthetic inputs keep SSR, the interactive view and the offline copy identical.
export function demo(): Snapshot {
  const out = empty()
  for (const d of days)
    for (const k of ['flu', 'covid'] as const) {
      let seed = d * 103 + (k === 'flu' ? 251 : 888)
      for (const block of blocks) {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
        const n = Math.floor(
          (k === 'flu' ? 25 : 22) * Math.pow(seed / 4294967296, k === 'flu' ? 2.4 : 4),
        )
        if (n >= minimum) out[`${d}${k}`][block.id] = n
      }
    }
  out['12flu']['115'] = 16
  out['13flu']['115'] = 9
  return out
}

function empty(): Snapshot {
  return { '12flu': {}, '13flu': {}, '12covid': {}, '13covid': {} }
}

// Adapter from the private reader's approved cells to the same shape as demo().
// No release (including a retraction) is distinct from a slice with no visible cells.
export function fromRelease(
  release: {
    layout: string
    cells: { night: string; section: string; test: string; report_count: number }[]
  } | null,
): Snapshot | null {
  if (!release) return null
  if (release.layout !== layoutVersion) throw Error('Incompatible seating diagram')
  const out = empty()
  for (const cell of release.cells) {
    const day = days.find((d) => cell.night === '2026-12-' + d)
    const category = cell.test === 'influenza_a' ? 'flu' : cell.test === 'covid_19' ? 'covid' : null
    const n = cell.report_count
    if (!day || !category || !byId.has(cell.section) || !Number.isSafeInteger(n) || n < minimum) {
      throw Error('Invalid release cell')
    }
    const slice = out[`${day}${category}`]
    if (Object.hasOwn(slice, cell.section)) throw Error('Duplicate release cell')
    slice[cell.section] = n
  }
  return out
}

// Return only pairs with a count in both slices. Never fill gaps with zero.
export function paired(data: Snapshot, test: Test) {
  const a = data[`12${test}`],
    b = data[`13${test}`]
  return blocks.flatMap(({ id }) =>
    a[id] >= minimum && b[id] >= minimum ? [{ id, first: a[id], second: b[id] }] : [],
  )
}
