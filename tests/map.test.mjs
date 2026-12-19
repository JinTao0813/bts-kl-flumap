import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blocks, byId, normalize } from '../src/lib/layout.ts'
import { demo, bandFor } from '../src/lib/model.ts'
import { probe } from '../scripts/probe.mjs'

test('registry contains unique blocks, finite coordinates and unambiguous splits', () => {
  assert.equal(blocks.length, 170)
  assert.equal(byId.size, 170)
  assert.deepEqual(
    [0, 1, 2, 3].map((t) => blocks.filter((b) => b.tier === t).length),
    [58, 35, 39, 38],
  )
  for (const b of blocks) {
    assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y))
    assert.match(b.path, /^M[0-9 L.\-]+Z$/)
  }
  assert.equal(normalize(' seksyen 201 b '), '201B')
  assert.ok(!byId.has('201') && byId.has('201B') && byId.has('201A'))
  assert.ok(byId.has('131') && byId.has('131A'))
})
test('only synthetic cells with at least five reports are exposed', () => {
  const snapshot = demo()
  assert.deepEqual(snapshot, demo())
  assert.equal(Object.keys(snapshot).length, 4)
  for (const slice of Object.values(snapshot)) {
    for (const [id, n] of Object.entries(slice)) assert.ok(byId.has(id) && n >= 5)
  }
  assert.deepEqual(
    [0, 4, 5, 9, 10, 14, 15, 19, 20, 60].map(bandFor),
    [0, 0, 1, 1, 2, 2, 3, 3, 4, 4],
  )
})
test('Threads ID-only probe counts each result once without following arbitrary URLs', async () => {
  let pages = 0
  const mock = async (url) => {
    assert.equal(url.origin, 'https://graph.threads.net')
    assert.equal(url.searchParams.get('fields'), 'id')
    assert.ok(!url.href.includes('example-token'))
    pages++
    return Response.json({
      data: [{ id: 'x' }, { id: String(pages) }],
      paging: { next: 'https://example.invalid/', cursors: { after: String(pages) } },
    })
  }
  assert.deepEqual(await probe('example-token', 'example', mock), {
    pages: 3,
    uniquePostIds: 4,
    morePagesAvailable: true,
  })
})
test('Threads probe fails on missing permissions, missing token and wrong data shape', async () => {
  await assert.rejects(probe(''), /THREADS_TOKEN/)
  for (const status of [403, 429])
    await assert.rejects(
      probe('fake', 'test', async () => new Response(null, { status })),
      new RegExp(String(status)),
    )
  await assert.rejects(
    probe('fake', 'test', async () => Response.json({ data: {} })),
    /Unexpected/,
  )
})

import { demoEvent, fromRelease, nightFor, paired } from '../src/lib/model.ts'
test('release adapter distinguishes retractions, empty slices and bad data', () => {
  const c = { night: '2026-12-13', test: 'covid_19', section: '201B', report_count: 6 }
  const release = { event: demoEvent, state: 'published', layout: demoEvent.layout, cells: [c] }
  assert.equal(fromRelease(null), null)
  for (const state of ['collecting', 'retracted', 'expired', 'unavailable'])
    assert.equal(fromRelease({ ...release, state }), null)
  assert.deepEqual(fromRelease(release)['2026-12-12covid'], {})
  assert.deepEqual(fromRelease(release)['2026-12-13covid'], { '201B': 6 })
  assert.throws(() => fromRelease({ ...release, layout: 'old' }))
  assert.throws(() => fromRelease({ ...release, cells: [c, c] }))
  for (const change of [
    { report_count: 4 },
    { report_count: 5.5 },
    { section: '201' },
    { night: '2026-12-14' },
    { test: 'other' },
  ])
    assert.throws(() => fromRelease({ ...release, cells: [{ ...c, ...change }] }))
  const e = structuredClone(demoEvent)
  delete e.nights[1].sections['201B']
  assert.throws(() => fromRelease({ ...release, event: e }))
  assert.equal(nightFor(e, 13), e.nights[1].date)
  e.nights.pop()
  assert.equal(nightFor(e, 13), e.nights[0].date)
  assert.deepEqual(paired(demo(), 'flu', e), [])
})
test('only two visible nights make a comparison', () => {
  const data = { '2026-12-12flu': { 115: 5, 116: 11 }, '2026-12-13flu': { 115: 13, 118: 9 } }
  assert.deepEqual(paired(data, 'flu'), [{ id: '115', first: 5, second: 13 }])
})
