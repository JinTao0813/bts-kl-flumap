import { bindings, defineConfig, exports } from 'cf/config'
export default defineConfig(({ mode }) => {
  const stage = mode === 'staging',
    local = mode === 'pilot-local',
    test = stage || local
  const suffix = stage ? '-staging' : local ? '-local' : '',
    name = 'bts-kl-flumap' + suffix
  const text = bindings.text
  const active = test || process.env.PILOT_BINDINGS === 'on'
  const writes = Number(process.env.WRITE_LIMIT ?? 5),
    reads = Number(process.env.READ_LIMIT ?? 10)
  return {
    worker: {
      name,
      compatibilityDate: '2026-12-19',
      entrypoint: './src/worker.ts',
      compatibilityFlags: ['nodejs_compat'],
      previewUrls: false,
      exports: { WindowLimit: exports.durableObject({ storage: 'sqlite' }) },
      env: {
        STAGE: text(stage ? 'staging' : local ? 'local' : 'production'),
        MODE: text(process.env.MAP_MODE ?? (test ? 'live' : 'simulation')),
        INTAKE_MODE: text(process.env.INTAKE_MODE ?? (test ? 'on' : 'off')),
        ORIGIN: text(process.env.PUBLIC_ORIGIN ?? (local ? 'http://localhost:5173' : '')),
        EVENT: text(test ? 'fictional-drill' : (process.env.EVENT_SLUG ?? '')),
        OWNER_CONTACT: text(process.env.OWNER_CONTACT ?? (test ? 'demo@example.invalid' : '')),
        SITE_KEY: text(test ? '1x00000000000000000000AA' : (process.env.SITE_KEY ?? '')),
        TEAM_DOMAIN: text(process.env.TEAM_DOMAIN ?? ''),
        ACCESS_AUD: text(process.env.PUBLIC_AUD ?? ''),
        OWNER_SUB: text(process.env.OWNER_SUB ?? ''),
        WRITE_LIMIT: text(String(writes)),
        READ_LIMIT: text(String(reads)),
        WRITE_BURST: bindings.rateLimit({
          namespace: stage ? '8603' : '8601',
          simple: { period: 60, limit: writes },
        }),
        READ_BURST: bindings.rateLimit({
          namespace: stage ? '8604' : '8602',
          simple: { period: 60, limit: reads },
        }),
        WINDOWS: bindings.durableObject({ worker: name, exportName: 'WindowLimit' }),
        ...(active
          ? {
              READER: bindings.worker({
                worker: 'bts-kl-flumap-core' + suffix,
                exportName: 'MapReader',
              }),
              INTAKE: bindings.worker({
                worker: 'bts-kl-flumap-core' + suffix,
                exportName: 'Intake',
              }),
              TURNSTILE_SECRET: bindings.secret(),
            }
          : {}),
      },
      observability: {
        enabled: true,
        redactQueryString: true,
        logs: { enabled: true, invocationLogs: false },
        traces: { enabled: false },
      },
    },
  }
})
