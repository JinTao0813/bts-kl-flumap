# Spec 1. Event setup and verified per-night seating

## Problem statement

FluMap can only describe one event. The core service hardcodes the event slug and the two December 2026 nights. The seating layout is one provisional drawing shared by both nights. The local rehearsal seeds only two sections. The owner cannot prepare a real collection for a future concert without editing code, and nobody has checked the drawn sections against the real seating plan for each night.

## Solution

An event becomes data. The owner describes an event in one reviewed event file that holds the slug, display names, nights, reporting windows, close time, purge time and layout version. A seed command loads that file into a draft event and writes the section allowlist for each night. The core service takes the event from its caller and checks nights and sections against the stored allowlist. The map draws the layout version named by the event and shows a section that is closed on a night as closed.

## User stories

1. As the owner, I want to describe an event in one file, so that I can prepare a new concert without changing service code.
2. As the owner, I want each night to have its own reporting window, so that the form can ask for an in-window confirmation per night.
3. As the owner, I want each night to have its own section allowlist, so that a section closed on one night cannot receive reports for that night.
4. As the owner, I want the seed command to refuse an event that is not in draft state, so that I cannot overwrite an event that is collecting reports.
5. As the owner, I want the seed command to fail when an allowlisted section is missing from the drawn layout, so that every reportable section can be shown on the map.
6. As the owner, I want the seed command to fail when the close time is not before the purge time, so that retention is always defined.
7. As the owner, I want the seed command to print a summary of nights, section counts per tier and times in Malaysia time, so that I can review it before opening intake.
8. As the owner, I want a layout version to identify one reviewed drawing, so that a release made for one drawing is never shown on another.
9. As the owner, I want to record where each layout was verified from, so that I can explain the source of the section list later.
10. As a participant, I want my section code checked against the real list for my night, so that a typing mistake is rejected and not silently moved to another block.
11. As a participant, I want split sections such as 201A and 201B kept distinct, so that my report lands on the right block.
12. As a visitor, I want a closed section drawn differently from a withheld count, so that I do not read a closure as hidden reports.
13. As a visitor, I want the page title, venue and dates to come from the event, so that the map matches the concert it describes.
14. As a visitor, I want the simulation demo to keep working with its fixture event, so that I can explore the tool when no real event is live.
15. As a developer, I want the service functions to accept an event slug, so that tests can run two events in one database.
16. As a developer, I want the receipt digest to stay scoped to the event, so that a receipt for one event is useless for another.
17. As a developer, I want the existing rehearsal to keep passing with a fixture event file, so that the checks still prove the release rules.
18. As a developer, I want the night values validated against the stored event nights, so that no date list lives in code.

## Implementation decisions

- Add an event nights table through a new migration. Each row holds the event, the night date, the reporting window start and end, and display labels in English and Bahasa Malaysia. The events table gains display fields for the event name and venue.
- The sections table stays the single allowlist for a night and section pair. The section format check in the report schema stays as a first filter. The allowlist is the authority.
- The report schema stops listing nights as a fixed set. The service rejects a visit whose night is not in the event nights table and whose section is not allowlisted for that night. The existing foreign key keeps this true at the database level.
- Every service function takes the event slug as an argument. The module level slug constant is removed. The receipt digest keeps using the slug as its scope.
- The test categories stay influenza A and COVID-19.
- An event file is the reviewed input. It holds the slug, names, venue, layout version, nights with windows, close time, purge time, the per-night section list with tiers, and a note of the verification source and date. Times are written with an explicit offset and stored as UTC seconds.
- A seed command reads an event file and writes the event in draft state, its nights and its sections in one batch. It refuses to run when the event exists in any state other than draft. It takes the target database from the caller so the same command serves local, staging and production.
- The layout module exports drawings keyed by layout version. Each drawing lists its blocks. The current provisional drawing stays as the fixture layout for the simulation.
- The seed command checks that every allowlisted section exists in the drawing for the event's layout version. A drawn block with no allowlist row for a night is closed for that night.
- The web model receives the event description with the snapshot. It maps release cells by the event's nights and no longer assumes days 12 and 13. The night control, the comparison view and the URL night parameter work from the event's night list.
- The comparison view applies only when the event has exactly two nights. With one night it is hidden.
- The shared policy module keeps the minimum count of five.

## Testing decisions

- A good test here calls the public service functions or the pure model functions and asserts on what they return or on the release a reader can see. It does not assert on private helpers or statement text.
- Core service tests run against an ephemeral local D1 database, following the existing core tests. New cases cover two events in one database, a night outside the event, a section allowlisted on one night and not the other, and a receipt from one event used against another.
- Seed command tests run against the same ephemeral database. Cases cover a valid file, a non-draft event, a section missing from the drawing, and a close time after the purge time.
- Model tests follow the existing map tests. Cases cover a one-night event, a two-night event, a closed section and a release whose layout version differs from the event's.
- The rehearsal keeps running in the verify command with a fixture event file.

## Out of scope

- Collecting reports for the December 2026 concerts.
- The participant form, abuse protection, staff console and live map. Each has its own spec.
- Drawing a new venue. This spec makes a new drawing possible and does not include one.
- Distance or cluster analysis between sections.
- Attendance capacities per section.

## Further notes

- This spec comes first. The other four specs assume an event is data.
- The owner verifies a layout by hand from the organiser's published seating plan. The event file records the source. No automated scraping.
- Deploys and database commands use only the owner's personal Cloudflare account.
