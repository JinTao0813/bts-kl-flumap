import { z } from 'zod'
import { minimum } from './policy.ts'
const text = z.string().trim().min(1).max(200)
const localized = z.strictObject({ en: text, ms: text })
const section = z.string().regex(/^(?:[123]\d\d[AB]?|[ABCD]\d{1,2})$/)
const timestamp = z.iso.datetime({ offset: true })
export const eventFile = z
  .strictObject({
    slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/),
    name: localized,
    venue: text,
    layout: text,
    source: z.string().trim().min(1).max(1000),
    verifiedOn: z.iso.date().nullable(),
    closesAt: timestamp,
    purgeAt: timestamp,
    nights: z
      .array(
        z
          .strictObject({
            date: z.iso.date(),
            start: z.iso.date(),
            end: z.iso.date(),
            label: localized,
            sections: z.record(section, z.enum(['L1', 'L2', 'L3', 'floor'])),
          })
          .refine((n) => n.start <= n.end && Object.keys(n.sections).length > 0),
      )
      .min(1),
  })
  .refine(
    (e) =>
      Math.floor(Date.parse(e.closesAt) / 1000) < Math.floor(Date.parse(e.purgeAt) / 1000) &&
      new Set(e.nights.map((n) => n.date)).size === e.nights.length,
    'Check close/purge times and distinct nights',
  )
export type EventFile = z.infer<typeof eventFile>
export const consentVersion = 'pilot-v3'
const test = z.enum(['influenza_a', 'covid_19'])
export const visit = z.strictObject({
  night: z.iso.date(),
  section,
  inWindow: z.literal(true),
  positiveInWindow: z
    .array(test)
    .min(1)
    .max(2)
    .refine((a) => new Set(a).size === a.length),
})
export const report = z.strictObject({
  expectedVersion: z.number().int().nonnegative(),
  consentVersion: z.literal(consentVersion),
  consent: z.literal(true),
  adult: z.literal(true),
  selfReport: z.literal(true),
  visits: z
    .array(visit)
    .min(1)
    .refine((a) => new Set(a.map((v) => v.night)).size === a.length),
})
export type Report = z.infer<typeof report>
export const receipt = z.string().regex(/^[a-f0-9]{64}$/)
export const cells = z.array(
  z.strictObject({
    night: z.iso.date(),
    section,
    test,
    report_count: z.number().int().min(minimum),
  }),
)
export type Cell = z.infer<typeof cells>[number]
export type State = 'collecting' | 'expired' | 'retracted' | 'unavailable' | 'published'
export type Release =
  | { event: EventFile; open: boolean; state: Exclude<State, 'published' | 'unavailable'> }
  | { event: EventFile; open: false; state: 'published'; layout: string; cells: Cell[] }
export const codes = [
  'closed',
  'stale_version',
  'retired_receipt',
  'unknown_section',
  'invalid_input',
  'unavailable',
  'empty_release',
  'invalid_state',
] as const
export type Failure = (typeof codes)[number]
export class PilotError extends Error {
  code: Failure
  constructor(code: Failure) {
    super(code)
    this.code = code
  }
}
// Cloudflare RPC does not preserve arbitrary Error fields. Return a narrow union.
export async function result<T>(work: () => Promise<T>) {
  try {
    return { ok: true as const, value: await work() }
  } catch (e) {
    return { ok: false as const, code: e instanceof PilotError ? e.code : ('unavailable' as const) }
  }
}
export const myTime = (value: string | number) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value)) + ' MYT'
