import test from 'node:test'
import assert from 'node:assert/strict'
import { form, slug } from '../scripts/local-db.mjs'
import { handleIntake, verifier } from '../src/server/guard.ts'
import { staff } from '../staff/src/index.ts'
const origin = 'https://example.org',
  address = '192.0.2.2',
  receipt = 'a'.repeat(64),
  challenge = 'secret-token'
const make = (body = { challenge, report: form }, method = 'POST', headers = {}) =>
  new Request(origin + '/api/intake/submit', {
    method,
    headers: {
      Origin: origin,
      'Content-Type': 'application/json',
      'CF-Connecting-IP': address,
      ...headers,
    },
    body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  })
test('checks precede dispatch, failures are closed and counters contain only codes', async () => {
  let calls = 0,
    used = false
  const order = [],
    logs = []
  const g = {
    origin,
    slug,
    enabled: true,
    count: (code) => logs.push(code),
    core: {
      submit: async () => {
        calls++
        return { ok: true, value: { receipt, version: 1 } }
      },
    },
    limit: async () => {
      order.push('limit')
      return true
    },
    verify: async () => {
      order.push('challenge')
      if (used) return false
      used = true
      return true
    },
  }
  const outage = async () => {
    throw Error('offline')
  }
  for (const [request, extra, status, code] of [
    [make(undefined, 'GET'), {}, 405, 'bad_request'],
    [make(), { enabled: false }, 403, 'closed'],
    [make(undefined, 'POST', { Origin: '' }), {}, 403, 'wrong_origin'],
    [make(undefined, 'POST', { Origin: 'https://other.invalid' }), {}, 403, 'wrong_origin'],
    [make(undefined, 'POST', { 'Content-Type': 'text/plain' }), {}, 400, 'bad_request'],
    [make(' '.repeat(4097)), {}, 400, 'bad_request'],
    [make('{'), {}, 400, 'bad_request'],
    [make({ challenge, report: { ...form, row: 'A' } }), {}, 400, 'invalid_input'],
    [make({ challenge, report: form, receipt }), {}, 400, 'invalid_input'],
    [make(), { limit: async () => false }, 429, 'rate_limited'],
    [make(), { limit: outage }, 503, 'protection_unavailable'],
    [make(), { verify: outage }, 503, 'protection_unavailable'],
    [make(), { verify: async () => false }, 403, 'challenge_failed'],
  ]) {
    const r = await handleIntake(request, 'submit', { ...g, ...extra })
    assert.equal(r.status, status)
    assert.equal((await r.json()).code, code)
    if (status === 429) assert.equal(r.headers.get('Retry-After'), '600')
    assert.equal(calls, 0)
  }
  assert.deepEqual(order, ['limit', 'limit'])
  const req = make()
  const result = await handleIntake(req, 'submit', g)
  assert.equal(result.status, 200)
  assert.deepEqual(order.slice(-2), ['limit', 'challenge'])
  assert.equal(result.headers.get('Cache-Control'), 'no-store')
  assert.equal((await result.json()).value.receipt, receipt)
  assert.ok(!JSON.stringify([...result.headers]).includes(receipt) && !req.url.includes(receipt))
  assert.equal((await handleIntake(make(), 'submit', g)).status, 403)
  assert.equal(calls, 1)
  assert.ok(logs.every((c) => /^[a-z_]+$/.test(c) && ![challenge, receipt, address].includes(c)))
})
test('all four POST handlers carry typed failures and no receipt in headers', async () => {
  for (const [action, body] of Object.entries({
    submit: { report: form },
    replace: { receipt, report: { ...form, expectedVersion: 1 } },
    read: { receipt },
    withdraw: { receipt },
  })) {
    for (const code of [
      'closed',
      'unknown_section',
      'retired_receipt',
      'invalid_input',
      'stale_version',
      'unavailable',
    ]) {
      const resp = await handleIntake(make({ challenge, ...body }), action, {
        origin,
        slug,
        enabled: true,
        verify: async () => true,
        limit: async () => true,
        count: () => {},
        core: { [action]: async () => ({ ok: false, code }) },
      })
      assert.equal((await resp.json()).code, code)
      assert.ok(!JSON.stringify([...resp.headers]).includes(receipt))
    }
  }
})
test('Turnstile checks production action and hostname and isolates dummy responses', async () => {
  const verify = (data, test = false) =>
    verifier('private', origin, test, async () =>
      Response.json({ success: true, hostname: 'example.org', action: 'read', ...data }),
    )
  assert.equal(await verify({})(challenge, 'read', address), true)
  for (const changed of [{ success: false }, { hostname: 'wrong' }, { action: 'withdraw' }])
    assert.equal(await verify(changed)(challenge, 'read', address), false)
  const dummy = { hostname: 'example.com', action: undefined }
  assert.equal(await verify(dummy)('XXXX.DUMMY.TOKEN.XXXX', 'read', address), false)
  assert.equal(await verify(dummy, true)('XXXX.DUMMY.TOKEN.XXXX', 'read', address), true)
})
test('staff requires Access and POST with own origin before any change', async () => {
  let calls = 0
  const env = {
    EVENT: slug,
    ORIGIN: origin,
    TEAM_DOMAIN: 'example.cloudflareaccess.com',
    ACCESS_AUD: 'expected',
    OWNER_SUB: 'one',
    OPERATOR: {
      open: async (s, sub) => {
        assert.equal(s, slug)
        assert.equal(sub, 'one')
        calls++
        return { ok: true, value: true }
      },
    },
  }
  const verify = async (token, e) => {
    if (token === 'expired' || e.ACCESS_AUD !== token) throw Error()
    return 'one'
  }
  const send = (token, method = 'POST', from = origin, options = {}) =>
    staff(
      new Request(origin + '/action', {
        method,
        headers: { Origin: from, 'Cf-Access-Jwt-Assertion': token },
        body: method === 'GET' ? undefined : new URLSearchParams({ action: 'open' }),
      }),
      { ...env, ...options },
      verify,
    )
  for (const token of ['', 'wrong', 'expired']) assert.equal((await send(token)).status, 403)
  assert.equal((await send('expected', 'POST', 'https://other.invalid')).status, 403)
  assert.equal((await send('expected', 'GET')).status, 405)
  assert.equal((await send('expected', 'POST', origin, { OWNER_SUB: 'other' })).status, 403)
  assert.equal(calls, 0)
  assert.equal((await send('expected')).status, 303)
  assert.equal(calls, 1)
})
import { site } from '../scripts/target.mjs'
test('drill accepts only exact staging Worker hosts', () => {
  const base = 'https://bts-kl-flumap-staging.example.workers.dev'
  assert.equal(site(base, 'web', 'staging'), base)
  for (const target of [
    base.replace('-staging', ''),
    base + '.invalid',
    base.replace('https', 'http'),
    base + '/more',
    base.replace('-staging', '-staff-staging'),
  ])
    assert.throws(() => site(target, 'web', 'staging'))
})
