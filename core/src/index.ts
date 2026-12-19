import { WorkerEntrypoint } from 'cloudflare:workers'
import { intake, scheduledPurge, readPublished } from './service'
import { operator } from './operator'
import { seedEvent, validateEvent } from './event'
import { result, PilotError, type Report } from '../../shared/contracts'
import { drillControl } from './staging'

export class MapReader extends WorkerEntrypoint<Env> {
  getPublished(slug: string) {
    return readPublished(this.env.DB, slug)
  }
}
export class Intake extends WorkerEntrypoint<Env> {
  submit(slug: string, body: Report) {
    return intake(this.env.DB).submit(slug, body)
  }
  replace(slug: string, receipt: string, body: Report) {
    return intake(this.env.DB).replace(slug, receipt, body)
  }
  read(slug: string, receipt: string) {
    return intake(this.env.DB).read(slug, receipt)
  }
  withdraw(slug: string, receipt: string) {
    return intake(this.env.DB).withdraw(slug, receipt)
  }
}
// The staff Worker obtains the subject from a verified Access JWT, never a form.
export class Operator extends WorkerEntrypoint<Env> {
  summary(s: string, u: string) {
    return operator(this.env.DB, s, u).summary()
  }
  open(s: string, u: string) {
    return operator(this.env.DB, s, u).open()
  }
  freeze(s: string, u: string) {
    return operator(this.env.DB, s, u).freeze()
  }
  preview(s: string, u: string) {
    return operator(this.env.DB, s, u).preview()
  }
  hold(s: string, u: string, n: string, b: string) {
    return operator(this.env.DB, s, u).hold(n, b)
  }
  releaseHold(s: string, u: string, n: string, b: string) {
    return operator(this.env.DB, s, u).releaseHold(n, b)
  }
  publish(s: string, u: string, r: number, c: string) {
    return operator(this.env.DB, s, u).publish(r, c)
  }
  retract(s: string, u: string) {
    return operator(this.env.DB, s, u).retract()
  }
  audit(s: string, u: string) {
    return operator(this.env.DB, s, u).audit()
  }
  seed(s: string, u: string, file: unknown) {
    return result(async () => {
      const e = validateEvent(file)
      if (
        !u ||
        s !== e.slug ||
        s === 'bts-kl-2026' ||
        (this.env.STAGE === 'production' && (!e.verifiedOn || s === 'fictional-drill'))
      )
        throw new PilotError('invalid_input')
      return seedEvent(this.env.DB, e)
    })
  }
  drill(s: string, u: string, action: string) {
    if (!u || this.env.STAGE !== 'staging' || s !== 'fictional-drill') throw Error('Disabled')
    return drillControl(this.env.DB, s, action)
  }
}
export default {
  async scheduled(_event, env) {
    await scheduledPurge(env.DB)
  },
} satisfies ExportedHandler<Env>
