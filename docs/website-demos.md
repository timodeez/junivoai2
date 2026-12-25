# Website voice demos

Public calls start paused. Visitors can use the free examples under `/industries` without a microphone or a Retell call. Client phone agents have separate routes. Never make a client's receptionist available as a public demo.

## Check the setup without starting a call

1. Run `node --test test/demo-call.test.js test/demo-session.test.js` with an up-to-date checkout. These tests use synthetic calls and storage. The browser must use the v3 SDK from the lockfile. The Node SDK in this repo still targets the retired v2 web-call API, so this one route uses the v3 API directly.
2. Review both demo agents in Retell. Match the IDs in `src/config.js` and `api/_lib/demoCall.js`, check the languages, and publish the reviewed versions. Remove real client data, tools with external effects, staff destinations, SMS, transfers and client webhooks. Publishing another version changes the demo because it uses `latest_published`.
3. Provide `DEMO_RETELL_API_KEY` in the server environment for a dedicated demo workspace. Never put a key into browser configuration. Keep `DEMO_DAILY_LIMIT=0` until the budget is approved.
4. Run `npm run demo:check` with that environment already available to the process. It only reads the latest published version of each eligible agent. It prints the language and publication status. A nonzero exit means at least one agent could not be verified. Check the server credentials, workspace, publication and ID conflicts. No microphone, call token, customer record or quota reservation is involved.
5. Keep the portal's private Blob store, credentials and independent `PORTAL_DATA_KEY` in place. The encrypted `demo-quota` record is global. Missing storage, corrupt records and outages pause new demos.

## Enable only after a budget is approved

Set `DEMO_DAILY_LIMIT` to the approved number of starts per Pacific calendar day. Both languages share it. The per-visitor `DEMO_VISITOR_LIMIT` defaults to four starts per day. Both settings accept one to four decimal digits. Zero or malformed values pause demos. **Remove or zero the daily limit and deploy the change to stop new calls.** Active calls can finish.

For an approved pilot using an existing shared balance, omit `DEMO_RETELL_API_KEY` entirely. A blank value keeps calls paused. Keep the existing `SECRET_API_KEY_RETELL` private and set the following server variables.

```dotenv
DEMO_USE_SHARED_KEY=1
DEMO_DAILY_LIMIT=3
DEMO_VISITOR_LIMIT=1
```

Recheck both published agents with that key before enabling the pilot. A shared balance can run out and interrupt client calls. Three starts allow a maximum of three minutes of connected demo calls per day. Retell billing increments, plan fees and optional features may affect charges.

## Verify the website

Enabled Vercel production builds run a read-only publication check after bundling and print one status per language. Preview and local builds skip it. A provider outage does not block a website rollback. Review those two statuses before testing. The manual `npm run demo:check` exits nonzero if either check fails.

Opening the homepage posts `{ "agent_id": "<selected demo ID>", "check_only": true }` to `/api/create-web-call`. It verifies local configuration only. It never reads the counter, so page views use no storage. Pressing "Try voice demo" or "Check again" posts `"check_only": "limits"` instead, which also reads the current allowances before any microphone prompt. Neither check writes a reservation or contacts Retell. A successful response contains only `{ "available": true }`. A 403 means the host, origin or agent is disallowed. A 429 means an allowance is exhausted, which only the limits check and a real start can report. A 503 means configuration is unavailable, or shared storage for those two. Preview domains are intentionally excluded. A successful check cannot verify the provider, microphone, audio quality or future quota.

**A greeting preview uses one paid start.** It uses the same reservation and one-minute server cap as a conversation. Retell's receive-only mode requests no microphone access. The browser ends the preview after 12 seconds of active playback or when the visitor cancels. To verify the greeting, leave the tab visible until it finishes. The result reflects nonzero remote samples after the browser allowed playback. It cannot verify speaker volume, words, language, caller input or conversational quality. Silence, blocked playback or an agent configured to wait for the caller can leave the result unconfirmed. The browser keeps no recording.

After approval, use the production site to try a call in each language with fictional details. A visitor limit of one requires separate networks or separate days for those checks. Grant microphone access only after starting. Confirm you hear the greeting, the agent responds, the end button releases the microphone and no staff notifications arrive. If autoplay is blocked, retry playback in the same call. Check that cancellation during a prompt never starts a later call.

The browser performs a short local microphone check and stops its tracks before requesting a token. The v3 gateway then opens its own microphone stream. Some browsers can ask again. The call becomes active when remote audio arrives. Audio activity is estimated locally from the agent's output. The gateway adapter does not stream a text transcript. The server requests `basic_attributes_only` retention, a one-minute maximum and a 20-second silence cutoff.

## How reservation works

The server reserves the site, visitor and rolling-window allowances in one conditional write before requesting a token. At most three starts are reserved in any three-minute window, including across midnight. A provider error or timeout keeps the reservation since the request may already have succeeded. The server sends a single v3 creation request with no retries or redirects. Failed or rejected requests never return provider diagnostics.

The daily visitor ID is a rotating keyed hash of an IPv4 address or IPv6 /64. All demos share one daily record. Vercel requests use `x-vercel-forwarded-for`. Local Express uses the socket address and ignores forwarded headers, so people behind a proxy can share one visitor allowance. Only same-origin requests for the approved site and local development hosts can request tokens.

- [Retell web call request and agent overrides](https://docs.retellai.com/api-references/create-web-call)
- [Retell server-created browser calls](https://github.com/RetellAI/retell-client-js-sdk#join-a-web-call-created-on-your-server)
- [Retell agent publication lookup](https://docs.retellai.com/api-references/get-agent)
- [Vercel request headers](https://vercel.com/docs/headers/request-headers#x-vercel-forwarded-for)
