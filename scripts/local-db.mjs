import { readFileSync, readdirSync } from 'node:fs'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import fixture from '../events/drill.json' with { type: 'json' }
import { consentVersion } from '../shared/contracts.ts'
import { seedEvent } from '../core/src/event.ts'
import { operator } from '../core/src/operator.ts'
import { intake } from '../core/src/service.ts'
export const slug = fixture.slug
export const form = {
  consent: true,
  consentVersion,
  adult: true,
  selfReport: true,
  expectedVersion: 0,
  visits: fixture.nights.map((n, i) => ({
    night: n.date,
    section: i ? 'B7' : '115',
    inWindow: true,
    positiveInWindow: i ? ['influenza_a'] : ['influenza_a', 'covid_19'],
  })),
}
export function unwrap(r) {
  if (!r.ok) throw Error(r.code)
  return r.value
}
export const ops = (db, event = slug) => operator(db, event, 'fictional-owner')
export async function migrate(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY)').run()
  for (const name of readdirSync('core/migrations')
    .filter((s) => s.endsWith('.sql'))
    .sort()) {
    if (await db.prepare('SELECT name FROM migrations WHERE name=?').bind(name).first()) continue
    const sql = readFileSync('core/migrations/' + name, 'utf8').replace(/--.*/g, '')
    await db.batch([
      ...sql
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => db.prepare(s)),
      db.prepare('INSERT INTO migrations VALUES(?)').bind(name),
    ])
  }
}
export async function database(onCleanup, open = true, storage = false) {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: 'export default {fetch(){return new Response(null)}}',
      d1Databases: ['DB'],
      d1Persist: storage,
    }),
  )
  onCleanup(() => mf.dispose())
  const db = await mf.getD1Database('DB')
  await migrate(db)
  if (open !== null) await seedEvent(db, fixture)
  if (open) unwrap(await ops(db).open())
  return db
}
export async function seed(db, n) {
  const tokens = []
  for (let i = 0; i < n; i++) tokens.push(unwrap(await intake(db).submit(slug, form)).receipt)
  return tokens
}
