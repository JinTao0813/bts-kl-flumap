# Spec 2. Participant report form, consent notice and receipts

## Problem statement

FluMap has no way to receive a report. The core service can store, replace and withdraw a response, but no write method is exposed and no page exists for a participant. A concert attendee who tested positive cannot add their section, and cannot later change or remove what they sent.

## Solution

The public site gains a report page and a receipt page. A participant reads a short disclaimer and consent notice, confirms three statements, picks the nights they attended, their section and their positive test categories, and submits. The site shows a receipt code once. With that code the participant can view, replace or withdraw their report on the receipt page. The public Worker passes these requests to the private core Worker over a private binding. The core still has no internet route.

The owner has decided that this side project will not get a review by a legal adviser. A plain disclaimer and a versioned consent notice take its place.

## User stories

1. As a participant, I want to read what is collected before I start, so that I can decide whether to take part.
2. As a participant, I want the notice to say that only night, section and test category are stored, so that I know my seat, name and contact details are never asked for.
3. As a participant, I want the notice to say when all reports are deleted, so that I know how long my report is kept.
4. As a participant, I want the notice to say that counts below five are hidden and that this cannot guarantee anonymity, so that I understand the limit of the protection.
5. As a participant, I want the notice to say the site gives no medical advice and cannot show where anyone caught an infection, so that I do not misread the map.
6. As a participant, I want the notice to say the project is unofficial and run by one person, so that I know who is responsible.
7. As a participant, I want a contact address for the owner, so that I can ask a question or request removal without my receipt.
8. As a participant, I want to confirm that I am an adult, that I am reporting for myself and that I consent, so that my agreement is explicit.
9. As a participant, I want the form in English and Bahasa Malaysia, so that I can use my preferred language.
10. As a participant, I want to choose one or both nights, so that I can report each night I attended.
11. As a participant, I want to find my section by typing its code, so that I do not need to locate it on the map.
12. As a participant, I want to pick my section on the map as an alternative, so that I can use the drawing when I do not remember the code.
13. As a participant, I want a section that is closed on my night to be unavailable, so that I cannot report an impossible section.
14. As a participant, I want to confirm my positive test fell inside the reporting window for that night without giving the test date, so that less detail about me is stored.
15. As a participant, I want to select influenza A, COVID-19 or both for each night, so that my report matches my results.
16. As a participant, I want a review step before submitting, so that I can catch a mistake.
17. As a participant, I want a receipt code after submitting, so that I can change or remove my report later.
18. As a participant, I want to copy the receipt or download it as a text file, so that I can keep it safely.
19. As a participant, I want a clear warning that the receipt is shown once and cannot be recovered, so that I save it.
20. As a participant, I want to paste my receipt on the receipt page and see my current report, so that I can check what is stored.
21. As a participant, I want to replace my report, so that I can fix a wrong section or add a night.
22. As a participant, I want to withdraw my report with one confirmation, so that my data is removed immediately.
23. As a participant, I want withdrawal to work after intake closes, so that I can leave at any time before the purge.
24. As a participant, I want a clear message when intake is closed, so that I know why I cannot submit.
25. As a participant, I want a clear message when my edit is out of date, so that I can reload and try again.
26. As a participant, I want the form to work with a keyboard and a screen reader, so that I can take part without a mouse.
27. As a participant, I want the form to work on a phone, so that I can report from the device I have.
28. As a visitor, I want the map page to link to the report page only while intake is open, so that I am not sent to a closed form.
29. As the owner, I want intake switched on by an explicit setting per environment, so that a deploy alone never starts collection.
30. As the owner, I want the receipt kept out of URLs, cookies and browser storage, so that it does not leak through logs or shared devices.
31. As the owner, I want unknown fields rejected, so that nobody can store free text, a seat or a name.
32. As the owner, I want the consent notice versioned and its version stored with each response, so that I know which text a participant agreed to.

## Implementation decisions

- The core Worker gains a private intake entry point with four methods. They are submit, read, replace and withdraw. Submit creates the receipt inside the core and returns it with the response version. Read returns the visits and version for a receipt. The entry point is bound only to the public web Worker. The core keeps no internet route, no workers.dev address and no preview address.
- The existing read-only map reader entry point is unchanged.
- The public web Worker gains a report page, a receipt page and JSON endpoints for submit, read, replace and withdraw. All four endpoints accept POST only. The receipt travels only in the request body.
- The receipt is shown once on the confirmation screen. The page offers copy and a text file download. The site never writes the receipt to a cookie, local storage, session storage or the address bar.
- The consent notice is a versioned text module in both languages. The report schema accepts only the current consent version. A change to the notice text needs a new version string.
- The notice states what is stored, what is never asked for, the minimum count of five and its limit, the close and purge times from the event, how withdrawal works, that the receipt cannot be recovered, that the site is unofficial, that it gives no medical advice, and the owner's contact address. The contact address is a setting and is not committed to the repository.
- The three confirmations stay as required true values in the schema. The in-window confirmation stays a per-night field with no date.
- The section picker reads the per-night allowlist from the event description. It rejects an unknown code and never suggests the nearest block.
- The service returns typed failures for closed intake, stale version, retired receipt, unknown section and invalid input. The endpoints map them to stable error codes. The pages show a translated message for each code.
- Read and withdraw answer an unknown receipt and a withdrawn receipt in the same way. Read returns an empty result. Withdraw reports success.
- A new read function in the core service returns only the visits and version for the given receipt digest.
- An intake setting on the public Worker has two values, off and on. Off is the default. When it is off the pages show the simulation notice and the endpoints refuse every request.
- Form and receipt responses send no-store cache headers. The public Worker does not log request bodies.
- The pages reuse the existing visual language. The ticket stub shows the chosen section during review.

## Testing decisions

- A good test sends a request the way a browser would, or calls a public service function, and asserts on the response or on what a later read returns. It does not inspect component internals.
- Core service tests follow the existing core tests against an ephemeral local D1 database. New cases cover submit returning a usable receipt, read returning only that receipt's visits, read after withdrawal, and each typed failure.
- Request-level tests exercise the web Worker's endpoints with the core entry point replaced by a fake. This is the one new test point across the five specs. Cases cover intake off, wrong method, unknown fields, each error code, and the absence of the receipt from every response header and URL.
- A test asserts that both language versions of the notice exist for the current consent version.
- The rehearsal gains a pass through the intake entry point so the verify command covers submit, replace and withdraw end to end on fictional records.

## Out of scope

- Review by a legal adviser. The owner has decided against it for this project.
- Turnstile, origin checks and rate limits. They have their own spec and must ship before intake is switched on.
- Accounts, email addresses, login or receipt recovery.
- Reports made on behalf of another person, and reports from minors.
- Negative results, symptoms, test dates, seat rows or any free text.
- The staff console and the live map.

## Further notes

- Depends on the event setup and verified seating spec.
- Intake must stay off in production until the abuse protection spec and the staging drills spec are done.
- Health information is sensitive personal data under Malaysia's Personal Data Protection Act 2010. The design keeps collection to the minimum and gives every participant a way to withdraw. The owner accepts the remaining risk of running without a legal review.
- Deploys use only the owner's personal Cloudflare account.
