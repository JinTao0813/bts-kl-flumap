# Spec 3. Abuse protection for intake

## Problem statement

Once the report form is public, anyone can script it. A bot could flood one section with fake reports and push its count above the minimum of five. Another site could post to the endpoints from a visitor's browser. Someone could hammer the receipt page to guess receipts. The core service notes that a transport must verify Turnstile before calling it, and no such transport check exists.

## Solution

Every write and every receipt lookup passes four checks in the public Worker before it reaches the core. The request must come from the site's own origin. It must carry a fresh Turnstile token that Cloudflare confirms on the server. It must be within the rate limit for its route. Its body must be small, valid JSON. A request that fails any check is refused and nothing is written. The owner can see how many requests each check refused without storing who sent them.

## User stories

1. As the owner, I want every submit, replace, read and withdraw request to need a verified Turnstile token, so that simple scripts cannot use the endpoints.
2. As the owner, I want the token checked on the server, so that a client cannot skip the check.
3. As the owner, I want the token's hostname and action checked, so that a token solved on another site or another form is refused.
4. As the owner, I want a token accepted once, so that one solved challenge cannot send many reports.
5. As the owner, I want requests from other origins refused, so that another website cannot post on a visitor's behalf.
6. As the owner, I want requests without a JSON content type refused, so that plain HTML forms on other sites cannot reach the endpoints.
7. As the owner, I want a limit on submissions per network address, so that one source cannot flood a section.
8. As the owner, I want a tighter limit on receipt lookups and withdrawals, so that receipt guessing is impractical.
9. As the owner, I want writes refused when the Turnstile service or the rate limiter is unreachable, so that an outage does not open the form to abuse.
10. As the owner, I want oversized bodies refused before parsing, so that the Worker does not spend time on junk.
11. As the owner, I want counts of refused requests per check, so that I can tell whether the form is under attack.
12. As the owner, I want no network address stored in the database, so that reports cannot be tied to a device.
13. As the owner, I want test keys in local and staging environments, so that checks and drills run without solving real challenges.
14. As the owner, I want the Turnstile secret kept as a Worker secret, so that it never enters the repository.
15. As the owner, I want a content security policy on the form pages, so that only the site's own scripts and the Turnstile script run.
16. As a participant, I want the challenge to be invisible or one tap in most cases, so that reporting stays quick.
17. As a participant, I want a clear message when the challenge fails, so that I can retry.
18. As a participant, I want a clear message when I am rate limited, with a time to wait, so that I know it is temporary.
19. As a participant, I want the challenge to work with a keyboard and a screen reader, so that the check does not lock me out.
20. As a participant on a shared network, I want limits generous enough for a household, so that my report is not blocked by a housemate's.
21. As a participant, I want my report untouched when a check fails, so that a failed retry cannot damage what I already sent.
22. As a developer, I want the token verifier and the rate limiter behind small interfaces, so that tests can replace them.

## Implementation decisions

- One guard module in the public Worker wraps the four intake endpoints. It runs the checks in a fixed order. The order is method, origin, content type and body size, rate limit, then Turnstile. The handler runs only when all pass.
- The origin check compares the request's Origin header with the site's configured origin. A missing or different origin is refused. The allowed origin is a setting per environment.
- The body limit is 4 kilobytes.
- The Turnstile widget is rendered on the report page and the receipt page with a distinct action name for submit, replace, read and withdraw. The client sends the token in the request body.
- The server verifies the token with Cloudflare's siteverify endpoint. It requires success, the expected hostname and the expected action. A token is consumed by its first verification.
- The verifier is an interface with one method that takes a token, an action and the client address and returns pass or fail. The production implementation calls siteverify. A fake implementation serves the tests.
- Rate limits use the Workers rate limiting binding, keyed by client address and route. Starting limits are 5 submissions or replacements per 10 minutes and 10 reads or withdrawals per 10 minutes. The limits are settings.
- The limiter is an interface with one method that takes a key and returns allow or deny. A fake implementation serves the tests.
- A verifier error, a limiter error or a timeout is treated as a refusal. The response tells the participant to try again later.
- Refusals use stable error codes. The codes are wrong origin, bad request, rate limited, challenge failed and protection unavailable. The pages show a translated message for each.
- The Worker records a counter per refusal code through the existing observability settings. It logs no token, no receipt, no body and no client address.
- The core Worker is unchanged by this spec. It trusts the public Worker because the intake binding is the only path to it.
- Form pages send a content security policy that allows the site's own scripts and styles, the Turnstile script and frame, and nothing else.
- The site key is a public setting. The secret key is a Worker secret. Local and staging environments use Cloudflare's published test keys.
- The receipt stays a 32-byte random value. The lookup limit plus that size makes guessing impractical.
- The design does not stop one person from sending several honest-looking reports from different networks. The notice and the pilot document state this limit.

## Testing decisions

- A good test sends a full request to an endpoint and asserts on the status, the error code and whether the fake core received a call. It does not assert on the guard's internal steps.
- Request-level tests use the test point introduced by the report form spec, with the core, the verifier and the limiter faked. Cases cover each refusal code, the check order, a reused token, a verifier outage, a limiter outage, and a passing request reaching the core exactly once.
- A test asserts that a refused request never calls the core.
- A test asserts that refusal logs contain no token, receipt or address.
- Prior art is the existing probe test, which already replaces the network call with a fake.

## Out of scope

- Detecting fake reports by content or pattern.
- Device fingerprinting, accounts or phone verification.
- Web application firewall rules and bot management products.
- Protection for the staff console. Cloudflare Access covers it in its own spec.
- Holding suspicious sections out of a release. The staff console spec covers it.

## Further notes

- Depends on the report form spec. Intake must not be switched on in production before this spec ships.
- The implementer should read the current Turnstile and Workers rate limiting documentation before coding. Limits and token rules here describe intent, and the products define the exact behaviour.
- Deploys use only the owner's personal Cloudflare account.
