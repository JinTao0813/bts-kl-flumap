# Spec 5. Live map, staging environment and drills

## Problem statement

The public map always shows synthetic counts. The private map reader can return an approved release, but the public Worker has no binding to it and no page state for a real event. Nothing has been deployed beyond the simulation, so nobody has seen the core Worker, the database, the scheduled purge or a failure of any of them run on Cloudflare. Switching straight to live reports would be the first real test.

## Solution

The public site gains a live mode. In live mode the map reads the approved release from the core and shows a clear state when there is nothing to show. The simulation stays available on its own route and is always labelled. A staging copy of all three Workers and the database runs in the owner's personal Cloudflare account. A drill command runs the failure cases and a full purge against staging with fictional records and prints a pass or fail report. Production goes live only after the drill passes.

## User stories

1. As a visitor, I want the map to show approved counts for the real event, so that I can see reporting by section.
2. As a visitor, I want a clear message while reports are still being collected, so that I know counts will appear after review.
3. As a visitor, I want a clear message when a release was retracted, so that I know the counts were taken down on purpose.
4. As a visitor, I want a clear message after the event's data has been deleted, so that I know the collection has ended.
5. As a visitor, I want a clear message when the service is unavailable, so that I do not mistake an outage for zero reports.
6. As a visitor, I want the page to say whether I am looking at real reports or the simulation, so that I never confuse them.
7. As a visitor, I want the simulation on its own address, so that I can still try the tool.
8. As a visitor, I want the live map never to fall back to synthetic counts, so that fake numbers are never shown as real.
9. As a visitor, I want the limits of the data stated beside the live map, so that I do not read a count as my personal risk.
10. As a visitor, I want the live pages uncached, so that a retracted release disappears at once.
11. As a visitor, I want all of these messages in English and Bahasa Malaysia, so that I can read them in my language.
12. As a participant, I want the CSV download disabled for real reports, so that copies of the counts do not outlive a retraction.
13. As the owner, I want live mode switched on by an explicit setting, so that a deploy alone never changes what the public sees.
14. As the owner, I want a staging copy with its own names and database, so that I can test without touching production.
15. As the owner, I want staging to use Turnstile test keys and fictional records only, so that no real data ever enters it.
16. As the owner, I want staging protected from the public, so that nobody mistakes it for the real site.
17. As the owner, I want one command that applies migrations to a chosen environment, so that staging and production get the same schema.
18. As the owner, I want a drill that checks a missing release, so that I know the collecting state appears.
19. As the owner, I want a drill that checks a release with the wrong layout version, so that I know it is refused.
20. As the owner, I want a drill that checks an expired release, so that I know the reader rejects it.
21. As the owner, I want a drill that checks a withdrawal after publishing, so that I know the public map loses the release at once.
22. As the owner, I want a drill that checks the public site with the core unavailable, so that I know the outage state appears.
23. As the owner, I want a purge drill that moves an event past its purge time, runs the scheduled job and confirms every table for that event is empty, so that I know retention works on Cloudflare.
24. As the owner, I want the drill to print each check with pass or fail, so that I can keep the output as a record.
25. As the owner, I want the drill to refuse to run against production, so that it cannot delete real reports.
26. As the owner, I want a written go-live checklist, so that I switch production on in a safe order.
27. As the owner, I want to know how long the database provider keeps point-in-time backups, so that the stated purge date is honest.
28. As the owner, I want errors from the scheduled purge to reach me, so that a failed purge does not go unnoticed.
29. As a developer, I want continuous integration to stay without a deploy step, so that a merge never changes a live environment.

## Implementation decisions

- The public Worker gets a private binding to the existing map reader entry point. It gets no binding to the operator entry point.
- A mode setting on the public Worker has two values, simulation and live. Simulation is the default. No secret changes the mode.
- In live mode the home page loader and the snapshot endpoint call the map reader and pass the result through the existing release adapter. In simulation mode they serve the fixture counts as today.
- The snapshot response carries a state field. The values are simulated, collecting, published, retracted, expired and unavailable. Published carries counts. Every other live state carries none.
- The map reader's return value is extended so the public Worker can tell collecting, retracted and expired apart. It returns the event state and no counts in those cases.
- A reader error, a timeout or a layout mismatch gives the unavailable state. The page never substitutes fixture counts.
- The simulation moves to its own route and keeps its banner. In simulation mode the home page redirects to it. In live mode the home page links to it.
- The CSV download exists only on the simulation route.
- Live pages and the snapshot endpoint send no-store cache headers.
- The live map repeats the short limits statement. It says counts are self-reported, counts below five are hidden, and a count cannot show where anyone was infected.
- Each Worker's configuration gains a staging mode with separate Worker names and a separate D1 database, all carrying a staging suffix. The existing mode flag of the deploy tool selects it. The core keeps no public route in either mode.
- Staging sits behind the same Cloudflare Access application style as the staff console, so only the owner can open it.
- A migrate command applies pending migrations to the database of a chosen mode.
- A drill command takes the staging site address and runs against staging only. It refuses any target whose Worker name lacks the staging suffix. It seeds a fictional event through the seed command, sends reports through the intake endpoints with test keys, and drives review through the operator entry point.
- The purge drill sets the fictional event's close and purge times into the past, triggers the scheduled handler, then asserts that responses, visits, results, releases, holds, audit rows and retired receipts for that event are gone and the event is archived.
- The outage drill is run with the core binding pointed at a stub that throws, using a staging-only setting.
- The scheduled purge reports failures through Worker error logs, and a notification rule on the personal account alerts the owner.
- The pilot document gains the go-live checklist. Its order is drill passes on staging, production database migrated, event seeded as draft, seating verified, intake protection confirmed with real keys, intake switched on, event opened from the console, live mode switched on after the first approved release or earlier to show the collecting state.
- The pilot document records the database provider's backup retention next to the purge time. The consent notice states the later of the two dates as the final deletion date.

## Testing decisions

- A good test asserts on what a visitor would receive. It checks the state field, the presence or absence of counts and the visible message. It does not assert on how the loader is written.
- Request-level tests use the test point from the report form spec with the map reader faked. Cases cover each of the six states, a reader that throws, a layout mismatch, cache headers, and the absence of the CSV link in live mode.
- Model tests follow the existing map tests. A new case asserts that a non-published state never yields counts.
- Core service tests cover the extended map reader return value for collecting, retracted and expired events.
- The drill command has a local variant that runs the same checks against the local simulator, and the verify command runs it. The staging run stays a manual step.
- Prior art is the existing rehearsal and smoke scripts.

## Out of scope

- Custom domains and search engine listing.
- Automatic deploys from continuous integration.
- Load testing.
- Analytics on visitors.
- Cluster or distance analysis between sections.
- A second production region or database replica.

## Further notes

- Depends on the other four specs. This spec is last and its drill is the gate for production intake.
- All Workers, databases, Access applications and secrets for staging and production live only in the owner's personal Cloudflare account. Before any deploy, confirm the deploy tool's active profile is the personal one.
- Deploying staging and production resources is a manual step by the owner or with the owner's explicit approval each time.
