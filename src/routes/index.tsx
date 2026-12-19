import { createFileRoute } from '@tanstack/react-router'
import { demo } from '../lib/model'
import { Explorer } from '../Explorer'
export const Route = createFileRoute('/')({
  validateSearch: (q: Record<string, unknown>) => ({
    night:
      q.night === 13 || q.night === '13'
        ? (13 as const)
        : q.night === 12 || q.night === '12'
          ? (12 as const)
          : undefined,
  }),
  loader: () => demo(),
  component: Home,
})
function Home() {
  // Only the performance date goes in the URL. Keep section and test filters local.
  const { night } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <Explorer
      data={Route.useLoaderData()}
      activeNight={night}
      onNight={(day) => void navigate({ search: { night: day }, resetScroll: false })}
    />
  )
}
