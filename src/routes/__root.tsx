import { HeadContent, Scripts, createRootRoute, Outlet } from '@tanstack/react-router'
import css from '../style.css?url'
export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width,initial-scale=1' },
      { title: 'BTS KL FluMap | Simulated section reports' },
      {
        name: 'description',
        content:
          'Explore a fictional dataset on an interactive seating diagram of Bukit Jalil. No real reports are collected.',
      },
    ],
    links: [
      { rel: 'stylesheet', href: css },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
    ],
  }),
  component: () => (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  ),
  notFoundComponent: () => (
    <main>
      <h1>Page unavailable</h1>
      <a href="/">Open the map</a>
    </main>
  ),
})
