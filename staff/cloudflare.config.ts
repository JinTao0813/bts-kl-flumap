import { bindings, defineConfig } from 'cf/config'
export default defineConfig(({ mode }) => {
  const stage = mode === 'staging',
    suffix = stage ? '-staging' : '',
    text = bindings.text
  return {
    worker: {
      name: 'bts-kl-flumap-staff' + suffix,
      entrypoint: './src/index.ts',
      compatibilityDate: '2026-12-19',
      previewUrls: false,
      env: {
        STAGE: text(stage ? 'staging' : 'production'),
        ORIGIN: text(process.env.STAFF_ORIGIN ?? ''),
        TEAM_DOMAIN: text(process.env.TEAM_DOMAIN ?? ''),
        ACCESS_AUD: text(process.env.STAFF_AUD ?? ''),
        OWNER_SUB: text(process.env.OWNER_SUB ?? ''),
        EVENT: text(stage ? 'fictional-drill' : (process.env.EVENT_SLUG ?? '')),
        OPERATOR: bindings.worker({
          worker: 'bts-kl-flumap-core' + suffix,
          exportName: 'Operator',
        }),
      },
      observability: {
        enabled: true,
        logs: { enabled: true, invocationLogs: false },
        traces: { enabled: false },
      },
    },
  }
})
