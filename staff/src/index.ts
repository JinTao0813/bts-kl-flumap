import { access, type AccessConfig } from '../../shared/access.ts'
import { myTime } from '../../shared/contracts.ts'
import type { operator } from '../../core/src/operator.ts'
import { render } from './render.ts'

type Operations = ReturnType<typeof operator>
export type OperatorRPC = {
  [K in keyof Operations]: (
    slug: string,
    subject: string,
    ...args: Parameters<Operations[K]>
  ) => ReturnType<Operations[K]>
} & {
  seed: (slug: string, subject: string, file: unknown) => Promise<unknown>
  drill: (slug: string, subject: string, action: string) => Promise<boolean>
}
type Settings = AccessConfig & {
  EVENT: string
  STAGE: string
  ORIGIN: string
  OPERATOR: OperatorRPC
}
const headers = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  'Referrer-Policy': 'no-referrer',
}
const reject = (status = 403) => new Response(null, { status, headers })
const reply = (data: unknown) => Response.json(data, { headers })
export async function staff(req: Request, env: Settings, verify?: Parameters<typeof access>[2]) {
  const identity = await access(req, env, verify)
  const url = new URL(req.url)
  if (!identity || !env.EVENT || url.origin !== env.ORIGIN) return reject()
  const s = env.EVENT,
    u = identity,
    op = env.OPERATOR
  if (req.method === 'GET' && url.pathname !== '/') return reject(405)
  if (req.method !== 'GET' && req.method !== 'POST') return reject(405)
  if (req.method === 'POST' && req.headers.get('Origin') !== url.origin) return reject()
  try {
    if (req.method === 'GET') {
      const summary = await op.summary(s, u)
      if (!summary.ok) return reject(503)
      const sweep = new Date()
      sweep.setUTCHours(19, 0, 0, 0)
      if (sweep.getTime() <= Date.now()) sweep.setUTCDate(sweep.getUTCDate() + 1)
      return new Response(render(summary.value, myTime(sweep.getTime())), {
        headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' },
      })
    }
    if (url.pathname === '/seed' && req.headers.get('Content-Type') === 'application/json')
      return reply(await op.seed(s, u, await req.json()))
    if (url.pathname === '/drill' && env.STAGE === 'staging' && s === 'fictional-drill')
      return reply(await op.drill(s, u, String((await req.formData()).get('action'))))
    if (url.pathname !== '/action') return reject(404)
    const form = await req.formData(),
      field = (k: string) => String(form.get(k) ?? '')
    const action = field('action')
    const simple = ['open', 'freeze', 'preview', 'audit', 'retract'] as const
    const basic = simple.find((a) => a === action)
    const r = basic
      ? await op[basic](s, u)
      : action === 'hold' || action === 'releaseHold'
        ? await op[action](s, u, field('night'), field('section'))
        : action === 'publish' && /^\d+$/.test(field('revision'))
          ? await op.publish(s, u, Number(field('revision')), field('confirm'))
          : null
    if (!r) return reject(400)
    if (req.headers.get('Accept') === 'application/json') return reply(r)
    if (r.ok && typeof r.value === 'boolean')
      return new Response(null, { status: 303, headers: { ...headers, Location: '/' } })
    const current = await op.summary(s, u)
    if (!current.ok) return reject(503)
    return new Response(render(current.value, 'Daily at 03:00 MYT', r), {
      status: r.ok ? 200 : 409,
      headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' },
    })
  } catch {
    console.error('Operator request failed')
    return reject(503)
  }
}
export default { fetch: (req: Request, env: Env) => staff(req, env as unknown as Settings) }
