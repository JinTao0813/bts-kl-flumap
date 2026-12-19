// Exercise the built module exports in workerd. All egress is stubbed here,
// including a local Access signing key that is discarded at process exit.
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { generateKeyPair, exportJWK, SignJWT } from 'jose'
import { migrate, slug } from './local-db.mjs'
import { readdirSync } from 'node:fs'
export async function localWorkers() {
  const { privateKey, publicKey } = await generateKeyPair('RS256')
  const key = { ...(await exportJWK(publicKey)), kid: 'test', alg: 'RS256' }
  const owner = 'owner',
    domain = 'fixture.cloudflareaccess.com',
    web = 'http://localhost:5173',
    staff = 'http://localhost:5174'
  const sign = (aud, expiry = '2m') =>
    new SignJWT({})
      .setSubject(owner)
      .setAudience(aud)
      .setIssuer('https://' + domain)
      .setExpirationTime(expiry)
      .setProtectedHeader({ alg: 'RS256', kid: 'test' })
      .sign(privateKey)
  async function outboundService(r) {
    if (r.url === 'https://' + domain + '/cdn-cgi/access/certs')
      return Response.json({ keys: [key] })
    if (r.url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify')
      return Response.json({ success: true, hostname: 'example.com' })
    return new Response(null, { status: 403 })
  }
  function built(dir) {
    const root = dir + '/.cloudflare/output/v1/workers/default/bundle/'
    const files = [
      'index.js',
      ...readdirSync(root, { recursive: true })
        .map((name) => name.replaceAll('\\', '/'))
        .filter((name) => name.startsWith('assets/') && name.endsWith('.js')),
    ]
    return {
      compatibilityDate: '2026-12-19',
      modulesRoot: root,
      modules: files.map((file) => ({ type: 'ESModule', path: root + file })),
      outboundService,
    }
  }
  const settings = { STAGE: 'staging', EVENT: slug, TEAM_DOMAIN: domain, OWNER_SUB: owner }
  const rpc = (entrypoint) => ({ name: 'core', entrypoint })
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      workers: [
        {
          name: 'web',
          ...built('.'),
          compatibilityFlags: ['nodejs_compat'],
          bindings: {
            ...settings,
            ACCESS_AUD: 'web',
            ORIGIN: web,
            MODE: 'live',
            INTAKE_MODE: 'on',
            SITE_KEY: '1x00000000000000000000AA',
            TURNSTILE_SECRET: 'fake',
            OWNER_CONTACT: 'demo@example.invalid',
            READ_LIMIT: '10',
            WRITE_LIMIT: '5',
          },
          serviceBindings: { INTAKE: rpc('Intake'), READER: rpc('MapReader') },
          durableObjects: { WINDOWS: { className: 'WindowLimit', useSQLite: true } },
          ratelimits: {
            WRITE_BURST: { namespace_id: '11', simple: { limit: 20, period: 60 } },
            READ_BURST: { namespace_id: '12', simple: { limit: 20, period: 60 } },
          },
        },
        { name: 'core', ...built('core'), d1Databases: ['DB'], bindings: { STAGE: 'staging' } },
        {
          name: 'staff',
          ...built('staff'),
          bindings: { ...settings, ORIGIN: staff, ACCESS_AUD: 'staff' },
          serviceBindings: { OPERATOR: rpc('Operator') },
        },
      ],
    }),
  )
  try {
    const db = await mf.getD1Database('DB', 'core')
    await migrate(db)
    return {
      mf,
      db,
      web,
      staff,
      sign,
      admin: await mf.getWorker('staff'),
      site: await mf.getWorker('web'),
    }
  } catch (error) {
    await mf.dispose()
    throw error
  }
}
