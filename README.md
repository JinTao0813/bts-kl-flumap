# BTS KL FluMap

Explore a fictional set of post-concert test reports at Bukit Jalil, Kuala Lumpur. Pick a concert night and test, search for a section, or use the sortable table. A comparison chart shows only sections with visible counts on both nights. The interface works in English and Bahasa Malaysia.

**Demonstration only.** All counts are synthetic. The seating diagram is provisional. This project has no affiliation with the artists, venue, promoter or health authorities. It accepts no public reports. A section count cannot establish where anyone caught an infection or estimate personal risk.

Live demo: https://bts-kl-flumap.jintaoyap-dev.workers.dev

## Status

The public Worker serves the simulation only. The real pilot did not run for the 12 and 13 December 2026 concerts. Their reporting windows closed before the staging checklist in [pilot.md](docs/pilot.md) could pass. The private core Worker and its D1 database are not deployed. The checklist remains a template for a future event.

## Run locally

Use Node.js 24 and npm. No Cloudflare account, database or API key is needed for development or tests.

```sh
git clone https://github.com/JinTao0813/bts-kl-flumap.git
cd bts-kl-flumap
npm ci
npm run dev
```

Open the local URL printed by Vite. Try section **115**, then change the night or test. Try **201B** to see a split section. The URL accepts `?night=12` and `?night=13`. Section and test choices stay in the page. The map, sortable table, comparison and CSV use the same visible cells.

| Command                                | Result                                                                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run verify`                       | Build both Workers, generate types, check TypeScript, run tests, exercise the compiled web entry point and produce both standalone examples |
| `npm test`                             | Run the map, Threads mock and ephemeral D1 tests                                                                                            |
| `npm run offline`                      | Write the self-contained interactive demo to `dist/bts-kl-flumap.html`                                                                      |
| `npm run rehearsal`                    | Pass fictional records through D1 and render the approved snapshot in `dist/rehearsal.html`                                                 |
| `npm run build` then `npm run preview` | Preview the compiled public Worker locally                                                                                                  |
| `npx cf deploy`                        | Deploy the public Worker only. Run it from the repository root, never from `core/`                                                          |

Build both Workers before running `npm run check` on a fresh checkout. The Vite plugin generates their Cloudflare environment types. The GitHub Actions workflow runs verification with read-only repository permissions and has no deploy step.

## How the two examples differ

The regular demo uses stable fixture counts so every control has something to explore. Its TanStack Start loader and `GET /api/snapshot` both call the same function in [model.ts](src/lib/model.ts). The standalone HTML embeds the fonts and JavaScript and can be opened locally. The event guide link needs internet access.

The [rehearsal](scripts/rehearsal.mjs) exercises the real aggregation logic against a temporary Miniflare D1 database. It makes four fictional two-night reports and a fifth single-night report, freezes intake and checks the release before approval. Only the first night's influenza A count in section 115 qualifies. It verifies that withdrawal removes access to the whole release. The exported page deliberately preserves the **fictional** approved view so you can inspect it. Never export a participant database or an unpublished snapshot.

## Code guide

| Path                                                              | Responsibility                                                                                |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| [src/Explorer.tsx](src/Explorer.tsx)                              | Bilingual filters, lookup, ticket, chart, accessible table and demo CSV                       |
| [src/Arena.tsx](src/Arena.tsx) and [layout.ts](src/lib/layout.ts) | Zoom, pan, section selection and 170 original SVG block paths                                 |
| [shared/policy.ts](shared/policy.ts)                              | Layout identifier and common minimum count                                                    |
| [core/migrations/0001.sql](core/migrations/0001.sql)              | Per-night section allowlist, report relationships and transactional guards                    |
| [core/src/service.ts](core/src/service.ts)                        | Strict eligibility and consent schema, versioned replacement, withdrawal, approval and expiry |
| [core/src/query.ts](core/src/query.ts)                            | Group eligible reports and omit counts below five in SQL                                      |
| [core/src/index.ts](core/src/index.ts)                            | Private read-only RPC and scheduled retention sweep                                           |
| [docs/pilot.md](docs/pilot.md)                                    | Evidence, limitations, remaining work and staging checks                                      |

## Contributing

Run `npm run verify` before opening a pull request. Include the steps needed to reproduce any UI issue, the screen width and the language you used. Use synthetic examples only.

Keep tokens, database exports, ticket screenshots and participant records out of Git, issues and pull requests.
