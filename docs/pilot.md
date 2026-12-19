# From the demo to a reviewed pilot

## Status on 19 December 2026

The pilot is parked. No real reports were collected for the 12 and 13 December 2026 concerts, and none will be. None of the staging checklist steps below were completed before the reporting windows closed. Only the public simulation Worker is deployed.

The code now supports a future event. Local drills use a separate fictional fixture. Staging and production changes require the owner's approval for each deployment and must use the personal Cloudflare profile. The BTS and drill slugs are blocked from production intake.

## What the map represents

The [organiser's concert page](https://www.livenation.my/event/bts-world-tour-arirang-in-kuala-lumpur-kuala-lumpur-tickets-edp1675786) and [event guide](https://www.livenation.my/bts2026-kl-eventguide) provide event context. The [fan simulator](https://bts-kl-3d.pages.dev/) was a reference for provisional section names in the planning stage. The app uses original geometry. Positions, section splits, floor layout, closures and capacities still require verification for each performance.

The diagram contains 35 lower, 39 middle, 38 upper and 58 floor sections. Search preserves suffixes such as 131A. The IDs 201A and 201B do not imply a selectable 201. In a real pilot an unknown code must never be assigned to the nearest block.

The reporting unit is one eligible receipt per performance, section and positive test category. A participant could appear on both nights or under two categories. Multiple receipts can still belong to one person. Never sum categories to count people. Visible counts depend on attendance, testing and who responded. No attendance denominators are available here. Grey hides zero through four and held sections. Stripes mark sections closed on that night. The minimum of five is a design choice and cannot guarantee anonymity.

Reporting windows are sampling conventions. Each selected night requires confirmation of a positive result inside its window. The form accepts adult self-reports only and records neither an exact test date nor a seat number. A person can submit multiple reports from different networks. The challenge and request limits cannot establish uniqueness.

Do not calculate physical distances or transmission clusters from this drawing. Once per-night layouts are verified, a separate analysis could link neighbouring blocks on the same tier using reviewed boundaries, excluding aisles and stage gaps. Compare thresholds of 10, 15 and 20 visible reports. Describe groups as adjacent sections with higher reporting volume. Never turn withheld cells into zeros.

## Threads feasibility check

The independent script measures how many distinct results a neutral query can discover in at most three pages. It only requests IDs, never follows returned URLs, and discards its in-memory set on exit. It has no path to D1. It does not measure infections or establish that search results cover all posts or replies.

After reviewing [Meta's Threads documentation](https://developers.facebook.com/docs/threads/) and obtaining authorised search access, supply THREADS_TOKEN through a private environment and run `node scripts/run.mjs`. Do not paste tokens into commit history or command arguments. The endpoint and permission behaviour still need a live test. The automated tests use mocked responses only.

## Event setup

Use [events/drill.json](../events/drill.json) to understand the format. Assign a new slug for each event, supply bilingual names and night labels, local dates and inclusive windows, close and purge timestamps with UTC offsets, a source and the date of manual verification. These fields are public. Use only public source references. The production seeder requires a verification date. It cannot check the accuracy of a drawing.

Register new geometry under a unique version in [layout.ts](../src/lib/layout.ts). Check every tier and split code against the organiser's plan for **each** night. Omit closed blocks from that night's section list. An unknown section, wrong tier, duplicate night or unmapped layout fails validation. A draft can be reseeded. Opening locks its configuration.

```sh
npm run migrate -- local
npm run seed -- local events/drill.json
npm run drill:local
```

Local administration uses `.cloudflare/flumap-local` or `LOCAL_D1_DIR`. The drill, preview and tests each create their own temporary database. The seeder prints the tier counts and Malaysian close and purge times for review.

## Worker boundaries and settings

| Directory       | Worker              | Bindings                                                                                       |
| --------------- | ------------------- | ---------------------------------------------------------------------------------------------- |
| Repository root | bts-kl-flumap       | MapReader and Intake when enabled, Turnstile secret, burst limits and WindowLimit              |
| core            | bts-kl-flumap-core  | The only D1 binding, bts-kl-flumap-pilot. No public route, preview URL or workers.dev hostname |
| staff           | bts-kl-flumap-staff | Operator only. Owner access required for every request                                         |

Use `--mode staging` for each staging build and deployment. The configs append `-staging` to all three Worker names and the D1 name. Keep the two databases, secrets and Access applications separate. Run builds from the corresponding directory, using the pinned CLI and the same mode for each step. Confirm the personal account, target names and bindings before every remote operation. CI does no remote work.

| Setting                                              | Where to supply it                                                                                                                                                |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PERSONAL_CF_PROFILE, STAGING_D1_ID, PRODUCTION_D1_ID | Local administration environment. Check the selected D1 UUID against the named personal database before applying migrations                                       |
| TEAM_DOMAIN, OWNER_SUB                               | Staff and staging web config. Use the team hostname without a scheme and the owner's Access subject                                                               |
| STAFF_ORIGIN, STAFF_AUD                              | Staff config. Exact HTTPS origin without trailing slash and the Access application audience                                                                       |
| PUBLIC_ORIGIN, PUBLIC_AUD                            | Web config. Exact HTTPS origin without trailing slash. Public audience is required on staging                                                                     |
| EVENT_SLUG                                           | Production web and staff. Staging is fixed to fictional-drill                                                                                                     |
| OWNER_CONTACT, SITE_KEY                              | Public web settings. Use the owner contact to be published in both notices and the site key for the hostname                                                      |
| TURNSTILE_SECRET                                     | Web Worker secret only. Staging uses Cloudflare's always-pass test secret with the test widget. Use a separate real secret for production                         |
| PILOT_BINDINGS, INTAKE_MODE, MAP_MODE                | Production web config. Bindings and intake default off. Set each to `on` separately. Map defaults to `simulation` and accepts `live`                              |
| WRITE_LIMIT, READ_LIMIT                              | Per client address and action in ten minutes. Defaults are 5 each for submit and replace, 10 each for read and withdraw                                           |
| STAFF_ACCESS, WEB_ACCESS                             | Temporary local environment for the CLI. Use separate short-lived CF_Authorization cookie values from the two signed-in Access applications. Clear them after use |

Supply nonsecret settings to the build process before evaluating each Cloudflare config. Keep credentials out of Git, shell arguments, terminal recordings and CI. Use [Access JWT validation](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/), [Turnstile testing](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) and [server validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) to check configuration. Production verifies hostname and action. Staging accepts only the dummy response shape.

The [Workers rate limit binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) handles one-minute bursts. A private SQLite Durable Object enforces the full sliding ten minutes. It uses a digest of route and address as the identifier, stores timestamps and schedules cleanup after inactivity. The web Worker emits refusal codes for counting. Do not enable request body logging, analytics or tracing for participant requests. Check platform log settings independently.

## Staging drill

1. Use only fictional data. Protect the entire staging web and staff hosts with separate owner-only Cloudflare Access applications. Confirm both reject unauthenticated requests. Configure the test widget and Access settings. Keep staging mode defaults for live view and enabled intake.
2. After approval, provision the staging database, check the UUID, run `npm run migrate -- staging` and deploy the private core before its consumers. Confirm that the core has no external routes. Verify that the scheduled trigger and the owner notification rule are active. Test a failure alert without recording participant information.
3. Set the temporary credentials above. Run the command below with the personal workers.dev subdomain. The drill seeds its own draft through the staff Worker. Use both staging hosts on the same account subdomain.

```sh
npm run drill -- https://bts-kl-flumap-staging.PERSONAL-SUBDOMAIN.workers.dev
```

4. Save the eight PASS lines. Verify collecting, five submissions, frozen preview and publication, layout mismatch, simulated reader outage, withdrawal, expiry and deletion. The drill invokes the daily purge function directly. Check the actual scheduled invocation separately in Cloudflare. Recheck both languages, challenge rendering and the receipt copy and download on a phone.
5. Reruns reset only an archived drill. Wait for the ten-minute limit window before repeating. If interrupted, inspect the fictional state as owner. The staging-only staff endpoint `POST /drill` accepts same-origin form actions `expire` then `purge` for the fictional event. Never point staging at production resources.

## Go-live checklist for a future event

1. Require a passing remote staging drill and a tested purge alert. Confirm owner approval and the personal profile for each deployment.
2. Check the production database UUID and run `npm run migrate -- production`. Deploy the private core and the Access-protected staff console for the new slug.
3. Run `npm run seed -- production path/to/reviewed-event.json`. Confirm draft state and check close, purge and backup dates.
4. Cross-check the printed tier counts, closed blocks and split sections with the source for each night. Correct and reseed before opening.
5. Configure production bindings, contact and real Turnstile credentials with intake off. Check the widget hostname, key pair, action restrictions, limits, origin and no-store headers. Verify refusals. Confirm staff access is owner-only.
6. Switch intake on while the event is still draft. Confirm a protected receipt lookup with a random well-formed dummy receipt returns no data and submit remains closed.
7. Open from the console. Test both languages with no real submission. Share the report route only after these checks.
8. Set map mode to live after the first approved release, or earlier to show collecting. The simulation remains at `/simulation`. Never substitute the demo for unavailable counts.

## Review, removal and retention

Freeze intake, inspect the masked summary and place holds on any disputed night and section. Holds apply to both tests. Preview again after every change. Type the exact slug to publish. A stale revision or an empty release cannot publish. Retract to remove a release, then freeze and review again. A withdrawal removes the report and retracts a published release atomically. New reads lose counts immediately. Old screenshots and downloaded copies cannot be recalled.

Keep receipt management available after closing. A lost receipt cannot be recovered. Staff cannot search individual reports. For a removal request without a receipt, retract the release and arrange an owner-approved early purge of the event. Do not request a ticket, test result or identity document.

At `purgeAt` the map stops showing counts and receipt reads stop. The core runs daily at 19:00 UTC (03:00 MYT). The next run archives the event and removes responses, visits, results, releases, holds, retired digests and audit records. Event metadata, seating and the latest sweep status remain. [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) retains history for 7 days on Free and 30 days on Paid. The bilingual notice allows 30 days after the first scheduled sweep on or after expiry. Bump the consent version for either translation change.

Check the last sweep time and outcome in the console. On failure, investigate the core error, repeat the job under owner control and verify all seven tables before marking deletion complete. Recalculate the backup deadline from actual deletion if delayed. Keep any restored database isolated until expired and withdrawn data have been removed.
