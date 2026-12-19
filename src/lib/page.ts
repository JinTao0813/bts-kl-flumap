import { getGlobalStartContext } from '@tanstack/react-start'
import type { PageData } from '../server/snapshot'
export function pageData() {
  const c = getGlobalStartContext() as { page: PageData } | undefined
  if (!c) throw Error('Open a new document to refresh the map')
  return c.page
}
