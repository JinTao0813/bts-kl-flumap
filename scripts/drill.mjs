import assert from 'node:assert/strict'
import { database, form, ops, slug, unwrap } from './local-db.mjs'
import { seed, site, request } from './target.mjs'
import { intake, readPublished } from '../core/src/service.ts'
import { drillControl } from '../core/src/staging.ts'
import { snapshot } from '../src/server/snapshot.ts'
import { handleIntake } from '../src/server/guard.ts'
import fixture from '../events/drill.json' with { type: 'json' }
const [, , mode, address] = process.argv
if (!['local', 'staging'].includes(mode)) throw Error('Drills are restricted to local or staging')
const local = mode === 'local'
const web = local ? 'http://localhost' : site(address, 'public', 'staging')
const staff = local ? '' : site(process.env.STAFF_ORIGIN, 'staff', 'staging')
if (!local && web.split('.').slice(1).join('.') !== staff.split('.').slice(1).join('.'))
  throw Error('Workers must share the same account subdomain')
let dispose, db
const remote = (path, body) =>
  request(staff, path, process.env.STAFF_ACCESS, new URLSearchParams(body))
const control = (action) => (local ? drillControl(db, slug, action) : remote('/drill', { action }))
async function act(action, revision) {
  if (!local) return unwrap(await remote('/action', { action, revision, confirm: slug }))
  const op = ops(db)
  return unwrap(await (action === 'publish' ? op.publish(revision, slug) : op[action]()))
}
async function check(name, fn) {
  try {
    await fn()
    console.log('PASS', name)
  } catch (error) {
    console.error('FAIL', name)
    throw error
  }
}
async function participant(action, fields) {
  const body = JSON.stringify({ challenge: 'XXXX.DUMMY.TOKEN.XXXX', ...fields })
  const path = '/api/intake/' + action
  if (!local) return unwrap(await request(web, path, process.env.WEB_ACCESS, body))
  const req = new Request(web + path, {
    method: 'POST',
    headers: { Origin: web, 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.20' },
    body,
  })
  const res = await handleIntake(req, action, {
    enabled: true,
    slug,
    origin: web,
    limit: async () => true,
    verify: async () => true,
    count: () => {},
    core: intake(db),
  })
  return unwrap(await res.json())
}
async function expectState(state, outage = false) {
  const view = local
    ? await snapshot('live', slug, {
        getPublished: (s) => {
          if (outage) throw Error()
          return readPublished(db, s)
        },
      })
    : await request(
        web,
        '/api/snapshot',
        process.env.WEB_ACCESS,
        undefined,
        outage ? { 'X-FluMap-Drill': 'outage' } : {},
      )
  assert.equal(view.state, state)
  assert.equal('counts' in view, state === 'published')
  if (state === 'published') assert.equal(view.counts[form.visits[0].night + 'flu']['115'], 5)
}
try {
  if (local)
    db = await database((fn) => {
      dispose = fn
    }, null)
  await check('seed fictional draft and open intake', async () => {
    await control('reset')
    await seed(mode, fixture, db)
    await act('open')
  })
  await check('no release while collecting', () => expectState('collecting'))
  let receipt
  await check('five protected submissions, freeze, review and publish', async () => {
    for (let i = 0; i < 5; i++) receipt = (await participant('submit', { report: form })).receipt
    await act('freeze')
    const draft = await act('preview')
    assert.equal(draft.cells.length, 3)
    await act('publish', draft.revision)
    await expectState('published')
  })
  await check('layout mismatch fails closed', async () => {
    await control('mismatch')
    try {
      await expectState('unavailable')
    } finally {
      await control('restore')
    }
    await expectState('published')
  })
  await check('reader outage never shows fixture counts', () => expectState('unavailable', true))
  await check('withdrawal immediately retracts published counts', async () => {
    await participant('withdraw', { receipt })
    await expectState('retracted')
  })
  await check('past purge time hides the event', async () => {
    await control('expire')
    await expectState('expired')
  })
  await check('retention handler archives event and erases all seven private tables', async () => {
    assert.equal(await control('purge'), true)
    await expectState('expired')
  })
} finally {
  await dispose?.()
}
