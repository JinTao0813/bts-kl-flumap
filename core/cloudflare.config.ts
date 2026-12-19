import { bindings, defineConfig, exports, triggers } from 'cf/config'
// Isolated private pilot. No internet route and no configured web client.
export default defineConfig({
  worker: {
    name: 'bts-kl-flumap-core',
    compatibilityDate: '2026-12-19',
    entrypoint: './src/index.ts',
    workersDev: false,
    previewUrls: false,
    env: { DB: bindings.d1({ name: 'bts-kl-flumap-pilot' }) },
    exports: { MapReader: exports.worker() },
    triggers: [triggers.scheduled({ schedule: '0 19 * * *' })],
    // No automatic request tracing on private data paths.
    observability: { enabled: false, traces: { enabled: false } },
  },
})
