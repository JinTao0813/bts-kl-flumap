import { layoutVersion } from '../../shared/policy'
import { createFileRoute } from '@tanstack/react-router'
import { demo } from '../lib/model'
export const Route = createFileRoute('/api/snapshot')({
  server: {
    handlers: {
      GET: () =>
        Response.json(
          { mode: 'simulated', layout: layoutVersion, counts: demo() },
          { headers: { 'Cache-Control': 'no-store' } },
        ),
    },
  },
})
