# Adding a new business

18 industry packs live in `industries/`. Each one holds the receptionist's name and tone, what
callers ask, what counts as urgent or as a 911 call, legal limits, sample calls and tests.
A business file adds that client's own facts. The engine joins the two into one Retell agent.

## Steps

1. **Get the questions.** `npm run client:new -- dental` writes `out/dental/intake.md`: what to ask
   the client, plus the emergency wording they must approve.
2. **Write the business file.** Copy `businesses/_example.json` to `businesses/<name>.json` and fill
   it in. `answers` holds their replies to the industry questions. That file has real client
   details, so git ignores everything in `businesses/` except the example.
3. **Build.** `npm run client:new -- businesses/<name>.json`. It lists anything still missing.
4. **Import** `out/<id>/agent.json` in Retell (Agents, Import), and `out/<id>/tests.json` under
   Simulation. Run the tests, then make one real call. Tests use Retell credit.
5. **Build again with the new agent id:** `npm run client:new -- businesses/<name>.json --agent agent_...`
   and open `out/<id>/settings.md`. It has the two entries to add in Vercel: the dashboard login
   (`PORTAL_CLIENTS`) and staff alerts (`ALERT_ROUTES`). Redeploy.
6. **Publish** the agent, attach the phone number, and place a test callback the client knows about.

Alerts come before the phone number: until `ALERT_ROUTES` has the client, their callback emails are
refused rather than sent to another business.

## Also showing a client in ChatDash (optional)

1. ChatDash: Agents, Add Agent, Connect External Agent, Retell AI, then pick the new agent.
2. Clients, New Client: name, login ID and a password you give them. Then Assigned Agents, Assign Agent.
   An agent can belong to only one client, and a client sees only the agents assigned to it.
3. Set what they see under Client access. ChatDash fills in the agent's webhook in Retell; leave it.
   Our staff alerts use a separate after-call function, so both can run. Confirm with one test callback.

## Commands

| Command | What it does |
| --- | --- |
| `npm run templates:check` | Checks all packs, and prints size and cost per minute |
| `npm run client:new -- --all` | Builds all 18 demo agents |
| `npm run client:new -- dental --web` | A website demo that can never dial or text anyone |
| `node templates/site.mjs` | Copies the packs' public wording to the website |

## Good to know

- Demo agents are named "TEMPLATE ...", stop after five minutes and never alert anyone.
- The receptionist takes requests; it can't see a calendar or book. Never promise otherwise.
- Booking texts and transfers are off unless the business file turns them on. The transfer number
  must not be one that forwards back to the receptionist.
- Costs come from list prices in `core/cost.mjs`, with the date they were checked.
- Rules for writing a new pack are in `AUTHORING.md`.
- A client's follow-ups in the dashboard show the caller's name, number and preferred time. SkinPress keeps
  its own setup: it opens the call in Retell instead.
