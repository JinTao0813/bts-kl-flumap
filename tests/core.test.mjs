import test from 'node:test'
import assert from 'node:assert/strict'
import { database as openDatabase, form, seed } from '../scripts/local-db.mjs'
const database = (t) => openDatabase((cleanup) => t.after(cleanup))
import {
  replace,
  withdraw,
  preview,
  publish,
  readPublished,
  freeze,
  createReceipt,
  purge,
} from '../core/src/service.ts'

test('duplicate and invalid attempts do not lift four reports above the minimum', async (t) => {
  const db = await database(t)
  const [first] = await seed(db, 4)
  assert.equal(await replace(db, first, form), 1)
  for (const extra of [
    { consent: false },
    { adult: false },
    { selfReport: false },
    { seat: '3' },
    { visits: [form.visits[0], form.visits[0]] },
  ]) {
    await assert.rejects(replace(db, createReceipt(), { ...form, ...extra }))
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
  assert.equal(await readPublished(db), null)
  await assert.rejects(replace(db, createReceipt(), form))
  await publish(db, draft.revision)
  const view = await readPublished(db)
  assert.deepEqual(view.cells, draft.cells)
  assert.ok(!JSON.stringify(view).includes(first))
  await withdraw(db, createReceipt())
  assert.ok(await readPublished(db))
  await withdraw(db, first)
  await withdraw(db, first)
  assert.equal(await readPublished(db), null)
  assert.equal(await db.prepare('SELECT count(*) FROM results').first('count(*)'), 12)
})
test('withdrawal invalidates the reviewed version even when counts remain releasable', async (t) => {
  const db = await database(t)
  const [first] = await seed(db, 6)
  await freeze(db)
  const draft = await preview(db)
  await withdraw(db, first)
  await assert.rejects(publish(db, draft.revision))
  assert.equal((await preview(db)).cells[0].report_count, 5)
})
test('stale or invalid edits roll back, a replacement can remove a night', async (t) => {
  const db = await database(t)
  const [first] = await seed(db, 5)
  const invalid = { ...form, expectedVersion: 1, visits: [{ ...form.visits[0], section: '334' }] }
  await assert.rejects(replace(db, first, invalid))
  const edit = { ...form, expectedVersion: 1, visits: [form.visits[0]] }
  assert.equal(await replace(db, first, edit), 2)
  await assert.rejects(replace(db, first, { ...form, expectedVersion: 1 }))
  await freeze(db)
  const draft = await preview(db)
  assert.deepEqual(
    draft.cells.map((c) => c.night),
    ['2026-12-12', '2026-12-12'],
  )
})
test('concurrent conflicting writes have one winner and expiry is idempotent', async (t) => {
  const db = await database(t)
  const token = createReceipt()
  const outcomes = await Promise.allSettled([
    replace(db, token, form),
    replace(db, token, { ...form, visits: [form.visits[1]] }),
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
  await withdraw(db, first)
  await assert.rejects(replace(db, first, form))
  for (const table of ['responses', 'visits', 'results']) {
    assert.equal(await db.prepare('SELECT count(*) AS n FROM ' + table).first('n'), 0)
  }
  await freeze(db)
  await purge(db)
  assert.equal(await db.prepare('SELECT count(*) AS n FROM retired_receipts').first('n'), 0)
})
