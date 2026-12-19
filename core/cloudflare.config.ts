import { bindings, defineConfig, exports, triggers } from 'cf/config'
export default defineConfig(({ mode }) => {
  const staging = mode === 'staging',
    suffix = staging ? '-staging' : ''
  return {
    worker: {
      name: 'bts-kl-flumap-core' + suffix,
      compatibilityDate: '2026-12-19',
      entrypoint: './src/index.ts',
      workersDev: false,
      previewUrls: false,
      env: {
        DB: bindings.d1({ name: 'bts-kl-flumap-pilot' + suffix }),
        STAGE: bindings.text(staging ? 'staging' : 'production'),
      },
      exports: {
        MapReader: exports.worker(),
        Intake: exports.worker(),
        Operator: exports.worker(),
      },
      triggers: [triggers.scheduled({ schedule: '0 19 * * *' })],
      observability: {
        enabled: true,
        logs: { enabled: true, invocationLogs: false },
        traces: { enabled: false },
      },
    },
  }
})
