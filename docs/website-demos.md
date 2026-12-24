# Website voice demos

Public calls start paused. Visitors can use the free examples under `/industries` without a microphone or a Retell call. Client phone agents have separate routes and are unaffected by these limits.

## Enable only after a budget is approved

1. Check that the two agent IDs in `src/config.js` and `api/_lib/demoCall.js` belong to published demo agents. Remove live tools, client data, staff destinations, SMS and transfers from those agents. The server rejects a matching phone or chat agent ID in the client directory, the original portal settings or an explicit alert route.
2. Keep the portal's private Blob store, credentials and independent `PORTAL_DATA_KEY` in place. The encrypted `demo-quota` record is global. Missing storage, corrupt records and outages pause new demos.
3. Set `DEMO_RETELL_API_KEY` on the server with a key for a dedicated demo workspace. If a shared balance is deliberately approved, omit the dedicated variable and set `DEMO_USE_SHARED_KEY=1` to use `SECRET_API_KEY_RETELL`. A blank dedicated key stays paused. Never expose a key in browser configuration.
4. Set `DEMO_DAILY_LIMIT` to the approved number of starts per Pacific calendar day. This value is required. Set `DEMO_VISITOR_LIMIT` to a lower visitor allowance if useful. Its default is four starts each day. Both settings accept one to four decimal digits. Zero or malformed values pause demos. **Remove or zero the daily limit to stop new demo calls.** Apply changes to the serving environment.
5. Before making a paid call, run `node --test test/demo-call.test.js test/demo-session.test.js`. The tests use a mock provider. Confirm actual published-agent behavior and timing separately under an approved test budget.

Each session requests a maximum of three minutes, ending after 20 seconds of silence. For example, two starts allow up to six minutes of connected calls. The limits govern attempts and duration. Billing increments, plan fees and optional features can affect charges. A shared balance can still run out and interrupt client calls.

## How reservation works

The server reserves the site, visitor and rolling-window allowances in one conditional write before requesting a token. At most three starts are reserved in any three-minute window, including across midnight. A provider error or timeout keeps the reservation since the request may already have succeeded. The SDK has automatic retries turned off. Failed or rejected requests never return provider diagnostics.

The daily visitor ID is a rotating keyed hash of an IPv4 address or IPv6 /64. All demos share one daily record. Vercel requests use `x-vercel-forwarded-for`. Local Express uses the socket address and ignores forwarded headers, so people behind a proxy can share one visitor allowance. Only same-origin requests for the approved site and local development hosts can request tokens.

- [Retell web call request and agent overrides](https://docs.retellai.com/api-references/create-web-call)
- [Vercel request headers](https://vercel.com/docs/headers/request-headers#x-vercel-forwarded-for)
