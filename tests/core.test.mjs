import test from 'node:test'
import assert from 'node:assert/strict'
import { database as openDatabase, form, seed, slug, ops, unwrap } from '../scripts/local-db.mjs'
const database = (t) => openDatabase((cleanup) => t.after(cleanup))
import { replace, withdraw, readPublished, createReceipt, purge } from '../core/src/service.ts'

const freeze = async (db) => unwrap(await ops(db).freeze())
const preview = async (db) => unwrap(await ops(db).preview())
const publish = async (db, rev) => unwrap(await ops(db).publish(rev, slug))
test('duplicate and invalid attempts do not lift four reports above the minimum', async (t) => {
  const db = await database(t)
  const [first] = await seed(db, 4)
  assert.equal(await replace(db, slug, first, form), 1)
  for (const extra of [
    { consent: false },
    { adult: false },
    { selfReport: false },
    { seat: '3' },
    { visits: [form.visits[0], form.visits[0]] },
  ]) {
    await assert.rejects(replace(db, slug, createReceipt(), { ...form, ...extra }))
  }
  await freeze(db)
  assert.deepEqual((await preview(db)).cells, [])
  await assert.rejects(publish(db, (await preview(db)).revision))
})
test('five reports are visible only after approval and withdrawal retracts both nights', async (t) => {
  const db = await database(t)
  const [first] = await seed(db, 5)
  await freeze(db)
  const draft = await preview(db)
  assert.deepEqual(
    draft.cells.map((c) => c.report_count),
    [5, 5, 5],
  )
  assert.equal((await readPublished(db, slug)).state, 'collecting')
  await assert.rejects(replace(db, slug, createReceipt(), form))
  await publish(db, draft.revision)
  const view = await readPublished(db, slug)
  assert.deepEqual(view.cells, draft.cells)
  assert.ok(!JSON.stringify(view).includes(first))
  await withdraw(db, slug, createReceipt())
  assert.equal((await readPublished(db, slug)).state, 'published')
  await withdraw(db, slug, first)
  await withdraw(db, slug, first)
  assert.equal((await readPublished(db, slug)).state, 'retracted')
  assert.equal(await db.prepare('SELECT count(*) FROM results').first('count(*)'), 12)
})
test('withdrawal invalidates the reviewed version even when counts remain releasable', async (t) => {
  const db = await database(t)
  const [first] = await seed(db, 6)
  await freeze(db)
  const draft = await preview(db)
  await withdraw(db, slug, first)
  await assert.rejects(publish(db, draft.revision))
  assert.equal((await preview(db)).cells[0].report_count, 5)
})
test('stale or invalid edits roll back, a replacement can remove a night', async (t) => {
  const db = await database(t)
  const [first] = await seed(db, 5)
  const invalid = { ...form, expectedVersion: 1, visits: [{ ...form.visits[0], section: '334' }] }
  await assert.rejects(replace(db, slug, first, invalid))
  const edit = { ...form, expectedVersion: 1, visits: [form.visits[0]] }
  assert.equal(await replace(db, slug, first, edit), 2)
  await assert.rejects(replace(db, slug, first, { ...form, expectedVersion: 1 }))
  await freeze(db)
  const draft = await preview(db)
  assert.deepEqual(
    draft.cells.map((c) => c.night),
    [form.visits[0].night, form.visits[0].night],
  )
})
test('concurrent conflicting writes have one winner and expiry is idempotent', async (t) => {
  const db = await database(t)
  const token = createReceipt()
  const outcomes = await Promise.allSettled([
    replace(db, slug, token, form),
    replace(db, slug, token, { ...form, visits: [form.visits[1]] }),
  ])
  assert.equal(outcomes.filter((x) => x.status === 'fulfilled').length, 1)
  await db.prepare('UPDATE events SET closes_at=1,purge_at=2').run()
  await purge(db)
  await purge(db)
  assert.equal(await db.prepare('SELECT count(*) AS n FROM responses').first('n'), 0)
  assert.equal(await db.prepare('SELECT state FROM events').first('state'), 'archived')
})

test('a delayed retry after withdrawal cannot recreate an erased response', async (t) => {
  const db = await database(t)
  const [first] = await seed(db, 1)
  await withdraw(db, slug, first)
  await assert.rejects(replace(db, slug, first, form))
  for (const table of ['responses', 'visits', 'results']) {
    assert.equal(await db.prepare('SELECT count(*) AS n FROM ' + table).first('n'), 0)
  }
  await freeze(db)
  await purge(db)
  assert.equal(await db.prepare('SELECT count(*) AS n FROM retired_receipts').first('n'), 0)
})
import fixture from '../events/drill.json' with { type: 'json' }
import { seedEvent, eventInfo } from '../core/src/event.ts'
import { intake, receiptId } from '../core/src/service.ts'
import { notice } from '../shared/notice.ts'
test('draft seed validates geometry, timing, source, and preserves running events', async (t) => {
  const db = await openDatabase((fn) => t.after(fn), false)
  const description = await seedEvent(db, fixture)
  assert.match(description, /MYT/)
  const x = structuredClone(fixture)
  x.nights[1].sections['201'] = 'L2'
  for (const bad of [
    x,
    { ...fixture, layout: 'missing' },
    { ...fixture, source: '' },
    { ...fixture, purgeAt: fixture.closesAt },
    { ...fixture, closesAt: '2099-12-20T12:00:00' },
  ])
    await assert.rejects(seedEvent(db, bad))
  unwrap(await ops(db).open())
  await assert.rejects(seedEvent(db, { ...fixture, venue: 'New venue' }))
  const e = await eventInfo(db, slug)
  assert.equal(e.venue, fixture.venue)
  const text = notice(e, 'test@example.invalid')
  assert.equal(text.version, form.consentVersion)
  for (const lang of ['en', 'ms']) {
    assert.match(text[lang].join(' '), /test@example.invalid/)
    assert.match(text[lang].join(' '), /20 Feb 2100/)
    const later = notice({ ...e, purgeAt: '2100-01-21T03:01:00+08:00' }, 'test@example.invalid')
    assert.match(later[lang].join(' '), /21 Feb 2100/)
  }
})
test('receipt lookup, correction, invalid nights, closed sections, isolation and withdrawal', async (t) => {
  const db = await database(t),
    client = intake(db)
  const second = 'second-show'
  await seedEvent(db, { ...fixture, slug: second, nights: fixture.nights.slice(0, 1) })
  unwrap(await ops(db, second).open())
  const { receipt, version } = unwrap(await client.submit(slug, form))
  assert.equal(version, 1)
  assert.notEqual(await receiptId(slug, receipt), await receiptId(second, receipt))
  assert.equal(unwrap(await client.read(second, receipt)), null)
  assert.equal(
    (await client.replace(second, receipt, { ...form, expectedVersion: 1 })).code,
    'stale_version',
  )
  assert.equal((await client.submit(second, form)).code, 'unknown_section')
  for (const visit of [{ night: '2100-01-01' }, { section: 'B7' }])
    assert.equal(
      (await client.submit(slug, { ...form, visits: [{ ...form.visits[0], ...visit }] })).code,
      'unknown_section',
    )
  for (const patch of [
    { consentVersion: 'past' },
    { expectedVersion: 1 },
    { visits: [{ ...form.visits[0], inWindow: false }] },
  ])
    assert.equal((await client.submit(slug, { ...form, ...patch })).code, 'invalid_input')
  const edit = { ...form, visits: form.visits.slice(1), expectedVersion: 1 }
  unwrap(await client.replace(slug, receipt, edit))
  assert.deepEqual(unwrap(await client.read(slug, receipt)), { version: 2, visits: edit.visits })
  assert.equal(
    (await client.replace(slug, receipt, { ...form, expectedVersion: 1 })).code,
    'stale_version',
  )
  unwrap(await client.withdraw(slug, receipt))
  assert.equal((await client.replace(slug, receipt, edit)).code, 'retired_receipt')
  assert.equal(unwrap(await client.read(slug, receipt)), null)
  const next = unwrap(await client.submit(slug, form))
  await freeze(db)
  assert.equal((await client.submit(slug, form)).code, 'closed')
  unwrap(await client.withdraw(slug, next.receipt))
  assert.equal(unwrap(await client.read(slug, next.receipt)), null)
})
test('staff action transitions, held cells, revision checks, audit, expiry and purge', async (t) => {
  const db = await openDatabase((fn) => t.after(fn), false)
  const op = ops(db),
    n = form.visits[0].night
  for (const action of ['freeze', 'preview', 'retract'])
    assert.equal((await op[action]()).code, 'invalid_state')
  unwrap(await op.open())
  assert.equal((await op.open()).code, 'invalid_state')
  await seed(db, 4)
  assert.equal(unwrap(await op.summary()).nights[0].total, null)
  await seed(db, 1)
  unwrap(await op.freeze())
  assert.equal((await op.freeze()).code, 'invalid_state')
  const a = unwrap(await op.preview())
  unwrap(await op.hold(n, '115'))
  assert.equal((await op.publish(a.revision, slug)).code, 'stale_version')
  const held = unwrap(await op.preview())
  assert.equal(held.cells.length, 1)
  assert.equal(unwrap(await op.summary()).nights[0].withheld, 4)
  unwrap(await op.releaseHold(n, '115'))
  assert.equal((await op.publish(held.revision, slug)).code, 'stale_version')
  const b = unwrap(await op.preview())
  assert.equal((await op.publish(b.revision, 'wrong')).code, 'invalid_input')
  unwrap(await op.publish(b.revision, slug))
  assert.equal((await op.publish(b.revision, slug)).code, 'invalid_state')
  assert.equal((await op.hold(n, '115')).code, 'invalid_state')
  assert.equal((await op.freeze()).code, 'invalid_state')
  unwrap(await op.retract())
  assert.equal((await readPublished(db, slug)).state, 'retracted')
  unwrap(await op.freeze())
  unwrap(await op.publish(unwrap(await op.preview()).revision, slug))
  const log = unwrap(await op.audit())
  for (const action of [
    'summary',
    'open',
    'freeze',
    'preview',
    'hold',
    'releaseHold',
    'publish',
    'retract',
    'audit',
  ])
    assert.ok(log.some((r) => r.action === action && r.subject === 'fictional-owner'))
  assert.equal(log.filter((r) => r.action === 'publish').length, 2)
  await db.prepare('UPDATE events SET closes_at=1,purge_at=2').run()
  assert.equal((await readPublished(db, slug)).state, 'expired')
  await purge(db)
  assert.deepEqual(unwrap(await op.audit()), [])
  assert.equal(unwrap(await op.summary()).lastPurge.outcome, 'ok')
})

test('a publish racing two withdrawals never leaves old counts online', async (t) => {
  const db = await database(t)
  const [a, b] = await seed(db, 7)
  const op = ops(db),
    client = intake(db)
  unwrap(await op.freeze())
  const reviewed = unwrap(await op.preview())
  const [publication, first, second] = await Promise.all([
    op.publish(reviewed.revision, slug),
    client.withdraw(slug, a),
    client.withdraw(slug, b),
  ])
  unwrap(first)
  unwrap(second)
  if (!publication.ok) assert.equal(publication.code, 'stale_version')
  const release = await readPublished(db, slug)
  assert.ok(['collecting', 'retracted'].includes(release.state))
  assert.equal('cells' in release, false)
  if (release.state === 'retracted') unwrap(await op.freeze())
  const fresh = unwrap(await op.preview())
  assert.ok(fresh.revision > reviewed.revision)
  assert.deepEqual(
    fresh.cells.map((c) => c.report_count),
    [5, 5, 5],
  )
})
