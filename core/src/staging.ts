import { scheduledPurge } from './service.ts'
// Called only by the private staging operator, with a fixed fictional slug.
export async function drillControl(db: D1Database, s: string, action: string) {
  if (s !== 'fictional-drill') throw Error('Unknown drill')
  const q = (sql: string) => db.prepare(sql).bind(s)
  if (action === 'mismatch' || action === 'restore') {
    await q(
      action === 'mismatch'
        ? "UPDATE releases SET layout_version='invalid' WHERE event=?"
        : 'UPDATE releases SET layout_version=(SELECT layout_version FROM events WHERE slug=releases.event) WHERE event=?',
    ).run()
  } else if (action === 'expire')
    await q('UPDATE events SET closes_at=1,purge_at=2 WHERE slug=?').run()
  else if (action === 'purge') {
    if (!(await q('SELECT slug FROM events WHERE slug=? AND purge_at<=unixepoch()').first()))
      throw Error('Not expired')
    await scheduledPurge(db)
    const names = [
      'responses',
      'visits',
      'results',
      'releases',
      'holds',
      'audit',
      'retired_receipts',
    ]
    const rows = await db.batch<{ n: number }>(
      names.map((t) => q('SELECT count(*) n FROM ' + t + ' WHERE event=?')),
    )
    if (
      rows.some((r) => r.results[0].n !== 0) ||
      (await q('SELECT state FROM events WHERE slug=?').first('state')) !== 'archived'
    )
      throw Error('Incomplete purge')
  } else if (action === 'reset') {
    // Allow rerunning a drill only after verifying the old drill was archived.
    await db.batch(
      ['sections', 'event_nights']
        .map((t) =>
          q(
            'DELETE FROM ' +
              t +
              " WHERE event=? AND event IN (SELECT slug FROM events WHERE state='archived')",
          ),
        )
        .concat(q("DELETE FROM events WHERE slug=? AND state='archived'")),
    )
  } else throw Error('Unknown action')
  return true
}
