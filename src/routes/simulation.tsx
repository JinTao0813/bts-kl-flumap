import { createFileRoute } from '@tanstack/react-router'
import { demo, demoEvent, nightFor } from '../lib/model'
import { Explorer } from '../Explorer'
export const Route = createFileRoute('/simulation')({
  loader: () => demo(),
  validateSearch: (q: Record<string, unknown>) => ({
    night: q.night as string | number | undefined,
  }),
  head: () => ({ meta: [{ title: 'BTS KL FluMap | Simulated section reports' }] }),
  component: Simulation,
})
function Simulation() {
  const { night } = Route.useSearch(),
    nav = Route.useNavigate()
  return (
    <Explorer
      data={Route.useLoaderData()}
      activeNight={nightFor(demoEvent, night)}
      onNight={(night) => void nav({ search: { night }, resetScroll: false })}
    />
  )
}
