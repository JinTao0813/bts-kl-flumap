# From the demo to a reviewed pilot

## Status on 19 December 2026

The pilot is parked. No real reports were collected for the 12 and 13 December 2026 concerts, and none will be. None of the staging checklist steps below were completed before the reporting windows closed. Only the public simulation Worker is deployed.

To reuse this plan for another event, first replace these inputs: the performance dates, the reporting windows, the verified per-night section layout and the venue. Then start the adviser review in step 4 at least six weeks before the first performance. Work through steps 2 to 7 in order.

## What the map represents

The [organiser's concert page](https://www.livenation.my/event/bts-world-tour-arirang-in-kuala-lumpur-kuala-lumpur-tickets-edp1675786) and [event guide](https://www.livenation.my/bts2026-kl-eventguide) provide event context. The [fan simulator](https://bts-kl-3d.pages.dev/) was a reference for provisional section names in the planning stage. The app uses original geometry. Positions, section splits, floor layout, closures and capacities still require verification for each performance.

The diagram contains 35 lower, 39 middle, 38 upper and 58 floor sections. Search preserves suffixes such as 131A. The IDs 201A and 201B do not imply a selectable 201. In a real pilot an unknown code must never be assigned to the nearest block.

A proposed reporting unit is one eligible receipt per performance, section and positive test category. A participant could appear on both nights or under two categories. Multiple receipts can still belong to one person. Never sum categories to count people. Visible counts depend on attendance, testing and who responded. No attendance denominators are available here. Grey combines zero through four. The minimum of five is a design choice and cannot guarantee anonymity.

The provisional reporting windows are 13–19 December 2026 for night one and 14–20 December for night two, inclusive in Asia/Kuala_Lumpur. These are sampling conventions. An eventual form should ask for an in-window confirmation without recording exact test dates. The code accepts only fictional confirmations in local tests. Any retrospective collection would need to disclose timing and recall bias.

Do not calculate physical distances or transmission clusters from this drawing. Once per-night layouts are verified, a separate analysis could link neighbouring blocks on the same tier using reviewed boundaries, excluding aisles and stage gaps. Compare thresholds of 10, 15 and 20 visible reports. Describe groups as adjacent sections with higher reporting volume. Never turn withheld cells into zeros.

## Threads feasibility check

The independent script measures how many distinct results a neutral query can discover in at most three pages. It only requests IDs, never follows returned URLs, and discards its in-memory set on exit. It has no path to D1. It does not measure infections or establish that search results cover all posts or replies.

After reviewing [Meta's Threads documentation](https://developers.facebook.com/docs/threads/) and obtaining authorised search access, supply THREADS_TOKEN through a private environment and run `node scripts/run.mjs`. Do not paste tokens into commit history or command arguments. The endpoint and permission behaviour still need a live test. The automated tests use mocked responses only.

## Staging checklist

1. Review the separate web and core Cloudflare configs. Both use cf/config and the Cloudflare Vite plugin. The web Worker serves fixtures and has no database binding. The core has no public route, workers.dev URL or preview URL. No remote resources are needed for the rehearsal.
2. Use a separate staging account or resource names. Provision staging D1, apply the migration, seed a draft event with fixed UTC close and purge times, then load a verified per-night section allowlist. The local rehearsal intentionally seeds only two sections. Do not seed production from it.
3. Bind only the private MapReader entry point to a staging consumer. Test a missing release, bad layout, expired release, withdrawal and unavailable service. Show an explicit offline or unpublished state for each applicable failure. Keep demonstration routes separate. Disable caching on release JSON and HTML.
4. Implement the participant and management forms before enabling any writes. Review adult eligibility, consent notices, controller contact, retention, cross-border processing and participant removal with a qualified local adviser. Add server-side Turnstile checks, origin checks, request limits and protected receipt handling. Keep exact seats, rows, names, social handles and free text out of the schema.
5. A receipt is a random 32-byte bearer secret encoded in hexadecimal. Only its event-scoped digest is stored. A withdrawal removes the response, results and visits immediately. A retired digest prevents late retries until the next scheduled cleanup after closure or freeze. Verify retention and provider backup expiry independently.
6. Add a staff interface protected by Cloudflare Access with server-side token and audience validation, review holds, minimal audit records, explicit retraction and separate write capabilities. Review and approve a frozen revision only once. Test stale approvals and concurrent withdrawals before launch.
7. Rehearse an outage and purge. The private Worker schedules cleanup at 19:00 UTC, or 03:00 Malaysia time the next day. Watch for errors and verify expired tables are empty. The reader rejects expired releases independently. Disable exports for real reports and plan how to handle already shared copies.

Until these steps pass, keep the public app in simulation mode. No secret changes that mode automatically.
