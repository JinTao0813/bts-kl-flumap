# BTS KL FluMap

Explore a fictional set of post-concert test reports at Bukit Jalil, Kuala Lumpur. Pick a concert night and test, search for a section, or use the sortable table. A comparison chart shows only sections with visible counts on both nights. The interface works in English and Bahasa Malaysia.

**Demonstration only.** All counts are synthetic. The seating diagram is provisional. This project has no affiliation with the artists, venue, promoter or health authorities. It accepts no public reports. A section count cannot establish where anyone caught an infection or estimate personal risk.

Live demo: https://bts-kl-flumap.jintaoyap-dev.workers.dev

## Status

The public Worker serves the simulation only. The real pilot did not run for the 12 and 13 December 2026 concerts. Their reporting windows closed before the staging checklist in [pilot.md](docs/pilot.md) could pass. The private core Worker and its D1 database are not deployed. The [five pilot specs](docs/specs) now have a local implementation for a future event. The owner console, intake and live map remain gated. See the [operations checklist](docs/pilot.md) before any remote change.

## Run locally

Use Node.js 24 and npm. No Cloudflare account, database or API key is needed for development or tests.

```sh
git clone https://github.com/JinTao0813/bts-kl-flumap.git
cd bts-kl-flumap
npm ci
npm run dev
```

Open the local URL printed by Vite. Try section **115**, then change the night or test. Try **201B** to see a split section. The URL accepts `?night=12` and `?night=13`. Section and test choices stay in the page. The map, sortable table, comparison and CSV use the same visible cells.

## Try the full pilot locally

Run `npm run preview:pilot` instead of the regular dev server. It builds all three Workers, starts a disposable D1 database and inserts four fictional reports. Open these links on the same computer using the exact hostnames below. The browser needs internet access for the Turnstile test widget. The preview supplies a local test identity and simulates verification. Keep the preview on loopback.

1. Open [Report](http://localhost:5173/report). Choose 12 December 2099, section **115** and influenza A. Use fictional data only. Save the receipt after submitting.
2. Open [Review](http://localhost:5174/), freeze intake and preview the counts. You should see five reports for that section and test. Type `fictional-drill` to publish.
3. Visit [the map](http://localhost:5173/), then [manage the receipt](http://localhost:5173/receipt) and withdraw. Reload the map to see the retraction. Open tabs also refresh when visible and every 30 seconds.
4. Stop with Ctrl+C. Restart for a fresh drill.

| Command                                | Result                                                                                                                |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `npm run verify`                       | Build web, core and staff, generate types, check TypeScript, run tests, compile examples and exercise the local drill |
| `npm test`                             | Check map, mocked Threads, protection, staff and D1 behaviour                                                         |
| `npm run test:workers`                 | Exercise the three compiled Workers together in Miniflare, including signed test JWTs, RPC, D1 and rate limits        |
| `npm run drill:local`                  | Run the fictional lifecycle, outage, mismatch, withdrawal and purge checks                                            |
| `npm run offline`                      | Write the standalone demo to `dist/bts-kl-flumap.html`                                                                |
| `npm run rehearsal`                    | Render a reviewed fictional release to `dist/rehearsal.html`                                                          |
| `npm run build` then `npm run preview` | Preview the default simulation Worker                                                                                 |

Build all three Workers before running `npm run check` or `npm run test:workers` on a fresh checkout. CI verifies changes with read-only repository permissions. It never deploys.

## How the two examples differ

The regular demo uses stable fixture counts so every control has something to explore. The Worker provides the same snapshot to the TanStack Start route and `GET /api/snapshot`. The demo lives at `/simulation`. The standalone HTML embeds the fonts and JavaScript and can be opened locally. The event guide link needs internet access.

The [rehearsal](scripts/rehearsal.mjs) exercises the real aggregation logic against a temporary Miniflare D1 database. It makes four fictional two-night reports and a fifth single-night report, freezes intake and checks the release before approval. Only the first night's influenza A count in section 115 qualifies. It verifies that withdrawal removes access to the whole release. The exported page deliberately preserves the **fictional** approved view so you can inspect it. Never export a participant database or an unpublished snapshot.

## Code guide

| Path                                                                                | Responsibility                                                                 |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| [src/Explorer.tsx](src/Explorer.tsx) and [src/Arena.tsx](src/Arena.tsx)             | Bilingual stadium view, per-night availability, comparison and demo CSV        |
| [src/Participant.tsx](src/Participant.tsx) and [shared/notice.ts](shared/notice.ts) | Consent, review, receipt management and withdrawal                             |
| [src/worker.ts](src/worker.ts) and [src/server](src/server)                         | Routing, live snapshots, challenge verification and request limits             |
| [shared/contracts.ts](shared/contracts.ts) and [events](events)                     | Event file format, consent version, report and release schemas                 |
| [core/migrations](core/migrations) and [core/src](core/src)                         | D1 schema, draft seeding, private RPC, revision guards, aggregation and expiry |
| [staff/src](staff/src)                                                              | Owner-only Access checks and review forms                                      |
| [docs/pilot.md](docs/pilot.md)                                                      | Evidence, limitations, settings, staging and go-live checks                    |

## Contributing

Run `npm run verify` before opening a pull request. Include the steps needed to reproduce any UI issue, the screen width and the language you used. Use synthetic examples only.

Keep tokens, database exports, ticket screenshots and participant records out of Git, issues and pull requests.
