import assert from 'node:assert/strict'
import { database, form, slug, seed, ops, unwrap } from './local-db.mjs'
import { intake, readPublished } from '../core/src/service.ts'
import { fromRelease } from '../src/lib/model.ts'
export async function run() {
  let dispose
  try {
    const db = await database((fn) => {
      dispose = fn
    }, false)
    const staff = ops(db),
      client = intake(db)
    unwrap(await staff.open())
    const [first] = await seed(db, 4)
    const last = unwrap(await client.submit(slug, form))
    unwrap(
      await client.replace(slug, last.receipt, {
        ...form,
        expectedVersion: 1,
        visits: [{ ...form.visits[0], positiveInWindow: ['influenza_a'] }],
      }),
    )
    unwrap(await staff.freeze())
    const draft = unwrap(await staff.preview())
    assert.deepEqual(draft.cells, [
      { night: form.visits[0].night, section: '115', test: 'influenza_a', report_count: 5 },
    ])
    assert.equal(fromRelease(await readPublished(db, slug)), null)
    unwrap(await staff.publish(draft.revision, slug))
    const approved = await readPublished(db, slug)
    const counts = fromRelease(approved)
    assert.equal(counts[form.visits[0].night + 'flu']['115'], 5)
    unwrap(await staff.retract())
    unwrap(await staff.freeze())
    unwrap(await staff.publish(unwrap(await staff.preview()).revision, slug))
    unwrap(await client.withdraw(slug, first))
    assert.equal((await readPublished(db, slug)).state, 'retracted')
    console.log('Fictional intake, edit, approval, retraction, review and withdrawal verified')
    return { counts, event: approved.event }
  } finally {
    await dispose?.()
  }
}
