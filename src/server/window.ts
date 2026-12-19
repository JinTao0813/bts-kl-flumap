// The native binding handles minute bursts. One private object per hashed
// network + route remembers at most ten timestamps for the sliding window.
export class WindowLimit {
  private state: DurableObjectState
  constructor(state: DurableObjectState) {
    this.state = state
  }
  async fetch(request: Request) {
    const max = Number(request.headers.get('Max'))
    if (!Number.isSafeInteger(max) || max < 1) return new Response(null, { status: 400 })
    return this.state.blockConcurrencyWhile(async () => {
      const now = Date.now()
      const times = ((await this.state.storage.get<number[]>('times')) ?? []).filter(
        (t) => now - t < 600000,
      )
      if (times.length >= max) return new Response(null, { status: 429 })
      await this.state.storage.setAlarm(now + 600000)
      await this.state.storage.put('times', [...times, now])
      return new Response(null, { status: 204 })
    })
  }
  async alarm() {
    await this.state.storage.deleteAll()
  }
}
export async function limit(env: Env, key: string) {
  const write = /^(submit|replace):/.test(key)
  const id = Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))),
    (v) => v.toString(16).padStart(2, '0'),
  ).join('')
  const burst = write ? env.WRITE_BURST : env.READ_BURST
  if (!(await burst.limit({ key: id })).success) return false
  const stub = env.WINDOWS.get(env.WINDOWS.idFromName(id))
  const r = await stub.fetch('https://window.internal/', {
    headers: { Max: write ? env.WRITE_LIMIT : env.READ_LIMIT },
  })
  if (!r.ok && r.status !== 429) throw Error('Limit unavailable')
  return r.ok
}
