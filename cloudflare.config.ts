import { defineConfig } from 'cf/config'
// Public demo only. Keep the participant database isolated from this Worker.
export default defineConfig({
  worker: {
    name: 'bts-kl-flumap',
    compatibilityDate: '2026-12-19',
    entrypoint: './src/worker.ts',
    compatibilityFlags: ['nodejs_compat'],
    observability: {
      enabled: true,
      redactQueryString: true,
      headSamplingRate: 0.05,
      traces: { enabled: true, headSamplingRate: 0.01 },
    },
  },
})
