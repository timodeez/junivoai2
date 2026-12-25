# Retell config checklist: SkinPress receptionist

This is the dashboard and account work from `PLAN.md` that code can't do, plus the setup for the staff-alert webhook in this repo. The step numbers match the plan. Tick items off as you go.

The exports in `retell\` are copies. Change the agents in the Retell dashboard, export them again, then re-run the graph check (step 20).

## 0. Before anything goes live (plan A)

- [ ] **10DLC:** register the brand and campaign if texts will come from SkinPress's own number. The legal name and EIN must match IRS records. Until then, test with Retell's pre-approved pool and ask Retell whether a preset template can carry the Boulevard URL.
- [ ] **Clone the Korean agent** for phone use. Leave `agent_05f11e21300b9eed83d7b4a89e` alone: it's the website demo in `api/create-web-call.js`.
- [ ] **Copy the real agent ids** from the dashboard (both exports have `agent_id: ""`):
  - EN: `________________`
  - KR phone clone: `________________`
- [ ] **Sign Retell's BAA.** Decide what happens to the `api.chat-dash.com` webhook: keep it (with its own BAA), or remove it. Retell allows one `webhook_url` per agent.
- [ ] **Counsel:** CA recording notice wording, HIPAA covered-entity status, TCPA wording for the single requested text, and the SMS sections of the website's Privacy Policy and Terms (see "Website legal text" below).

## 1. EN agent (v15) (plan B)

- [ ] **6. Opener:** change the Welcome node (`start-node-1765966356044`) to `static_text` with the literal CA recording notice plus "press 2 for Korean". Keep node `…888612` (the "Korean support didn't connect" fallback).
- [ ] **7. Press 2:** use one rule, either press 2 only or press 2 or a spoken request (the owner decides). Ask Retell for a keypress-based transition.
- [ ] **8. Knowledge base:** add the skinpressmedspa.com pages and a hand-written FAQ (hours, parking, consult-only services, deposit and cancellation fees, card-on-file rule). Remove `get_faq_answer`, `send_sms`, `check_availability`, `book_appointment` and `end_call` from the prompts; the agent has `tools: []`.
- [ ] **9. Booking path:** Inquiry "wants to book" → confirm number (`…757665`) → ask for consent to text → SMS. On SMS failure, offer a phone callback (capture node). Delete the empty SMS node `…491779`. Replace or remove `{{BOOKING_LINK}}`. Delete or wire up the unused components "Component L1" and "Component L2".
- [ ] **10. Capture node:** collect name, callback number, service, and preferred day and time window. **No symptoms or medications.** Route here for escalations, failed or declined texts, complaints, after hours, and reschedule or cancel.
- [ ] **11. Endings:** add edges from `…256966` to End Call for emergencies (say 911, then end), spam (one polite line, then end) and goodbye.
- [ ] **12. Settings:** lower `interruption_sensitivity` (it's `1` now; per-node if Retell allows it, otherwise agent-wide); set `max_call_duration_ms` to 600000–900000; set silence hang-up to 30000 ms; turn off natural filler words; remove the "nervous / gen-z" style lines; pick `pii_config` categories; add `boosted_keywords`: SkinPress, Artesia, Botox, Juvederm, Hydrafacial, and the laser names.
- [ ] **13. Post-call analysis fields:** add the fields in the table below.

## 2. KR phone clone (plan C)

- [ ] **14.** Remove the fake booking (`check_availability`, `book_appointment`, "you're all set"), the billing-department transfer, and the `[Standard Fee]` and `[Service A/B/C]` placeholders.
- [ ] **15.** Add the same SMS node, capture node, KB, and a literal Korean recording notice. Fix the `proceed` edge that has no destination (`edge-1767692374142-uwcgivx90`), the `@hanmailnet` keyword typo, and the missing DTMF timeout.
- [ ] **16.** Copy EN's guardrails (KR has `guardrail_config: null`). Set storage to match EN (KR stores `everything`). Set the call and silence caps.
- [ ] **13.** Add the same post-call analysis fields as EN.
- [ ] **17. Swap settings:** EN→KR uses `only_source_agent` / `only_destination_agent`; KR→EN uses `both_agents`. Make them match, so each call sends one alert. Point both swaps at the **published** versions; both are pinned to version 1.

## Post-call analysis fields (step 13)

Add these to **both** agents, with exactly these names. The webhook reads only these fields and ignores everything else, including the transcript and the call summary.

| Name | Type | Description to give Retell |
|---|---|---|
| `caller_name` | text | Caller's name as they gave it. Empty if not given. |
| `callback_number` | text | Only the complete number the caller gave and confirmed after corrections. Leave empty on refusal, withdrawal or an unconfirmed number. Never use caller ID. |
| `callback_confirmed` | boolean | For new clients, true only when the caller still consents to a callback and explicitly confirms the latest full number. Older agents without this field cannot display a callback number in the new desk. |
| `language` | selector: `en`, `ko` | Language the call mostly took place in. |
| `intent` | selector: `new_booking`, `reschedule`, `cancel`, `question`, `complaint`, `other` | Main reason for the call. |
| `service` | text | The treatment or service name only, e.g. "Botox". **Never symptoms, conditions or medications.** |
| `preferred_times` | text | Day and time window the caller prefers, e.g. "Tue afternoon". |
| `sms_sent` | boolean | True only if the booking-link text was sent successfully. |
| `needs_staff_followup` | boolean | True if a staff member must call back: capture node used, text failed or declined, reschedule or cancel, complaint, after hours, or the agent couldn't answer. |
| `urgency` | selector: `low`, `normal`, `high` | `high` for an upset caller or a same-day request. Emergencies are told to call 911 and are not routed here. |

The webhook requests review when follow-up is required or unclear, analysis is missing, or the call shows a failure, urgent issue or explicit request for staff. A review flag alone never authorizes contact.

## 3. Staff-alert webhook (plan D, steps 18–19)

The route is `POST /api/retell-webhook` (`api/retell-webhook.js`, with the logic in `api/_lib/retellAlert.js`).

It verifies `x-retell-signature` against the raw body. Staff receive a generic call review notice without caller details, transcript, recording or summary. A review notice alone never authorizes a callback.

For added businesses, follow [Client access and staff alerts](client-isolation.md). Each voice agent needs an explicit staff route. Keep the signed call object and agent ID intact. The default route and arguments-only option below apply only to the original installation.

The endpoint accepts three signed request formats.

- The [agent webhook](https://docs.retellai.com/features/webhook-overview) supplies `{event, call}`. Use `call_analyzed` for completed calls. The endpoint can also act on signed inbound `call_ended` events showing a failure or staff request and on `transfer_cancelled` events when enabled.
- A Workflow post-call custom function sends `{name, call, args}` after extraction. The endpoint uses the call analysis first and fills missing fields from `args`.
- Only the original single-business setup accepts a function with **Payload: args only** enabled.

**Decided (Dec 12, 2026): staff alerts go by email**, delivered through Resend.

**How to wire it (keeps the `api.chat-dash.com` agent webhook as is):** on each agent, open **Workflow → Post-call functions → Add → Custom function**.

- **URL:** `https://<your-domain>/api/retell-webhook`
- **Method:** POST
- **Payload: args only:** off
- Leave the function gate unset so the endpoint can evaluate all review signals.

Don't also point the agent webhook here, or the route will get every call twice. The dedupe and Resend's idempotency key catch most repeats, but it's wasted work.

**Before setting the URL:** resolve the plan's open question on where the webhook runs. Retell sends the **full transcript** to whatever receives it, so if counsel says call content is PHI, the host needs a BAA. The fallback is that staff read calls in the Retell dashboard, with no webhook.

Environment variables (Vercel project settings, or `.env` for `npm run dev:server`):

| Variable | Value |
|---|---|
| `RETELL_WEBHOOK_API_KEY` | The Retell API key that has the **webhook badge**. The route answers 500 until this is set. |
| `ALERT_ROUTES` | Map each voice agent ID to a verified business and staff address. Example for a fictional office is `{"agent_office_01":{"business":"Example Office","email_to":["desk@example.test"]}}`. With multiple businesses, the default route is reserved for the original business. An unknown agent cannot use another office’s route. |
| `RESEND_API_KEY` | A Resend API key with send access, for any route with `email_to`. |
| `ALERT_EMAIL_FROM` | Use a verified sender for the configured Resend account. |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | Only if any route has `sms_to`. A 10DLC-registered number. |
| `ALERT_ON_ALL_CALLS` | Optional. `true` alerts on every analyzed call, which is useful in week 1. |

- [x] Create a Resend account and verify junivoai.com (Dec 13, 2026).
- [ ] Create a Resend API key (Sending access, junivoai.com only).
- [ ] Set the env vars, deploy, then add the post-call custom function (above) on **both** agents, and publish them.
- [ ] Don't put SkinPress's Boulevard business id in code or env. It belongs only in the agent's SMS node.
- [ ] **Check raw-body handling on a Vercel preview.** The route turns off body parsing and reads the request stream. If a signed test call returns 401 on Vercel but not locally, set the env var `NODEJS_HELPERS=0` and retest.
- [ ] Make a test call and confirm the alert arrives in under 60 s.

Behavior worth knowing:

- If every channel fails, it returns 502 so Retell retries. A custom function doesn't retry by default, so set its retries to 2 if the form offers it.
- After one success, a retry of the same `call_id` isn't re-sent (best effort, per warm instance). Email also sends Resend an `Idempotency-Key` of `retell-alert-<call_id>`, so Resend drops a duplicate within 24 hours, even across instances.
- A call that presses 2 and moves to the Korean agent is still recorded under the English agent (checked on the Dec 12 test call), so the English agent's post-call function is the one that fires. Configure it on both agents anyway.
- If no channel on the route is usable (e.g. every `email_to` address is mistyped), it logs the problem and answers 200, since a retry can't fix config.
- Keep **Payload: args only** off for new clients. Verify the approved call context, agent ID and extraction fields in a private test workspace. The legacy route retains support for older argument-only workflows.
- Logs contain only the call id.

## 4. Graph check (step 20)

```
npm run retell:check -- "..\..\retell\skinpress-usa-v15.json" "..\..\retell\skinpress-kr-website-v4.json"
```

(These paths are relative to `ai talk\repos\junivoai2`. From any other checkout, pass the full paths to the exports instead.)

It exits with 1 when there are errors: edges with no destination, orphaned nodes, empty SMS nodes, prompts that reference tools the agent lacks, and prompts that promise a text, transfer or end call that no node can keep. It also warns about the settings listed above and about swap settings that differ between the two agents.

On the Dec 7 exports it reports 16 errors and 32 warnings, matching the plan's findings. Re-export after the dashboard changes, and aim for 0 errors before the test calls.

## 5. Test, then go live (plan E)

- [ ] **21. Test calls:**
  - new Botox booking, and the text arrives;
  - a price on the site, and one that isn't;
  - "safe while pregnant?" gets no advice;
  - allergic reaction: 911, then the call ends;
  - reschedule goes to capture;
  - text fails or landline: callback, and the alert arrives within 60 s;
  - wrong number gets corrected;
  - press 2, then press 1 back;
  - Korean spoken without pressing 2;
  - angry caller;
  - spam;
  - after hours;
  - caller interrupts the opener;
  - **the website demo still works.**
- [ ] **22.** Test the Boulevard widget on mobile. If a card or deposit is required, the agent says so before texting the link.
- [ ] **23.** Publish both agents, then forward the SkinPress line **after hours only**.

## Website legal text (needs counsel)

The SMS sections in the Privacy Policy and Terms (`src/i18n/en.js` and `ko.js`, under `legal.privacy.sms` and `legal.terms.sms`) carry the A2P 10DLC wording. They are marked `COUNSEL REVIEW` in the source.

Things for counsel to check:

- the wording itself;
- the existing "HIPAA-compliant Business Associate" claim in Privacy §4, which should only stand once BAAs are in place;
- the "Last updated" date.
