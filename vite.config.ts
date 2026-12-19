import { defineConfig } from 'vite'
import { cloudflare } from '@cloudflare/vite-plugin'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [
    cloudflare({ inspectorPort: false, viteEnvironment: { name: 'ssr' } }),
    tanstackStart(),
    react(),
  ],
})
