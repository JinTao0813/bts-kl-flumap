import { WorkerEntrypoint } from 'cloudflare:workers'
import { purge, readPublished } from './service'

// Keep every write method unexported until the operator and consent review.
export class MapReader extends WorkerEntrypoint<Env> {
  async getPublished() {
    return readPublished(this.env.DB)
  }
}
export default {
  async scheduled(_event, env) {
    await purge(env.DB)
  },
} satisfies ExportedHandler<Env>
