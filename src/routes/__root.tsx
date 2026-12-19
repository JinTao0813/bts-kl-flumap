import { HeadContent, Scripts, createRootRoute, Outlet } from '@tanstack/react-router'
import css from '../style.css?url'
export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width,initial-scale=1' },
      { title: 'FluMap' },
      {
        name: 'description',
        content: 'Explore section-level reports with FluMap.',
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
