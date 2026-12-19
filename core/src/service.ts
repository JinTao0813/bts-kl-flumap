import { minimum as threshold } from '../../shared/policy.ts'
import {
  cells,
  receipt,
  report,
  PilotError,
  result,
  type Release,
  type Report,
} from '../../shared/contracts.ts'
import { eventInfo } from './event.ts'
import { drizzle } from 'drizzle-orm/d1'
import { sql } from 'drizzle-orm'

const now = () => Math.floor(Date.now() / 1000)
async function digest(raw: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)))
  return Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join('')
}
export async function receiptId(slug: string, token: string) {
  if (!receipt.safeParse(token).success) throw new PilotError('invalid_input')
  return digest(slug + '|' + token)
}
export function createReceipt() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('')
}

// The first guarded statement and its dependent writes execute as one batch.
// A concurrent change fails the CHECK and rolls back every statement.
export async function guarded(
  db: D1Database,
  condition: string,
  args: (string | number)[],
  writes: D1PreparedStatement[],
) {
  const id = crypto.randomUUID()
  await db.batch([
    db
      .prepare(
        'INSERT INTO guards(id,ok) SELECT ?, CASE WHEN (' + condition + ') THEN 1 ELSE 0 END',
      )
      .bind(id, ...args),
    ...writes,
    db.prepare('DELETE FROM guards WHERE id=?').bind(id),
  ])
}
export async function replace(db: D1Database, slug: string, token: string, input: unknown) {
  const parsed = report.safeParse(input)
  if (!parsed.success) throw new PilotError('invalid_input')
  const body = parsed.data
  const hash = await receiptId(slug, token)
  const visits = body.visits.sort((a, b) => a.night.localeCompare(b.night))
  for (const item of visits) item.positiveInWindow.sort()
  const fingerprint = await digest(hash + JSON.stringify(visits))
  const expected = body.expectedVersion
  const readCurrent = () =>
    db
      .prepare('SELECT version,content_hash FROM responses WHERE event=? AND receipt_hash=?')
      .bind(slug, hash)
      .first<{ version: number; content_hash: string }>()
  async function check() {
    const row = await db
      .prepare(
        `SELECT state='open' AND closes_at>unixepoch() AS active,
    EXISTS(SELECT 1 FROM retired_receipts WHERE event=? AND receipt_hash=?) AS retired FROM events WHERE slug=?`,
      )
      .bind(slug, hash, slug)
      .first()
    if (!row?.active) throw new PilotError('closed')
    if (row.retired) throw new PilotError('retired_receipt')
    const current = await readCurrent()
    if (
      (current?.version ?? 0) !== expected &&
      !(current?.version === expected + 1 && current.content_hash === fingerprint)
    )
      throw new PilotError('stale_version')
    return current
  }
  const current = await check()
  const info = await eventInfo(db, slug)
  for (const v of visits)
    if (!info.nights.find((n) => n.date === v.night)?.sections[v.section])
      throw new PilotError('unknown_section')
  if (current?.version === expected + 1 && current.content_hash === fingerprint)
    return current.version
  const stamp = now()
  const writes = [
    db
      .prepare(
        `INSERT INTO responses(event,receipt_hash,consent_version,consent_at,version,status,content_hash)
 VALUES(?,?,?,?,?,'eligible',?) ON CONFLICT(event,receipt_hash) DO UPDATE SET
 consent_version=excluded.consent_version,consent_at=excluded.consent_at,
 version=excluded.version,content_hash=excluded.content_hash`,
      )
      .bind(slug, hash, body.consentVersion, stamp, expected + 1, fingerprint),
    db.prepare('DELETE FROM visits WHERE event=? AND receipt_hash=?').bind(slug, hash),
  ]
  for (const v of visits) {
    writes.push(
      db.prepare('INSERT INTO visits VALUES(?,?,?,?)').bind(slug, hash, v.night, v.section),
    )
    for (const test of v.positiveInWindow)
      writes.push(db.prepare('INSERT INTO results VALUES(?,?,?,?)').bind(slug, hash, v.night, test))
  }
  writes.push(db.prepare('UPDATE events SET revision=revision+1 WHERE slug=?').bind(slug))
  try {
    await guarded(
      db,
      `EXISTS(SELECT 1 FROM events WHERE slug=? AND state='open' AND closes_at>unixepoch())
 AND NOT EXISTS(SELECT 1 FROM retired_receipts WHERE event=? AND receipt_hash=?)
 AND COALESCE((SELECT version FROM responses WHERE event=? AND receipt_hash=?),0)=?`,
      [slug, slug, hash, slug, hash, expected],
      writes,
    )
  } catch (err) {
    // A second identical request may have committed during our read.
    const latest = await check()
    if (latest?.version === expected + 1 && latest.content_hash === fingerprint)
      return latest.version
    throw err
  }
  return expected + 1
}
export async function withdraw(db: D1Database, slug: string, token: string) {
  const hash = await receiptId(slug, token)
  // No change to published state if the token is invalid or previously removed.
  await db.batch([
    db
      .prepare(
        `UPDATE events SET revision=revision+1,state=CASE WHEN state='published' THEN 'retracted' ELSE state END
 WHERE slug=? AND purge_at>unixepoch() AND EXISTS(SELECT 1 FROM responses WHERE event=? AND receipt_hash=?)`,
      )
      .bind(slug, slug, hash),
    db
      .prepare(
        'DELETE FROM releases WHERE event=? AND EXISTS(SELECT 1 FROM responses WHERE event=? AND receipt_hash=?)',
      )
      .bind(slug, slug, hash),
    db
      .prepare(
        `INSERT OR IGNORE INTO retired_receipts(event,receipt_hash)
 SELECT r.event,r.receipt_hash FROM responses r JOIN events e ON r.event=e.slug
 WHERE r.event=? AND r.receipt_hash=? AND e.state='open' AND e.closes_at>unixepoch()`,
      )
      .bind(slug, hash),
    db.prepare('DELETE FROM responses WHERE event=? AND receipt_hash=?').bind(slug, hash),
  ])
}
export async function read(db: D1Database, slug: string, token: string) {
  const hash = await receiptId(slug, token)
  const { results } = await db
    .prepare(
      `SELECT r.version,v.night,v.section,t.test FROM responses r
 JOIN visits v USING(event,receipt_hash) JOIN results t USING(event,receipt_hash,night)
 JOIN events e ON e.slug=r.event WHERE r.event=? AND r.receipt_hash=? AND e.purge_at>unixepoch()
 ORDER BY v.night,t.test`,
    )
    .bind(slug, hash)
    .all<{ version: number; night: string; section: string; test: 'influenza_a' | 'covid_19' }>()
  if (!results.length) return null
  const visits: Report['visits'] = []
  for (const r of results) {
    let v = visits.find((x) => x.night === r.night)
    if (!v) {
      v = { night: r.night, section: r.section, inWindow: true, positiveInWindow: [] }
      visits.push(v)
    }
    v.positiveInWindow.push(r.test)
  }
  return { version: results[0].version, visits }
}
// The only externally reachable creation path mints its secret inside the core.
export function intake(db: D1Database) {
  return {
    submit: (slug: string, body: Report) =>
      result(async () => {
        if (body?.expectedVersion !== 0) throw new PilotError('invalid_input')
        const receipt = createReceipt()
        return { receipt, version: await replace(db, slug, receipt, body) }
      }),
    read: (slug: string, token: string) => result(() => read(db, slug, token)),
    replace: (slug: string, token: string, body: Report) =>
      result(async () => {
        if (!body?.expectedVersion) throw new PilotError('invalid_input')
        return { version: await replace(db, slug, token, body) }
      }),
    withdraw: (slug: string, token: string) =>
      result(async () => {
        await withdraw(db, slug, token)
        return true
      }),
  }
}
export async function readPublished(db: D1Database, slug: string): Promise<Release> {
  const event = await eventInfo(db, slug)
  // One state/payload read prevents a withdrawal racing a separate release read.
  const row = await drizzle(db).get<{
    state: string
    active: number
    expired: number
    payload: string
    layout_version: string
  }>(sql`
 SELECT e.state,e.closes_at>unixepoch() active,e.purge_at<=unixepoch() expired,r.payload,r.layout_version
 FROM events e LEFT JOIN releases r ON r.event=e.slug AND e.revision=r.revision AND r.layout_version=e.layout_version
 WHERE e.slug=${slug}`)
  if (!row) throw new PilotError('unavailable')
  if (row.expired || row.state === 'archived') return { state: 'expired', open: false, event }
  if (row.state === 'retracted') return { state: 'retracted', open: false, event }
  if (row.state !== 'published')
    return { state: 'collecting', open: row.state === 'open' && !!row.active, event }
  if (!row.payload || row.layout_version !== event.layout) throw new PilotError('unavailable')
  return {
    state: 'published',
    open: false,
    event,
    layout: row.layout_version,
    cells: cells.min(1).parse(JSON.parse(row.payload)),
  }
}
async function sweep(db: D1Database) {
  const expired = 'SELECT slug FROM events WHERE purge_at<=unixepoch()'
  await db.batch([
    db.prepare(
      "DELETE FROM retired_receipts WHERE event IN (SELECT slug FROM events WHERE closes_at<=unixepoch() OR state!='open')",
    ),
    ...['audit', 'holds'].map((table) =>
      db.prepare('DELETE FROM ' + table + ' WHERE event IN (' + expired + ')'),
    ),
    db.prepare('DELETE FROM releases WHERE event IN (' + expired + ')'),
    db.prepare(
      "UPDATE events SET state='archived' WHERE slug IN (" + expired + ") AND state!='archived'",
    ),
  ])
  // Bound each cascade but drain all expired batches within the scheduled job.
  const remove = db.prepare(
    'DELETE FROM responses WHERE rowid IN (SELECT rowid FROM responses WHERE event IN (' +
      expired +
      ') LIMIT 100)',
  )
  for (let batch = 0; batch < 200; batch++) {
    if (!(await remove.run()).meta.changes) return
  }
  throw Error('Retention sweep exceeded batch budget')
}

export async function purge(db: D1Database) {
  const status = (outcome: string) =>
    db.prepare('INSERT OR REPLACE INTO sweep VALUES(1,unixepoch(),?)').bind(outcome).run()
  try {
    await sweep(db)
    await status('ok')
  } catch {
    await status('failed')
    throw Error('Retention sweep failed')
  }
}

// The staging drill runs the same job as the daily trigger, including failure reporting.
export async function scheduledPurge(db: D1Database) {
  try {
    await purge(db)
  } catch {
    console.error('Retention sweep failed')
    throw Error('Retention sweep failed')
  }
}
