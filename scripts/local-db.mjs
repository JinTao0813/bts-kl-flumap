import { readFileSync } from 'node:fs'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { createReceipt, replace, slug } from '../core/src/service.ts'
import { layoutVersion } from '../shared/policy.ts'
export const form = {
  consent: true,
  consentVersion: 'pilot-v1',
  adult: true,
  selfReport: true,
  expectedVersion: 0,
  visits: [
    { night: '2026-12-12', section: '115', positiveInWindow: ['influenza_a', 'covid_19'] },
    { night: '2026-12-13', section: 'B7', positiveInWindow: ['influenza_a'] },
  ],
}
export async function database(onCleanup) {
  // Use a new ephemeral D1 for every scenario. No network or account credentials.
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: 'export default {fetch(){return new Response(null)}}',
      d1Databases: ['DB'],
    }),
  )
  onCleanup(() => mf.dispose())
  const db = await mf.getD1Database('DB')
  const sql = readFileSync('core/migrations/0001.sql', 'utf8').replace(/--.*/g, '')
  await db.batch(
    sql
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => db.prepare(s)),
  )
  await db
    .prepare("INSERT INTO events VALUES(?,?,'open',unixepoch()+3000,unixepoch()+4000,0)")
    .bind(slug, layoutVersion)
    .run()
  for (const v of form.visits)
    await db
      .prepare('INSERT INTO sections VALUES(?,?,?,?)')
      .bind(slug, v.night, v.section, v.section === 'B7' ? 'floor' : 'L1')
      .run()
  return db
}
export async function seed(db, n) {
  const receipts = Array.from({ length: n }, () => createReceipt())
  for (const token of receipts) await replace(db, token, form)
  return receipts
}
