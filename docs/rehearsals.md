# Testing the receptionist drafts

Run `node --test test/rehearsals.test.js` from the project root. The suite builds drafts in memory, reads no client files and makes no network requests.

## What this covers

The 18 industry packs each supply six industry scripts and share ten core scripts. That gives 288 distinct test cases containing 836 scripted caller turns. The suite checks those cases against three configurations per industry.

- An industry demonstration with fictional business facts.
- A web demonstration created from a synthetic client with SMS and transfer settings. Neither tool should survive the web conversion.
- A synthetic phone client with booking texts and transfers. The suite follows the delivery, failure and fallback edges without running any tools.

The test supplies the routing decision for each labeled urgent or emergency turn, then checks the generated instructions and destinations. A dental call that escalates on the second turn must reach an emergency end node. A pet emergency must preserve the veterinary instructions. The suite checks all 66 emergency rule and reply pairs and 69 urgent indicators. The core cases also cover callback corrections, numbers spoken with a goodbye, refusal, recording objections, payment details, discounts and unsupported bookings.

The tests include deliberate defects to check the suite itself. An incorrect disconnect, a missing emergency interrupt and an omitted caller turn must all fail. A separate check passes synthetic analysis fields to the dashboard's callback validator and verifies it suppresses incomplete, unconfirmed and withdrawn numbers.

## What still needs a conversation

These are deterministic checks of the generated files. A model still has to recognize what the caller meant, choose the right edge, say the right thing and extract the right result. Retell testing can consume credit. Run only authorized tests against an isolated draft with fictional details, no real destinations and no inherited live integrations.

For each hosted test, record the template version, case name, first unexpected turn, chosen route, final analysis fields and whether any action occurred. Review refusals and emergencies first. Compare a caller who confirms a corrected number with one who later withdraws consent. Check speech and timing separately by voice. Do not enable a phone line if a test exposes private information, invents a booking, sends a message after refusal or delays an emergency response.
