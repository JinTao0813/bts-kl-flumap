import { minimum } from '../../shared/policy.ts'
import { PilotError, result, type Cell } from '../../shared/contracts.ts'
import { guarded } from './service.ts'
import { releaseSQL } from './query.ts'
import { eventInfo } from './event.ts'

export function operator(db: D1Database, slug: string, subject: string) {
  if (!subject) throw new PilotError('invalid_input')
  const q = (statement: string, ...args: (number | string)[]) => db.prepare(statement).bind(...args)
  const record = (action: string) =>
    q(
      `INSERT INTO audit(event,action,revision,subject) SELECT slug,?,revision,? FROM events WHERE slug=? AND purge_at>unixepoch() AND state!='archived'`,
      action,
      subject,
      slug,
    )
  const change = async (
    action: string,
    condition: string,
    args: (string | number)[],
    writes: D1PreparedStatement[],
  ) => {
    try {
      await guarded(
        db,
        'EXISTS(SELECT 1 FROM events WHERE slug=? AND purge_at>unixepoch() AND ' + condition + ')',
        [slug, ...args],
        [...writes, record(action)],
      )
    } catch (e) {
      if (String(e).includes('constraint'))
        throw new PilotError(action === 'publish' ? 'stale_version' : 'invalid_state')
      throw e
    }
    return true
  }
  const transition = (action: string, from: string, to: string) =>
    change(
      action,
      from,
      [],
      [
        q('UPDATE events SET state=?,revision=revision+1 WHERE slug=?', to, slug),
        ...(to === 'retracted' ? [q('DELETE FROM releases WHERE event=?', slug)] : []),
      ],
    )
  const pair = (remove: boolean, night: string, section: string) =>
    change(
      remove ? 'releaseHold' : 'hold',
      "state='frozen' AND " +
        (remove ? '' : 'NOT ') +
        'EXISTS(SELECT 1 FROM holds WHERE event=? AND night=? AND section=?)',
      [slug, night, section],
      [
        q(
          remove
            ? 'DELETE FROM holds WHERE event=? AND night=? AND section=?'
            : 'INSERT INTO holds VALUES(?,?,?)',
          slug,
          night,
          section,
        ),
        q('UPDATE events SET revision=revision+1 WHERE slug=?', slug),
      ],
    )
  async function draft(log: boolean) {
    const [header, rows] = await db.batch<Record<string, string | number>>([
      q(
        "SELECT layout_version,revision FROM events WHERE slug=? AND state='frozen' AND purge_at>unixepoch()",
        slug,
      ),
      q(releaseSQL, slug, minimum),
      ...(log ? [record('preview')] : []),
    ])
    const e = header.results[0]
    if (!e) throw new PilotError('invalid_state')
    return {
      layout: String(e.layout_version),
      revision: Number(e.revision),
      cells: rows.results as Cell[],
    }
  }
  return {
    open: () =>
      result(() =>
        transition(
          'open',
          "state='draft' AND closes_at>unixepoch() AND EXISTS(SELECT 1 FROM event_nights WHERE event=events.slug)",
          'open',
        ),
      ),
    freeze: () => result(() => transition('freeze', "state IN ('open','retracted')", 'frozen')),
    hold: (n: string, s: string) => result(() => pair(false, n, s)),
    releaseHold: (n: string, s: string) => result(() => pair(true, n, s)),
    preview: () => result(() => draft(true)),
    publish: (revision: number, confirmation: string) =>
      result(async () => {
        if (confirmation !== slug) throw new PilotError('invalid_input')
        const d = await draft(false)
        if (d.revision !== revision) throw new PilotError('stale_version')
        if (!d.cells.length) throw new PilotError('empty_release')
        return change(
          'publish',
          "state='frozen' AND revision=?",
          [revision],
          [
            q(
              'INSERT INTO releases VALUES(?,?,?,unixepoch(),?)',
              slug,
              revision,
              d.layout,
              JSON.stringify(d.cells),
            ),
            q("UPDATE events SET state='published' WHERE slug=?", slug),
          ],
        )
      }),
    retract: () => result(() => transition('retract', "state='published'", 'retracted')),
    audit: () =>
      result(async () => {
        const [_, rows] = await db.batch<Record<string, string | number>>([
          record('audit'),
          q(
            'SELECT at,action,revision,subject FROM audit WHERE event=? AND EXISTS(SELECT 1 FROM events WHERE slug=? AND purge_at>unixepoch()) ORDER BY rowid DESC LIMIT 100',
            slug,
            slug,
          ),
        ])
        return rows.results as { at: number; action: string; revision: number; subject: string }[]
      }),
    summary: () =>
      result(async () => {
        const event = await eventInfo(db, slug)
        const [state, totals, visible, holds, sweep] = await db.batch<
          Record<string, string | number>
        >([
          q(
            'SELECT state,revision,purge_at<=unixepoch() expired,(SELECT COUNT(*) FROM responses WHERE event=?) total FROM events WHERE slug=?',
            slug,
            slug,
          ),
          q(
            'SELECT night,COUNT(*) n FROM visits WHERE event=? GROUP BY night HAVING COUNT(*)>=?',
            slug,
            minimum,
          ),
          q(releaseSQL, slug, minimum),
          q('SELECT night,section FROM holds WHERE event=?', slug),
          db.prepare('SELECT at,outcome FROM sweep WHERE id=1'),
          record('summary'),
        ])
        const e = state.results[0],
          expired = !!e.expired
        return {
          event,
          state: String(e.state),
          revision: Number(e.revision),
          total: expired ? 0 : Number(e.total),
          lastPurge: sweep.results[0] ?? null,
          holds: expired ? [] : (holds.results as { night: string; section: string }[]),
          nights: event.nights.map((n) => ({
            night: n.date,
            total: expired ? null : (totals.results.find((t) => t.night === n.date)?.n ?? null),
            withheld:
              Object.keys(n.sections).length * 2 -
              (expired ? 0 : visible.results.filter((r) => r.night === n.date).length),
          })),
        }
      }),
  }
}
