import server from '@tanstack/react-start/server-entry'
import { handleIntake, verifier, json, type Guard } from './server/guard'
import { snapshot, simulated, type PageData } from './server/snapshot'
import { access } from '../shared/access'
import { limit } from './server/window'
export { WindowLimit } from './server/window'

// Only public page data is passed to Start. Secrets and RPC clients stay here.
export default {
  async fetch(req: Request, env: Env = {} as Env) {
    const url = new URL(req.url),
      path = url.pathname.replace(/\/+$/, '') || '/'
    const stage = env.STAGE === 'staging',
      testing = stage || env.STAGE === 'local'
    if (env.STAGE === 'local' && !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
      return new Response(null, { status: 403 })
    if (stage && !(await access(req, env)))
      return new Response(null, { status: 403, headers: { 'Cache-Control': 'no-store' } })
    const mode = env.MODE ?? 'simulation'
    const contact = env.OWNER_CONTACT
    // Reserved demo identifiers can never become production intake targets.
    const eligible = testing
      ? env.EVENT === 'fictional-drill'
      : env.EVENT !== 'bts-kl-2026' && env.EVENT !== 'fictional-drill'
    const intake =
      eligible &&
      !!(
        env.INTAKE_MODE === 'on' &&
        env.EVENT &&
        env.ORIGIN &&
        env.SITE_KEY &&
        contact &&
        env.INTAKE &&
        env.TURNSTILE_SECRET
      )
    if (path.startsWith('/api/intake/')) {
      return handleIntake(req, path.slice('/api/intake/'.length), {
        enabled: intake,
        origin: env.ORIGIN,
        slug: env.EVENT,
        core: env.INTAKE as unknown as Guard['core'],
        limit: (key) => limit(env, key),
        verify: verifier(env.TURNSTILE_SECRET ?? '', env.ORIGIN, testing),
        count: (code) => console.warn(JSON.stringify({ refusal: code })),
      })
    }
    const headers = {
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    }
    if (path === '/' && mode === 'simulation') {
      const params = new URLSearchParams()
      if (url.searchParams.has('night')) params.set('night', url.searchParams.get('night')!)
      return new Response(null, {
        status: 302,
        headers: { ...headers, Location: '/simulation' + (params.size ? '?' + params : '') },
      })
    }
    const form = path === '/report' || path === '/receipt'
    const outage = stage && req.headers.get('X-FluMap-Drill') === 'outage'
    const reader = outage
      ? {
          getPublished: async () => {
            throw Error()
          },
        }
      : env.READER
    const map =
      path === '/simulation' || (form && !intake)
        ? simulated()
        : await snapshot(
            form ? 'live' : mode,
            env.EVENT,
            reader as unknown as Parameters<typeof snapshot>[2],
          )
    if (path === '/api/snapshot')
      return req.method === 'GET'
        ? json({ ...map, open: intake && map.open }, map.state === 'unavailable' ? 503 : 200)
        : json({ code: 'bad_request' }, 405, { Allow: 'GET' })
    const page: PageData = {
      map,
      intake,
      contact: form && intake ? contact : '',
      siteKey: form && intake ? env.SITE_KEY : '',
      staging: testing,
    }
    const nonce = crypto.randomUUID()
    const context = { nonce, page }
    const res = await server.fetch(req, { context, inlineCss: false })
    const out = new Response(res.body, res)
    for (const [key, value] of Object.entries(headers)) out.headers.set(key, value)
    if (form)
      out.headers.set(
        'Content-Security-Policy',
        `default-src 'none'; script-src 'self' 'nonce-${nonce}' https://challenges.cloudflare.com; style-src 'self'; font-src 'self'; img-src 'self' data:; frame-src https://challenges.cloudflare.com; connect-src 'self' https://challenges.cloudflare.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`,
      )
    return out
  },
}
