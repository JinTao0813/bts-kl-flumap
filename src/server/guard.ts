import { z } from 'zod'
import { receipt, report } from '../../shared/contracts.ts'
import type { intake } from '../../core/src/service.ts'
const challenge = z.string().min(1).max(2048)
const operations = {
  submit: z.strictObject({ challenge, report: report.refine((b) => b.expectedVersion === 0) }),
  replace: z.strictObject({
    challenge,
    receipt,
    report: report.refine((b) => b.expectedVersion > 0),
  }),
  read: z.strictObject({ challenge, receipt }),
  withdraw: z.strictObject({ challenge, receipt }),
}
type Action = keyof typeof operations
export type Guard = {
  enabled: boolean
  origin: string
  slug: string
  core: ReturnType<typeof intake>
  verify: (token: string, action: Action, ip: string) => Promise<boolean>
  limit: (key: string) => Promise<boolean>
  count: (code: string) => void
}
export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } })
export async function timeout<T>(task: Promise<T>, ms = 5000) {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      task,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Error('Timeout')), ms)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}
async function bounded(req: Request) {
  if (!req.body || Number(req.headers.get('Content-Length')) > 4096) throw Error()
  const reader = req.body.getReader(),
    buf = new Uint8Array(4096)
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (size + value.byteLength > 4096) {
      void reader.cancel()
      throw Error()
    }
    buf.set(value, size)
    size += value.byteLength
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buf.subarray(0, size)))
}
export async function handleIntake(req: Request, action: string, g: Guard) {
  const refuse = (code: string, status = 400, headers?: Record<string, string>) => {
    g.count(code)
    return json({ ok: false, code }, status, headers)
  }
  if (req.method !== 'POST') return refuse('bad_request', 405, { Allow: 'POST' })
  if (!g.enabled) return refuse('closed', 403)
  if (!g.origin || req.headers.get('Origin') !== g.origin || new URL(req.url).origin !== g.origin)
    return refuse('wrong_origin', 403)
  if (
    !Object.hasOwn(operations, action) ||
    new URL(req.url).search ||
    req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json'
  )
    return refuse('bad_request')
  const op = action as Action
  let raw: unknown
  try {
    raw = await bounded(req)
  } catch {
    return refuse('bad_request')
  }
  const parsed = operations[op].safeParse(raw)
  if (!parsed.success) return refuse('invalid_input')
  const b = parsed.data
  const ip = req.headers.get('CF-Connecting-IP')
  try {
    if (!ip) throw Error()
    if (!(await timeout(g.limit(op + ':' + ip))))
      return refuse('rate_limited', 429, { 'Retry-After': '600' })
    if (!(await timeout(g.verify(b.challenge, op, ip)))) return refuse('challenge_failed', 403)
  } catch {
    return refuse('protection_unavailable', 503)
  }
  try {
    const r =
      op === 'submit' && 'report' in b
        ? await g.core.submit(g.slug, b.report)
        : op === 'replace' && 'report' in b && 'receipt' in b && typeof b.receipt === 'string'
          ? await g.core.replace(g.slug, b.receipt, b.report)
          : op === 'read' && 'receipt' in b
            ? await g.core.read(g.slug, b.receipt)
            : op === 'withdraw' && 'receipt' in b
              ? await g.core.withdraw(g.slug, b.receipt)
              : null
    if (!r) return refuse('invalid_input')
    if (!r.ok)
      return refuse(
        r.code,
        r.code === 'unavailable'
          ? 503
          : r.code === 'invalid_input' || r.code === 'unknown_section'
            ? 400
            : 409,
      )
    return json(r)
  } catch {
    return refuse('unavailable', 503)
  }
}
export function verifier(secret: string, origin: string, testing: boolean, send = fetch) {
  return async (token: string, action: string, ip: string) => {
    if (!secret || (!testing && /^[123]x0+AA$/.test(secret))) throw Error()
    const res = await send('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(4500),
      redirect: 'manual',
    })
    if (!res.ok) throw Error()
    const data = (await res.json()) as {
      success: boolean
      hostname: string
      action?: string
      'error-codes'?: string[]
    }
    if (
      !data.success &&
      data['error-codes']?.some((x) =>
        ['internal-error', 'invalid-input-secret', 'missing-input-secret'].includes(x),
      )
    )
      throw Error()
    // Cloudflare's test credentials always return example.com and omit the action.
    return (
      data.success === true &&
      (testing
        ? token === 'XXXX.DUMMY.TOKEN.XXXX' && data.hostname === 'example.com'
        : data.hostname === new URL(origin).hostname && data.action === action)
    )
  }
}
