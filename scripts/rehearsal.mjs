// Rehearsal uses fixed fictional records. Do not add file uploads or participant data.
import assert from 'node:assert/strict'
import { database, form, seed } from './local-db.mjs'
import {
  replace,
  freeze,
  preview,
  publish,
  readPublished,
  withdraw,
  createReceipt,
} from '../core/src/service.ts'
import { fromRelease } from '../src/lib/model.ts'

export async function run() {
  let dispose
  try {
    const db = await database((fn) => {
      dispose = fn
    })
    const [first] = await seed(db, 4)
    // The fifth person reports only influenza A on the first night.
    await replace(db, createReceipt(), {
      ...form,
      visits: [{ ...form.visits[0], positiveInWindow: ['influenza_a'] }],
    })
    await freeze(db)
    const draft = await preview(db)
    assert.deepEqual(draft.cells, [
      { night: '2026-12-12', section: '115', test: 'influenza_a', report_count: 5 },
    ])
    assert.equal(await readPublished(db), null)
    console.log('Frozen. Two cells with four reports are hidden. No release yet.')
    await publish(db, draft.revision)
    const snapshot = fromRelease(await readPublished(db))
    assert.deepEqual(snapshot, { '12flu': { 115: 5 }, '13flu': {}, '12covid': {}, '13covid': {} })
    console.log('Approved. Section 115 shows five influenza A reports on 12 Dec.')
    await withdraw(db, first)
    assert.equal(fromRelease(await readPublished(db)), null)
    console.log(
      'Withdrawn. The reader returns no release. Only the fictional pre-withdrawal view is exported to dist/rehearsal.html.',
    )
    return snapshot
  } finally {
    await dispose?.()
  }
}
