# SkinPress × Manychat

**The dashboard tracks inquiry, booking-link and staff-handoff milestones.** Keep conversations and staff replies in Manychat Inbox. Verify appointments and payments in Boulevard before marking them in the dashboard. A link counts as a link even if nobody books. This integration does not send DMs, change calendars or publish ads.

## Choose the connection

| Route | What it does |
| --- | --- |
| Local demo | In the desktop package, import `manychat-demo.json` in the dashboard’s demo workspace. Its three fictional milestones resolve to two leads. Use an all-time date range if needed. |
| Private file import | Convert a restricted CSV or JSON export on an authorized computer. Import the resulting JSON array into the local dashboard. |
| Connected | A Manychat action sends each milestone to a secured HTTPS endpoint. A dashboard refresh pulls recent events through its Python server. No public tunnel to the workstation is needed. |

### Offline import

The standalone desktop package includes an offline converter, dashboard-compatible JSON demo, and a private CSV import guide in `MANYCHAT.md`. This repository contains the remote receiver. Verify the following setup against an isolated Redis database before production. Run `node --test test/skinpress-events.test.js` for local HTTP contract tests. The local tests mock Upstash, so a staging smoke test is still needed.

## Connect the receiver

1. Confirm this is the dedicated SkinPress Manychat workspace for **@skinpress_medspa**. One connected responder per channel prevents duplicate replies. Leave HighLevel, other bots and follow-up sequences off on the same Instagram triggers.
2. Verify **Make External Request** appears on your Manychat plan before paying. [The Pro plan](https://help.manychat.com/en/articles/17742197-pro-plan) advertises API access, 2,500 monthly active contacts, $39 monthly or $29 per month billed annually under its newer pricing. Availability varies by region and account. [External Request](https://help.manychat.com/en/articles/17742126-dev-tools-external-request) is limited to eligible paid plans. Keep using file import if the action is missing.
3. Use a clinic-approved Upstash Redis database and Vercel project. Review agreements, access permissions and logging before connecting real account data. Disable body tracing and credential logging. Set the following **server-only** variables for the production deployment. Use an isolated database and different secrets for a preview. Redeploy after environment changes.

| Variable | Where it goes |
| --- | --- |
| `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` | Vercel only. Use the writable HTTPS REST credentials for the dedicated database. |
| `SKINPRESS_EVENTS_INGEST_TOKEN` | Vercel and the Manychat request header only. |
| `SKINPRESS_EVENTS_READ_TOKEN` | Vercel and the local Python process only. |
| `SKINPRESS_EVENTS_HASH_KEY` | Vercel and, only if needed, the private offline converter. |
| `SKINPRESS_EVENTS_URL` | Local Python process. Use the deployed canonical `https://junivoai.com/api/skinpress-events` or the www equivalent. A redirect will fail. |

Generate **three distinct random secrets** for the three SkinPress variables above. Each can be 64 random hexadecimal characters. Never place secrets in query strings, public frontend variables, chats or files shipped with this app. The receiver is disabled until configured. The local dashboard needs to be restarted after changing process variables.

### Build the flow in Manychat

Use [the Instagram Ads trigger](https://help.manychat.com/en/articles/17741957-instagram-ads-trigger) for paid traffic. Use a separate inbound automation with campaign `direct` for organic traffic. For Facebook Messenger create a separate Messenger flow with channel `messenger`. Keep campaign codes stable through a flow. Use `sp01`, `sp02` or `sp03` to match the dashboard’s offer tests.

1. Choose **User clicks an Instagram Ad**. For the initial message use one block with no variables and an English / 한국어 quick reply. Keep replies in the allowed messaging window. Count an inquiry **only after the user responds**. A click, view or opening message alone is insufficient.
2. In each language branch add an **Action → Automation → Make External Request**. Set method `POST` and enter the exact HTTPS endpoint above. Set `Content-Type` to `application/json`. In `Authorization`, use the word `Bearer`, a space and the ingest token. No Manychat API key is needed by the receiver.
3. Paste this JSON, then use Manychat’s field picker to replace the digits inside the quotes with its [Contact ID system field](https://help.manychat.com/en/articles/17741980-system-fields). Keep the final value a quoted decimal string. Check the preview. The numeric example is for an isolated test environment only.

```json
{
  "contact_id": "100001",
  "channel": "instagram",
  "kind": "inquiry",
  "campaign": "sp01",
  "language": "ko"
}
```

4. Set `language` to `en`, `ko` or `unknown`. Use fixed values from controlled branches. Under [response mapping](https://help.manychat.com/en/articles/17742102-dev-tools-basics), map `$.id` to a private text field such as **SkinPress SP01 reference** for staff reconciliation. Keep separate references for separate campaigns. Never put it in customer messages.
5. Copy this action after the booking-link message with `kind` set to `link`. This tracks the automation step, not verified delivery or a click. In the staff branch route to the team first, record `handoff`, then [pause automation](https://help.manychat.com/en/articles/17742075-how-to-pause-all-automations) for staff. Ensure failures cannot prevent a person receiving help. Resolve the chat in Manychat before resuming automation.
6. Preview with test contacts only. Once approved, the live Instagram automation can be selected in Meta Ads Manager under **Engagement → Message destinations → Instagram Direct → Send Instagram Message → Partner app → Manychat**. Keep ad spend and publishing separate from the integration test. No automatic marketing opt-in, conversion uploads, or raw messaging content are part of this setup.

### Suggested replies

| Step | English | 한국어 |
| --- | --- | --- |
| Opening | Hi, I’m Sarah, the SkinPress AI receptionist. Choose English or 한국어. | 안녕하세요. 스킨프레스 AI 안내원 세라입니다. English 또는 한국어를 선택해 주세요. |
| New visit | Choose a service and finish booking in Boulevard. [Book a visit](https://skinpressmedspa.com/#book-now) | 원하시는 시술과 시간을 선택하고 예약을 완료해 주세요. [예약하기](https://skinpressmedspa.com/#book-now) |
| Existing booking | Your appointment hasn’t changed. [Manage your visit](https://blvd.app/@skinpressmedspa/login) | 이 채팅에서 예약이 변경되지는 않았어요. [내 예약 확인하기](https://blvd.app/@skinpressmedspa/login) |
| Hours | We open Monday, Tuesday, Thursday, Friday and Saturday from 10 am to 5:30 pm Pacific. We're closed Wednesday and Sunday. | 월·화·목·금·토요일은 미국 서부 시간 기준 오전 10시부터 오후 5시 30분까지 운영합니다. 수요일과 일요일은 휴무입니다. |
| Staff | Please call 562-356-7154 for staff assistance. Please keep medical details out of DMs. | 직원 상담은 562-356-7154로 전화해 주세요. 개인 의료 정보는 DM으로 보내지 마세요. |

For free text, restrict AI to these public facts and routing. Use the visitor’s latest language. Keep booking links exact. Never promise staff language availability, prices, treatment suitability, callbacks, live slots or appointment changes. Do not analyze images, solicit health information or upload contact data to Meta for attribution. Handle urgent safety concerns according to the clinic’s approved emergency protocol.

## Verify before launch

- On a staging deployment with a test contact, use **Response → Test Request**. Expect HTTP 200 and an ID starting with `mc_`. Repeat the identical request and expect `duplicate` to be true. The lead reference stays the same.
- Send three milestones for that same ID and campaign. Refresh the dashboard. Confirm a single inquiry advanced to staff handoff. Verify a second test contact and a different campaign are separate. Confirm a wrong token, an extra field such as `message`, and an unrecognized campaign are rejected.
- Test Korean reservations, a Wednesday reschedule in English and a request for a person. Verify Boulevard opens, no appointment is claimed, and manual takeover silences the bot. Confirm only one reply on a real staff phone before broad activation. Inspect Manychat Inbox for missed handoffs if any sync is stale.
- Roll back by disabling the Manychat actions or affected flow, removing the ingest token and redeploying. Leave front-desk access intact.

## Data boundaries and troubleshooting

The receiver gets an internal Contact ID over HTTPS. It computes a keyed SHA-256 digest of channel, campaign and that ID and retains only a 24-hex-character reference, prefixed `mc_`, plus routing fields and server time. This is pseudonymous data. Treat it as private. No activity is sent to Meta by this endpoint. A given contact in the same campaign and channel is one lead across language changes. Changing the campaign or channel produces a separate lead. A client may therefore be counted in multiple campaigns. This is a milestone view, not a full conversation archive or proof of ad effectiveness.

The receiver records each milestone once per reference per 30 days, including retries. Repeated requests for assistance must still be handled in Manychat Inbox. The feed prunes entries older than 30 days on access and expires after inactivity. Local records have a separate lifecycle. GET returns up to 200 events per page with `next` as the next cursor or null. Send it as `?cursor=…` using the read token. Status 400 means invalid fields or cursor, 401 means the wrong credential, 413 means over 1 KiB, 415 means wrong media type, 429 means throttled and 503 means missing configuration or storage error. The rate limits are 120 accepted-format write attempts and 60 reads per UTC minute across this deployment. Protect the endpoint at the hosting perimeter as well. Do not retry staff messages automatically when analytics fail.
