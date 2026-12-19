# Spec 4. Staff console behind Cloudflare Access

## Problem statement

The core service can freeze intake, preview a release, publish it and purge it, but only test code can call those functions. The owner has no way to open intake for an event, look at the counts before they go public, approve a release or take one down. Running database commands by hand against live reports is error prone and leaves no record.

## Solution

A small staff console runs as its own Worker on its own hostname behind Cloudflare Access. Only the owner's identity can reach it. The console shows the event's state and offers the actions that fit that state. The owner opens intake, freezes it, previews the cells that would be released, holds a suspicious section, publishes one exact revision and retracts a release. The console never shows receipts or single responses. Every action is recorded in a short audit log that is deleted with the event.

## User stories

1. As the owner, I want the console reachable only after a Cloudflare Access login, so that nobody else can manage an event.
2. As the owner, I want the console to check the Access token and its audience on every request, so that a request that bypasses Access is refused.
3. As the owner, I want the console on a separate hostname from the public site, so that a mistake on the public site cannot expose staff actions.
4. As the owner, I want to see the event's state, close time, purge time and revision, so that I know where the event stands.
5. As the owner, I want to see the total number of responses and a count per night, so that I can follow intake without seeing any single response.
6. As the owner, I want to open intake for a draft event, so that the form starts accepting reports.
7. As the owner, I want to freeze intake, so that counts stop changing while I review.
8. As the owner, I want to preview the release after freezing, so that I see exactly the cells the public would see.
9. As the owner, I want the preview to show only cells at or above the minimum, so that I never see small counts.
10. As the owner, I want to see how many cells are withheld per night without their counts, so that I understand coverage.
11. As the owner, I want to hold a night and section pair out of the release, so that an implausible spike is not published.
12. As the owner, I want to remove a hold, so that I can restore a section after a second look.
13. As the owner, I want to publish the exact revision I previewed, so that a change after my review cannot slip in.
14. As the owner, I want publishing to fail with a clear message when the revision is stale, so that I know to preview again.
15. As the owner, I want publishing to fail when no cell qualifies, so that I do not publish an empty release.
16. As the owner, I want to type the event slug to confirm publishing, so that I do not publish by accident.
17. As the owner, I want to retract a published release, so that I can take the counts down at once.
18. As the owner, I want a release that a withdrawal retracted to return to review, so that I can approve the new revision.
19. As the owner, I want to see the next scheduled purge and the result of the last one, so that I can confirm retention works.
20. As the owner, I want an audit log of actions with time, action, revision and my Access identity, so that I can reconstruct what happened.
21. As the owner, I want the audit log deleted when the event is purged, so that nothing outlives the retention period.
22. As the owner, I want every action to be a POST with an origin check, so that a link in an email cannot trigger one.
23. As the owner, I want the console usable on a phone, so that I can retract a release away from my desk.
24. As a participant, I want staff unable to see or search for my receipt or my single response, so that my report stays private from the operator.
25. As a participant, I want my withdrawal to invalidate any review in progress, so that a release never includes my removed report.
26. As a visitor, I want a release to appear only after a deliberate approval, so that I can trust that someone reviewed the counts.
27. As a developer, I want the staff actions on a separate core entry point, so that the public Worker cannot call them.

## Implementation decisions

- A third Worker, the staff Worker, serves the console. It has its own hostname. A Cloudflare Access application protects that hostname with a policy that allows only the owner.
- The staff Worker validates the Access token on every request. It checks the signature against the team's published keys, the audience tag and the expiry. The team domain and the audience tag are settings. A request without a valid token gets a 403 response and no detail.
- The core Worker gains a private operator entry point. Its methods are summary, open, freeze, preview, hold, release hold, publish, retract and audit. It is bound only to the staff Worker. The public Worker has no binding to it.
- The event state changes allowed from the console are draft to open, open to frozen, frozen to published, published to retracted, and retracted to frozen. The existing publish guard on state and revision stays. A withdrawal keeps moving a published event to retracted.
- A new holds table stores event, night and section. The release query excludes held pairs. Adding or removing a hold increases the event revision, so an earlier preview becomes stale.
- The existing response status column is left as it is. Holds apply to a night and section pair because staff never see a single response.
- Summary returns the event fields, the total response count, a count of responses per night, the number of withheld cells per night, the list of holds and the last purge result. Per-night response totals are shown only when they are at or above the minimum.
- A new audit table stores event, time, action, revision and the Access subject identifier. It stores no email address and no request detail. Each operator method writes its audit row in the same batch as its change. The purge deletes audit rows for expired events.
- The purge records its last run time and outcome on a small status row that summary reads.
- Publish takes the revision the owner previewed and the typed event slug. The service recomputes the payload, as it does today.
- All console actions are POST requests. The staff Worker checks the Origin header against its own hostname.
- The console is a few server-rendered pages with plain forms. It reuses the site's colours and fonts and needs no client-side state library.
- The staff Worker has observability enabled for errors only and logs no response data.

## Testing decisions

- A good test calls an operator method or sends a request to the staff Worker and asserts on the returned state, on what the map reader can then see, or on the audit log. It does not assert on statement text.
- Core service tests follow the existing core tests against an ephemeral local D1 database. New cases cover each allowed state change, each refused state change, a hold removing a cell from the preview, a hold making an earlier preview stale, retracted to frozen to published again, audit rows per action, and audit rows removed by the purge.
- Existing cases for stale approvals and concurrent withdrawals stay and gain a variant that goes through the operator methods.
- Request-level tests exercise the staff Worker with the core faked and the Access token verifier faked. Cases cover a missing token, a wrong audience, an expired token, a wrong origin, a GET to an action and a valid request.
- The rehearsal goes through the operator methods so the verify command covers open, freeze, preview, publish and retract on fictional records.

## Out of scope

- More than one staff role, or separate reviewer and approver accounts. The owner is the only operator.
- Viewing, searching, editing or deleting a single response from the console. Removal without a receipt is handled by retracting and purging early.
- Editing an event's nights or sections after it leaves draft.
- Email or chat notifications.
- Exporting responses.

## Further notes

- Depends on the event setup and verified seating spec. It can be built in parallel with the report form.
- The implementer should read the current Cloudflare Access documentation on validating tokens in a Worker before coding.
- The Access application, the staff Worker and its hostname live only in the owner's personal Cloudflare account.
