import { minimum } from '../../shared/policy.ts'
import type { EventFile, Release } from '../../shared/contracts.ts'
import fixture from '../../events/demo.json' with { type: 'json' }
import { drawings } from './layout.ts'
export const demoEvent = fixture as EventFile
export type Night = string
export type Test = 'flu' | 'covid'
export type Snapshot = Record<string, Record<string, number>>
export const fills = ['#e8e8f0', '#ded3ff', '#b09af8', '#815bd8', '#4f289f']
export function bandFor(n?: number) {
  return n && n >= minimum ? Math.min(4, Math.floor(n / minimum)) : 0
}
export function nightFor(event: EventFile, query: unknown) {
  // Old demo links used the day of month. Only match that shorthand if unambiguous.
  const matches = event.nights.filter(
    (n) => n.date === query || String(Number(n.date.slice(-2))) === String(query),
  )
  return (matches.length === 1 ? matches[0] : event.nights[0]).date
}
function empty(e: EventFile): Snapshot {
  return Object.fromEntries(e.nights.flatMap((n) => ['flu', 'covid'].map((t) => [n.date + t, {}])))
}
export function demo(): Snapshot {
  const out = empty(demoEvent)
  for (const n of demoEvent.nights)
    for (const k of ['flu', 'covid']) {
      let seed = Number(n.date.slice(-2)) * 103 + (k === 'flu' ? 251 : 888)
      for (const b of drawings[demoEvent.layout].blocks) {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
        const amount = Math.floor(
          (k === 'flu' ? 25 : 22) * Math.pow(seed / 4294967296, k === 'flu' ? 2.4 : 4),
        )
        if (amount >= minimum && n.sections[b.id]) out[n.date + k][b.id] = amount
      }
    }
  demoEvent.nights.forEach((n, i) => (out[n.date + 'flu']['115'] = i ? 9 : 16))
  return out
}
export function fromRelease(r: Release | null): Snapshot | null {
  if (!r || r.state !== 'published') return null
  const e = r.event
  if (!drawings[e.layout]?.byId || e.layout !== r.layout || !r.cells.length)
    throw Error('Incompatible release')
  const out = empty(e)
  for (const c of r.cells) {
    const n = e.nights.find((n) => n.date === c.night)
    const category = c.test === 'influenza_a' ? 'flu' : c.test === 'covid_19' ? 'covid' : null
    if (
      !category ||
      !n?.sections[c.section] ||
      !drawings[e.layout].byId.has(c.section) ||
      !Number.isSafeInteger(c.report_count) ||
      c.report_count < minimum
    )
      throw Error('Invalid cell')
    const slice = out[c.night + category]
    if (Object.hasOwn(slice, c.section)) throw Error('Duplicate cell')
    slice[c.section] = c.report_count
  }
  return out
}
export function paired(data: Snapshot, test: Test, event = demoEvent) {
  if (event.nights.length !== 2) return []
  const [a, b] = event.nights.map((n) => data[n.date + test])
  return drawings[event.layout].blocks.flatMap(({ id }) =>
    event.nights.every((n) => n.sections[id]) && a[id] >= minimum && b[id] >= minimum
      ? [{ id, first: a[id], second: b[id] }]
      : [],
  )
}
