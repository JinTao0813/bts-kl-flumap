// Run against the actual built Worker entry point. No Cloudflare credentials needed.
import assert from 'node:assert/strict'
import server from '../.cloudflare/output/v1/workers/default/bundle/index.js'
const get = (path, accept = 'text/html') =>
  server.fetch(new Request('https://example.org' + path, { headers: { accept } }))
const page = await get('/')
assert.equal(page.status, 200)
const html = await page.text()
assert.match(html, /Simulated data/)
assert.match(html, /BTS in Kuala Lumpur/)
assert.equal((html.match(/class="seat"/g) || []).length, 170)
const api = await get('/api/snapshot', 'application/json')
assert.equal(api.headers.get('Cache-Control'), 'no-store')
const body = await api.json()
assert.equal(body.mode, 'simulated')
assert.ok(Object.values(body.counts).every((slice) => Object.values(slice).every((n) => n >= 5)))
console.log('SSR and synthetic snapshot verified')
const second = await get('/?night=13')
assert.equal(second.status, 200)
assert.match((await second.text()).replaceAll('<!-- -->', ''), /aria-pressed="true">Night 2/)
