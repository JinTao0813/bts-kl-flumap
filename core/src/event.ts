import { eventFile, myTime, type EventFile } from '../../shared/contracts.ts'
import { drawings } from '../../src/lib/layout.ts'

export function validateEvent(input: unknown) {
  const e = eventFile.parse(input)
  const drawing = drawings[e.layout]
  if (!drawing?.byId) throw Error('Unknown layout')
  e.nights.sort((a, b) => a.date.localeCompare(b.date))
  for (const night of e.nights)
    for (const [id, tier] of Object.entries(night.sections)) {
      const b = drawing.byId.get(id)
      if (!b || tier !== (b.tier ? 'L' + b.tier : 'floor'))
        throw Error('Unmapped section or incorrect tier ' + id)
    }
  return e
}
export function describe(e: EventFile) {
  return [
    e.slug,
    e.name.en,
    e.venue,
    e.layout,
    e.source,
    e.verifiedOn ?? 'UNVERIFIED',
    ...e.nights.map((n) =>
      [
        n.date,
        n.start + ' to ' + n.end,
        ...['floor', 'L1', 'L2', 'L3'].map(
          (t) => t + ' ' + Object.values(n.sections).filter((x) => x === t).length,
        ),
      ].join(' | '),
    ),
    'Close ' + myTime(e.closesAt),
    'Purge ' + myTime(e.purgeAt),
  ].join('\n')
}
export async function seedEvent(db: D1Database, input: unknown) {
  const e = validateEvent(input),
    id = crypto.randomUUID()
  const q = (s: string, ...args: unknown[]) => db.prepare(s).bind(...args)
  // The CHECK aborts the entire transaction if a concurrent operator opened the event.
  const writes = [
    q(
      "INSERT INTO guards SELECT ?, NOT EXISTS (SELECT 1 FROM events WHERE slug=? AND state!='draft')",
      id,
      e.slug,
    ),
    q(
      `INSERT INTO events(slug,layout_version,state,closes_at,purge_at,display_en,display_ms,venue,verification_source,verified_on)
 VALUES(?,?,'draft',?,?,?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET
 layout_version=excluded.layout_version,closes_at=excluded.closes_at,purge_at=excluded.purge_at,
 display_en=excluded.display_en,display_ms=excluded.display_ms,venue=excluded.venue,
 verification_source=excluded.verification_source,verified_on=excluded.verified_on,revision=revision+1`,
      e.slug,
      e.layout,
      Math.floor(Date.parse(e.closesAt) / 1000),
      Math.floor(Date.parse(e.purgeAt) / 1000),
      e.name.en,
      e.name.ms,
      e.venue,
      e.source,
      e.verifiedOn,
    ),
    q('DELETE FROM sections WHERE event=?', e.slug),
    q('DELETE FROM event_nights WHERE event=?', e.slug),
  ]
  for (const n of e.nights) {
    writes.push(
      q(
        'INSERT INTO event_nights VALUES(?,?,?,?,?,?)',
        e.slug,
        n.date,
        n.start,
        n.end,
        n.label.en,
        n.label.ms,
      ),
    )
    // Pass a whole tier map as JSON to stay below D1's parameter cap.
    writes.push(
      q(
        'INSERT INTO sections SELECT ?,?,key,value FROM json_each(?)',
        e.slug,
        n.date,
        JSON.stringify(n.sections),
      ),
    )
  }
  writes.push(q('DELETE FROM guards WHERE id=?', id))
  await db.batch(writes)
  return describe(e)
}
export async function eventInfo(db: D1Database, slug: string): Promise<EventFile> {
  const [head, nights, sections] = await db.batch<Record<string, string>>(
    [
      'SELECT * FROM events WHERE slug=?',
      'SELECT * FROM event_nights WHERE event=? ORDER BY night',
      'SELECT * FROM sections WHERE event=?',
    ].map((q) => db.prepare(q).bind(slug)),
  )
  const e = head.results[0]
  if (!e) throw Error('Missing event')
  return eventFile.parse({
    slug,
    name: { en: e.display_en, ms: e.display_ms },
    venue: e.venue,
    layout: e.layout_version,
    source: e.verification_source,
    verifiedOn: e.verified_on,
    closesAt: new Date(+e.closes_at * 1000).toISOString(),
    purgeAt: new Date(+e.purge_at * 1000).toISOString(),
    nights: nights.results.map((n) => ({
      date: n.night,
      start: n.window_start,
      end: n.window_end,
      label: { en: n.label_en, ms: n.label_ms },
      sections: Object.fromEntries(
        sections.results.filter((s) => s.night === n.night).map((s) => [s.section, s.tier]),
      ),
    })),
  })
}
