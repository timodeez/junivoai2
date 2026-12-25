# JuniVo receptionist onboarding

Generate English practice calls and private client drafts locally. The builder makes no network requests, sends no messages and changes no agent, phone line, dashboard or deployment. Retell simulations and phone calls are separate and may consume credits.

## Get a practice pack

Run these commands at the project root.

| Command | Result |
| --- | --- |
| `npm run templates:check` | Check the industry packs, call flows and estimated costs |
| `npm run client:new -- dental` | Build the fictional dental practice pack |
| `npm run client:new -- --all` | Build all 18 practice packs |
| `npm run client:new -- dental --web` | Build the fictional website variant under `out/dental-web` |
| `node --test test/client-build.test.js` | Exercise the generator with synthetic data and no calls |

In `templates/out/<industry>/`, start with `intake.md` and `starter.json`. The checklist includes the industry questions, emergency wording and source links. The blank starter has the matching answer keys. Review the greeting and flow in `agent.json`, read the receptionist instructions in `rulebook.md` and inspect the caller scripts in `tests.json`.

Practice builds use fictional data, include no active texting, transfer or post-call notification tools and have a five-minute agent limit. The website token endpoint uses a separate, shorter limit. When `--web` receives a private file, only its industry selects the practice pack. Both the agent and tests use the fictional business. Website builds never emit client settings. See [website demos](../docs/website-demos.md).

## Prepare one client

1. Copy the matching blank starter to `templates/businesses/<id>.json`. Use a unique permanent ID with at most 40 lowercase letters, numbers and single hyphens. The ID must match the filename. Avoid industry folder names, system device names and reserved IDs. Never reuse an ID from a retired client. Leave the tracked `_example.json` fictional and unchanged.
2. Complete the business name, city, seven days of hours, IANA time zone such as `America/Los_Angeles`, public phone number, website and spoken website. Give both address forms or leave both blank for a mobile service. Add at least one service, policy and FAQ. Fill in every required answer using the visibility labels in `intake.md` and record who approved the emergency wording.
3. Verify `alertEmail` and each unique `logins` address. Keep the default callback mode and `transfer: null` unless the business explicitly enables a route. See below for those options.
4. Run `npm run client:new -- businesses/<id>.json`. The builder validates the entire input batch before writing. A failed validation leaves previous files untouched. Disregard those files until a successful run. Each successful rerun replaces the active folder and retains its previous contents under `templates/out/.previous-*`. Keep those backups private.
5. Review the draft in `templates/out/<id>/`. If authorized to import, use an unpublished Retell draft, verify that no number is attached and check provider settings against the approved facts. The first settings file contains instructions only.
6. After verifying the assigned agent ID, run `npm run client:new -- businesses/<id>.json --agent <agent_id>`. Review both JSON snippets in `settings.md` against the current live registry and staff destinations. The local check sees only environment variables available to this process. It cannot confirm remote ownership, routing, A2P registration or whether a number forwards elsewhere.
7. Follow [client isolation and staff alerts](../docs/client-isolation.md) before any cutover. Keep the dashboard and alert entries together. Verify consent handling, the correct client login, a refused callback and a corrected number in an approved test. Confirm any spending and live changes separately.

Git ignores private business files and the entire output tree. Keep actual contact lists and settings out of tracked examples, public branches and browser assets. Share only the intended practice folder, never a complete output directory containing client data.

## Review answers before generating an agent

**Caller fact** answers appear in the private agent's instructions and can be repeated to callers. Use short, approved wording of up to 320 characters. A dental office could set `"new_patients": "No, we currently see existing patients only."` The receptionist is instructed to explain the limit and skip routine new-patient intake. A simple yes or no covers only the first question. Give age limits and any other exceptions explicitly. Leave optional answers blank when unknown. Check for conflicts with the listed services, prices, policies and FAQs before import.

**Private review** answers stay in the local intake file. Examples include staff contacts, internal routing and privacy approvals. Never put personal details, phone numbers, email addresses, links or agent instructions into a caller fact. If upgrading from an earlier intake file, regenerate the practice pack and review each answer against the new labels before rebuilding. New questions stay private until added to the industry list in `core/clientInput.mjs`.

Private dental builds include an extra new-patient scenario in `tests.json`. The evaluator checks the approved answer and the caller script never reveals it. The practice packs still contain 16 scenarios each. Review every criterion against the actual services and available routes before running a hosted test.

The builder checks address syntax. Only an approved delivery test can confirm that the right people receive the alert.

## Optional routing

| Field | Required values |
| --- | --- |
| `booking` | Default `{"mode":"callback"}`. For a single consented booking link use `{"mode":"link","url":"https://…","textingNumber":"…"}` with a verified HTTPS booking page and texting line. |
| `transfer` | Default `null`. To enable a staffed line, supply `number`, `label` and `hours`. Verify that it is separate from the main and texting lines and cannot route back to the AI. |

The receptionist cannot see a calendar or promise a booking. Use a verified ten-digit North American number or its +1 form. Sending a link requires a clear yes to the specific text request. A staff review alert alone never authorizes a callback. A caller must request or accept the callback and confirm the read-back number. Staff must check the latest consent and number before calling. Never substitute caller ID.

For additional industries, follow [the authoring guide](AUTHORING.md). Recheck the rates in `core/cost.mjs` before quoting a client.

## Estimate usage before quoting

Check [Retell's price table](https://www.retellai.com/pricing) and the actual voice and carrier in the workspace. The estimates assume GPT 6.1 Terra at the standard rate, prompts within the included allowance, ElevenLabs Flash for Hailey and US local Twilio for phone calls. A different voice engine, destinations, long prompts, analysis, SMS, add-ons and fixed fees can change the invoice.

| Component | USD per minute |
| --- | ---: |
| Voice infrastructure | 0.055 |
| Model | 0.032 |
| ElevenLabs Flash | 0.040 |
| Safety guardrails | 0.005 |
| PII removal | 0.010 |
| Web subtotal | 0.142 |
| US local telephony | 0.015 |
| US phone total | 0.157 |

A platform voice at $0.015 per minute brings the same phone estimate to $0.132. Compare pronunciation and interruptions with the business before changing the voice. The estimate does not authorize spending or imply the example agents have passed real calls.
