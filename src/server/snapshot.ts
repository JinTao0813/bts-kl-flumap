import { demo, fromRelease, demoEvent, type Snapshot } from '../lib/model.ts'
import { drawings } from '../lib/layout.ts'
import { timeout } from './guard.ts'
import type { EventFile, Release } from '../../shared/contracts.ts'
export type PublicMap =
  | { state: 'published' | 'simulated'; event: EventFile; counts: Snapshot; open: boolean }
  | { state: 'collecting' | 'expired' | 'retracted'; event: EventFile; open: boolean }
  | { state: 'unavailable'; open: false }
export type PageData = {
  map: PublicMap
  contact: string
  siteKey: string
  intake: boolean
  staging: boolean
}
export const simulated = () => ({
  state: 'simulated' as const,
  mode: 'simulated',
  open: false,
  event: demoEvent,
  layout: demoEvent.layout,
  counts: demo(),
})
export async function snapshot(
  mode: string,
  slug: string,
  reader: { getPublished: (slug: string) => Promise<Release> },
): Promise<PublicMap> {
  if (mode === 'simulation') return simulated()
  try {
    if (mode !== 'live' || !slug) throw Error()
    const r = await timeout(reader.getPublished(slug))
    const event = r.event
    if (event.slug !== slug || !event.nights.length || !drawings[event.layout]?.byId) throw Error()
    if (r.state === 'published')
      return { state: r.state, open: false, event, counts: fromRelease(r)! }
    if (!['expired', 'retracted', 'collecting'].includes(r.state)) throw Error()
    return { state: r.state, event, open: r.state === 'collecting' && r.open }
  } catch {
    return { state: 'unavailable', open: false }
  }
}
