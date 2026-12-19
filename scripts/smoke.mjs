import assert from 'node:assert/strict'
import server from '../.cloudflare/output/v1/workers/default/bundle/index.js'
import fixture from '../events/drill.json' with { type: 'json' }
const get = (path, env = {}) =>
  server.fetch(
    new Request('https://example.org' + path, {
      headers: { accept: path.startsWith('/api/') ? 'application/json' : 'text/html' },
    }),
    env,
  )
assert.equal((await get('/?night=13')).headers.get('location'), '/simulation?night=13')
const sim = await (await get('/simulation?night=13')).text()
assert.match(sim, /Simulated data/)
assert.equal((sim.match(/class="seat"/g) || []).length, 170)
assert.match(sim.replaceAll('<!-- -->', ''), /aria-pressed="true">Night 2/)
assert.match(sim, /Download demo CSV/)
const api = await get('/api/snapshot')
assert.equal((await api.json()).state, 'simulated')
const event = { ...fixture, slug: 'test-production' }
const env = {
  MODE: 'live',
  EVENT: event.slug,
  ORIGIN: 'https://example.org',
  OWNER_CONTACT: 'demo@example.org',
  INTAKE_MODE: 'on',
  SITE_KEY: 'public',
  INTAKE: {},
  TURNSTILE_SECRET: 'private-fake',
}
const release = {
  event,
  open: false,
  layout: fixture.layout,
  cells: [{ night: fixture.nights[0].date, section: '115', test: 'influenza_a', report_count: 5 }],
}
for (const [state, message] of Object.entries({
  collecting: 'after review',
  retracted: 'taken down',
  expired: 'expired',
  published: 'Self-reported',
  unavailable: 'temporarily unavailable',
  mismatch: 'temporarily unavailable',
})) {
  env.READER = {
    getPublished: async () => {
      if (state === 'unavailable') throw Error()
      return state === 'mismatch'
        ? { ...release, state: 'published', layout: 'wrong' }
        : { ...release, state, open: state === 'collecting' }
    },
  }
  const page = await get('/', env),
    snap = await get('/api/snapshot', env)
  for (const r of [page, snap]) assert.equal(r.headers.get('Cache-Control'), 'no-store')
  const html = await page.text(),
    data = await snap.json()
  assert.ok(html.includes(message), state)
  assert.equal(html.includes('Report a result'), state === 'collecting')
  assert.equal(data.state, state === 'mismatch' ? 'unavailable' : state)
  assert.equal('counts' in data, state === 'published')
  assert.doesNotMatch(html, /Download demo CSV|private-fake|All counts are fictional/)
  if (state === 'published') assert.match(html, /closedSeat/)
}
env.READER = {
  getPublished: async () => ({
    event: { ...event, nights: fixture.nights.slice(0, 1) },
    state: 'collecting',
    open: true,
  }),
}
for (const path of ['/report', '/receipt']) {
  const page = await get(path, env),
    html = await page.text()
  assert.match(html, path === '/report' ? /Report a positive test/ : /Find your report/)
  assert.equal(page.headers.get('Cache-Control'), 'no-store')
  const nonce = page.headers.get('Content-Security-Policy').match(/nonce-([^']+)/)[1]
  assert.ok(html.match(/<script[^>]*>/g).every((tag) => tag.includes(nonce)))
  assert.doesNotMatch(html, /private-fake/)
  assert.match(await (await get(path)).text(), /Reporting is turned off/)
}
for (const EVENT of ['bts-kl-2026', 'fictional-drill']) {
  assert.match(await (await get('/report', { ...env, EVENT })).text(), /Reporting is turned off/)
}
console.log('Built Worker verified all map states, CSP, form gating and no live CSV')
