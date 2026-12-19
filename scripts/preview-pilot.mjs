// Loopback-only bridge for the three compiled Workers. No real credentials,
// saved reports or external Access application are used by this simulator.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { localWorkers } from './local-workers.mjs'
import { ops, seed, unwrap } from './local-db.mjs'
import { seedEvent } from '../core/src/event.ts'
import fixture from '../events/drill.json' with { type: 'json' }
const { mf, web, staff, sign, admin, site, db } = await localWorkers()
await seedEvent(db, fixture)
unwrap(await ops(db).open())
await seed(db, 4)

function serve(origin, worker, audience) {
  const { host, port } = new URL(origin)
  return createServer(async (req, res) => {
    try {
      if (req.headers.host !== host || !req.url.startsWith('/') || req.url.startsWith('//'))
        throw Error()
      if (audience === 'web' && /^\/(assets\/[\w.-]+|favicon\.svg)$/.test(req.url)) {
        const ext = req.url.split('.').pop()
        res.setHeader(
          'Content-Type',
          { js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', svg: 'image/svg+xml' }[
            ext
          ] || 'application/octet-stream',
        )
        return res.end(await readFile('.cloudflare/output/v1/workers/default/assets' + req.url))
      }
      const headers = new Headers({
        'Cf-Access-Jwt-Assertion': await sign(audience),
        'CF-Connecting-IP': '192.0.2.5',
      })
      for (const key of ['origin', 'content-type', 'accept'])
        if (req.headers[key]) headers.set(key, req.headers[key])
      const chunks = []
      let bytes = 0
      for await (const chunk of req) {
        bytes += chunk.length
        if (bytes > 4096) throw Error()
        chunks.push(chunk)
      }
      const result = await worker.fetch(origin + req.url, {
        method: req.method,
        headers,
        redirect: 'manual',
        body: bytes ? Buffer.concat(chunks) : undefined,
      })
      res.writeHead(result.status, Object.fromEntries(result.headers))
      res.end(Buffer.from(await result.arrayBuffer()))
    } catch {
      res.writeHead(400)
      res.end()
    }
  }).listen(Number(port), '127.0.0.1')
}
const servers = [serve(web, site, 'web'), serve(staff, admin, 'staff')]
console.log('Fictional data only. Four sample reports are ready.')
console.log('Participant', web + '/report', '\nOwner', staff)
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, async () => {
    for (const s of servers) s.close()
    await mf.dispose()
  })
