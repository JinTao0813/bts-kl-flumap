import { localWorkers } from './local-workers.mjs'
import { form, slug, unwrap } from './local-db.mjs'
import fixture from '../events/drill.json' with { type: 'json' }
import assert from 'node:assert/strict'
const { mf, web, staff, sign, admin, site } = await localWorkers()
try {
  const jwt = await sign('staff'),
    publicToken = await sign('web')
  const call = async (path, body, token = jwt, origin = staff) =>
    admin.fetch(staff + path, {
      method: body ? 'POST' : 'GET',
      body,
      headers: {
        'Cf-Access-Jwt-Assertion': token,
        Origin: origin,
        Accept: 'application/json',
        ...(typeof body === 'string' ? { 'Content-Type': 'application/json' } : {}),
      },
    })
  const act = async (action, revision) =>
    unwrap(
      await (
        await call('/action', new URLSearchParams({ action, revision, confirm: slug }))
      ).json(),
    )
  for (const token of ['', publicToken, await sign('staff', 1)])
    assert.equal((await call('/', null, token)).status, 403)
  assert.equal((await site.fetch(web + '/')).status, 403)
  assert.equal(
    (await call('/action', new URLSearchParams({ action: 'open' }), jwt, web)).status,
    403,
  )
  const seeded = await call('/seed', JSON.stringify(fixture))
  assert.equal(seeded.status, 200)
  unwrap(await seeded.json())
  await act('open')
  assert.match(await (await call('/')).text(), /Open|Freeze intake/)
  const headers = {
    'Cf-Access-Jwt-Assertion': publicToken,
    'CF-Connecting-IP': '192.0.2.1',
    Origin: web,
    'Content-Type': 'application/json',
  }
  const send = (action, fields) =>
    site.fetch(web + '/api/intake/' + action, {
      method: 'POST',
      headers,
      body: JSON.stringify({ challenge: 'XXXX.DUMMY.TOKEN.XXXX', ...fields }),
    })
  const state = async () =>
    (await (await site.fetch(web + '/api/snapshot', { headers })).json()).state
  assert.equal(await state(), 'collecting')
  let receipt
  for (let i = 0; i < 5; i++)
    receipt = unwrap(await (await send('submit', { report: form })).json()).receipt
  assert.equal((await send('submit', { report: form })).status, 429)
  assert.equal(unwrap(await (await send('read', { receipt })).json()).version, 1)
  const edit = unwrap(
    await (
      await send('replace', {
        receipt,
        report: { ...form, expectedVersion: 1, visits: form.visits.slice(0, 1) },
      })
    ).json(),
  )
  assert.equal(edit.version, 2)
  await act('freeze')
  await act('publish', (await act('preview')).revision)
  assert.equal(await state(), 'published')
  unwrap(await (await send('withdraw', { receipt })).json())
  assert.equal(await state(), 'retracted')
  const control = async (action) => {
    const res = await call('/drill', new URLSearchParams({ action }))
    assert.equal(res.status, 200)
    assert.equal(await res.json(), true)
  }
  await control('expire')
  assert.equal(await state(), 'expired')
  await control('purge')
  await control('reset')
  unwrap(await (await call('/seed', JSON.stringify(fixture))).json())
  console.log('Compiled Workers, Access signatures, private RPC, rate window and withdrawal passed')
} finally {
  await mf.dispose()
}
