import { seedEvent, validateEvent } from '../core/src/event.ts'
export function site(raw, role, mode) {
  if (!['staging', 'production'].includes(mode)) throw Error('Select staging or production')
  const url = new URL(raw)
  const name =
    'bts-kl-flumap' + (role === 'staff' ? '-staff' : '') + (mode === 'staging' ? '-staging' : '')
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    url.port ||
    !url.hostname.startsWith(name + '.') ||
    !/^[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(url.hostname)
  )
    throw Error('Refusing unexpected ' + mode + ' hostname')
  return url.origin
}
export async function request(origin, path, token, body, extra = {}) {
  if (!token) throw Error('Access token missing for ' + origin)
  const headers = {
    Accept: 'application/json',
    Origin: origin,
    Cookie: 'CF_Authorization=' + token,
    ...extra,
  }
  if (body && typeof body === 'string') headers['Content-Type'] = 'application/json'
  const response = await fetch(origin + path, {
    method: body ? 'POST' : 'GET',
    headers,
    body,
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok && response.status !== 503)
    throw Error(path + ' refused with HTTP ' + response.status)
  if (!response.headers.get('Content-Type')?.includes('application/json'))
    throw Error('Expected JSON. Check Access.')
  return response.json()
}
export async function seed(mode, file, db) {
  const e = validateEvent(file)
  if (mode === 'local') return seedEvent(db, e)
  if (
    mode === 'production' &&
    (!e.verifiedOn || e.slug === 'bts-kl-2026' || e.slug === 'fictional-drill')
  )
    throw Error('A verified future event is required')
  const target = site(process.env.STAFF_ORIGIN, 'staff', mode)
  const r = await request(target, '/seed', process.env.STAFF_ACCESS, JSON.stringify(e))
  if (!r.ok) throw Error('Draft seed failed. Verify slug, layout and draft status.')
  return r.value
}
