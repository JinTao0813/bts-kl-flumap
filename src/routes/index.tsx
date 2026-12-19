import { useState, useEffect } from 'react'
import type { PublicMap } from '../server/snapshot'
import { createFileRoute } from '@tanstack/react-router'
import { pageData } from '../lib/page'
import { nightFor } from '../lib/model'
import { Explorer } from '../Explorer'
import { Status } from '../Status'
export const Route = createFileRoute('/')({
  loader: pageData,
  staleTime: Infinity,
  validateSearch: (q: Record<string, unknown>) => ({
    night: q.night as string | number | undefined,
  }),
  head: ({ loaderData }) => ({
    meta: [
      {
        title:
          loaderData && 'event' in loaderData.map
            ? loaderData.map.event.name.en + ' | FluMap'
            : 'FluMap',
      },
    ],
  }),
  component: Home,
})
function Home() {
  const page = Route.useLoaderData()
  const [map, update] = useState(page.map)
  // Recheck when returning to this tab and while viewing a release. Stale
  // counts must disappear even if the reader fails during a withdrawal.
  useEffect(() => {
    let pending: AbortController | undefined
    const refresh = async () => {
      if (document.hidden || pending) return
      const controller = new AbortController()
      pending = controller
      const timer = setTimeout(() => controller.abort(), 8000)
      try {
        const res = await fetch('/api/snapshot', { cache: 'no-store', signal: controller.signal })
        if (!res.ok) throw Error()
        const next: PublicMap = await res.json()
        if (next.state === 'simulated') {
          window.location.replace('/simulation')
          return
        }
        if (pending === controller) update(next)
      } catch {
        if (pending === controller) update({ state: 'unavailable', open: false })
      } finally {
        clearTimeout(timer)
        pending = undefined
      }
    }
    const interval = setInterval(refresh, 30000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', refresh)
      pending?.abort()
      pending = undefined
    }
  }, [])
  const { night } = Route.useSearch(),
    nav = Route.useNavigate()
  if (!('counts' in map)) return <Status page={{ ...page, map }} />
  return (
    <Explorer
      event={map.event}
      data={map.counts}
      activeNight={nightFor(map.event, night)}
      onNight={(night) => void nav({ search: { night }, resetScroll: false })}
      live
      staging={page.staging}
      manage={page.intake}
    />
  )
}
