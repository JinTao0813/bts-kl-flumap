// Run only on a developer machine with an authorised Threads access token.
// Search for a neutral event term. This measures discoverability, never illness.
// Request IDs only. Deduplicate within this run and discard them on exit.
export async function probe(token, query = 'BTS Kuala Lumpur', request = fetch) {
  if (!token) throw Error('Provide THREADS_TOKEN in the environment.')
  const seen = new Set()
  let after,
    pages = 0
  do {
    const url = new URL('https://graph.threads.net/keyword_search')
    url.search = new URLSearchParams({ q: query, search_type: 'RECENT', fields: 'id', limit: '50' })
    if (after) url.searchParams.set('after', after)
    const res = await request(url, {
      headers: { Authorization: 'Bearer ' + token },
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    })
    if (!res.ok)
      throw Error('Threads returned HTTP ' + res.status + '. Check access and rate limits.')
    const { data, paging } = await res.json()
    if (!Array.isArray(data)) throw Error('Unexpected response')
    for (const item of data) if (item.id) seen.add(item.id)
    pages++
    // Only copy the cursor. Never follow a returned URL containing credentials.
    after = paging?.next && paging?.cursors?.after
  } while (after && pages < 3)
  return { pages, uniquePostIds: seen.size, morePagesAvailable: Boolean(after) }
}
