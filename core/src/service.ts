import { minimum as threshold } from '../../shared/policy.ts'
import { z } from 'zod'
import { drizzle } from 'drizzle-orm/d1'
import { sql } from 'drizzle-orm'
import { releaseSQL } from './query.ts'

// These are narrow pilot inputs. A transport must verify Turnstile before calling.
// Unknown fields (including rows, seats and names) fail before any write.
const visit = z.strictObject({
  night: z.enum(['2026-12-12', '2026-12-13']),
  section: z.string().regex(/^(?:[123]\d\d[AB]?|[ABCD]\d{1,2})$/),
  positiveInWindow: z
    .array(z.enum(['influenza_a', 'covid_19']))
    .min(1)
    .max(2)
    .refine((a) => new Set(a).size === a.length),
})
export const report = z.strictObject({
  expectedVersion: z.number().int().nonnegative(),
  consentVersion: z.literal('pilot-v1'),
  consent: z.literal(true),
  adult: z.literal(true),
  selfReport: z.literal(true),
  visits: z
    .array(visit)
    .min(1)
    .max(2)
    .refine((a) => new Set(a.map((v) => v.night)).size === a.length),
})
export const slug = 'bts-kl-2026'
export { threshold }
const now = () => Math.floor(Date.now() / 1000)
async function digest(raw: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)))
  return Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join('')
}
export async function receiptId(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) throw Error('Invalid receipt')
  return digest(slug + '|' + token)
}
export function createReceipt() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('')
}
export type Cell = { night: string; section: string; test: string; report_count: number }

// The first guarded statement and its dependent writes execute as one batch.
// A concurrent change fails the CHECK and rolls back every statement.
async function guarded(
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
export async function replace(db: D1Database, token: string, input: unknown) {
  const body = report.parse(input)
  const hash = await receiptId(token)
  const visits = body.visits.sort((a, b) => a.night.localeCompare(b.night))
  for (const item of visits) item.positiveInWindow.sort()
  const fingerprint = await digest(hash + JSON.stringify(visits))
  const expected = body.expectedVersion
  const readCurrent = () =>
    db
      .prepare('SELECT version,content_hash FROM responses WHERE event=? AND receipt_hash=?')
      .bind(slug, hash)
      .first<{ version: number; content_hash: string }>()
  const current = await readCurrent()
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
    const latest = await readCurrent()
    if (latest?.version === expected + 1 && latest.content_hash === fingerprint)
      return latest.version
    throw err
  }
  return expected + 1
}
export async function withdraw(db: D1Database, token: string) {
  const hash = await receiptId(token)
  // No change to published state if the token is invalid or previously removed.
  await db.batch([
    db
      .prepare(
        `UPDATE events SET revision=revision+1,state=CASE WHEN state='published' THEN 'retracted' ELSE state END
 WHERE slug=? AND EXISTS(SELECT 1 FROM responses WHERE event=? AND receipt_hash=?)`,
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
export async function freeze(db: D1Database) {
  const r = await db
    .prepare("UPDATE events SET state='frozen', revision=revision+1 WHERE slug=? AND state='open'")
    .bind(slug)
    .run()
  if (!r.meta.changes) throw Error('Intake is not open')
}
export async function preview(db: D1Database) {
  const [events, rows] = await db.batch<{ revision: number; layout_version: string } | Cell>([
    db
      .prepare(
        "SELECT revision,layout_version FROM events WHERE slug=? AND state='frozen' AND purge_at>unixepoch()",
      )
      .bind(slug),
    db.prepare(releaseSQL).bind(slug, threshold),
  ])
  const e = events.results[0]
  if (!e || !('revision' in e)) throw Error('No frozen event')
  return {
    revision: e.revision,
    layout: e.layout_version,
    cells: rows.results.filter((r): r is Cell => 'report_count' in r),
  }
}
// Operator-only helper. Recompute the payload so a caller cannot inject counts.
export async function publish(db: D1Database, revision: number) {
  const p = await preview(db)
  if (!p.cells.length || p.revision !== revision) throw Error('Empty or stale release')
  await guarded(
    db,
    `EXISTS(SELECT 1 FROM events WHERE slug=? AND state='frozen' AND revision=? AND purge_at>unixepoch())`,
    [slug, revision],
    [
      db
        .prepare('INSERT INTO releases VALUES(?,?,?,?,?)')
        .bind(slug, revision, p.layout, now(), JSON.stringify(p.cells)),
      db.prepare("UPDATE events SET state='published' WHERE slug=?").bind(slug),
    ],
  )
}
export async function readPublished(db: D1Database) {
  const row = await drizzle(db).get<{ payload: string; layout_version: string }>(sql`
 SELECT r.payload,r.layout_version FROM releases r JOIN events e ON r.event=e.slug
 WHERE e.slug=${slug} AND e.state='published' AND e.revision=r.revision
 AND e.layout_version=r.layout_version AND e.purge_at>unixepoch()`)
  if (!row) return null
  // Reject malformed stored releases instead of leaking extra fields over RPC.
  const cells = z
    .array(
      z.strictObject({
        night: visit.shape.night,
        section: visit.shape.section,
        test: z.enum(['influenza_a', 'covid_19']),
        report_count: z.number().int().min(threshold),
      }),
    )
    .parse(JSON.parse(row.payload))
  return { layout: row.layout_version, cells }
}
export async function purge(db: D1Database) {
  const expired = 'SELECT slug FROM events WHERE purge_at<=unixepoch()'
  await db.batch([
    db.prepare(
      "DELETE FROM retired_receipts WHERE event IN (SELECT slug FROM events WHERE closes_at<=unixepoch() OR state!='open')",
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
