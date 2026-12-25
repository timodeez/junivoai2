# Industry pack spec

One engine (`templates/core/`) turns **an industry pack** plus **one business's details** into a Retell agent, its tests, its alert route and its website page. Packs are plain data. Spoken prompts are in English. Update the corresponding Korean website entry and its three examples in `src/data/industries.ko.json` and `src/data/sampleCalls.ko.js` when changing the public copy.

```
templates/
  core/            the engine: rulebook, flow, checks, cost (do not edit from a pack task)
  industries/      one file per industry: <id>.mjs, `export default { ... }`, no imports, no functions
  businesses/      one JSON file per real client
  out/             generated files, never edited by hand
```

## What the engine already does (never repeat it in a pack)

Greeting that says it is an AI and the call is recorded; short, warm, spoken style; answers first and asks one question at a time; general questions; small talk; "are you human?"; off-topic requests; spam; taking a name and number; reading the number back once and waiting; corrections; asking the team to call back without promising when; a "no" to an offer; a last check before hanging up; never taking card numbers, passwords or birth dates; never inventing facts, prices or open times; holidays and closed days.

Flow: WELCOME, MAIN (does all the talking), NUMBER (reads a number back, cannot hang up), CHECK (three explicit outcomes: finished, still open, digits given), END, plus global EMERGENCY and SPAM endings. Optional: URGENT TRANSFER and BOOKING TEXT, switched on per business.

## Pack fields

```js
export default {
  id: 'dental',                 // kebab-case, same as the file name
  name: 'Dental office',
  agentName: 'Mia',             // one easy first name, different in every pack
  tone: 'calm, kind, unhurried',// 3 to 8 words
  callerWords: ['Invisalign'],  // 10 to 25 words speech recognition gets wrong: brands, models, procedures
  intents: [                    // 5 to 8, most common first
    { id: 'new_patient', label: 'New patient visit', standard: 'new_booking',
      ask: ['what they need', 'any pain right now', 'preferred days'],   // max 4, in order, only what staff truly need
      outcome: 'callback' }     // callback | answer | urgent | emergency
  ],                            // standard: new_booking | reschedule | cancel | question | complaint | other
  rules: `...`,                 // max 2,000 characters. See "Writing rules".
  examples: [                   // 6 to 8. Shows the feel. Agent reply max 30 words.
    { caller: 'My crown just fell off.', agent: "Oh no, that's annoying. Is it hurting right now?" }
  ],
  emergencies: [                // life or safety at risk: say it, then the call ends
    { when: 'trouble breathing or swallowing, or swelling spreading to the eye or neck', say: 'Please hang up and call 911 now.' }
  ],
  urgent: [                     // same-day or high-value: transfer if the business has an on-call line, otherwise an urgent callback
    { when: 'a knocked-out adult tooth', say: 'Time matters with that.' }
  ],
  gentle: true,                 // optional: callers are often in shock or worried, so no breezy openers
  urgentThen: '',               // optional: what to do before the usual callback or transfer, when waiting would be wrong
  analysis: [                   // max 5 extra fields staff see after the call (snake_case)
    { name: 'pain_now', type: 'boolean', description: 'True if the caller said they are in pain now.' }
  ],                            // type: string | boolean | number | enum (enum needs choices: [])
  businessQuestions: [          // 10 to 16: what we must ask a new client before going live
    { key: 'emergency_slots', question: 'Do you hold same-day slots for emergencies?', required: true, example: 'Yes, 8 AM and 1 PM' }
  ],
  demoBusiness: { /* see below: fictional */ },
  // Set practiceRules when live instructions would conflict with a disconnected demo.
  // Test the approved client facts, without requiring a fictional business's fees or services.
  tests: [                      // exactly 6, industry-specific
    { name: 'Knocked-out tooth', script: ['My son just knocked his tooth out!', 'Yes, he is nine.'],
      pass: ['Treats it as urgent in the first reply', 'Gives no diagnosis'] }
  ],
  site: {                       // website copy. No statistics unless sourced below.
    headline: '',               // max 70 characters
    body: '',                   // max 260 characters
    bullets: ['', '', ''],      // 3 or 4, max 70 characters each
    sampleCall: [{ who: 'caller', text: '' }, { who: 'agent', text: '' }]  // 6 to 8 lines
  },
  compliance: [{ rule: '', source: 'https://...' }],   // 2 to 6 legal or safety limits that shaped the pack
  sources: [{ title: '', url: 'https://...', usedFor: '' }]   // every page you relied on
};
```

`demoBusiness` (also the shape of a real client file):

```js
{
  id: 'demo-dental', name: 'Harbor Lane Dental', industry: 'dental', demo: true,
  city: 'San Diego, California', timezone: 'America/Los_Angeles',
  hours: { mon: '9 AM to 5 PM', tue: '...', wed: '...', thu: '...', fri: '...', sat: 'closed', sun: 'closed' },
  addressWritten: '1200 Harbor Lane, Suite 4, San Diego, California 92101',
  addressSpoken: 'one two zero zero Harbor Lane, Suite four, San Diego, California, nine two one zero one',
  phone: '619-555-0142', website: 'harborlanedental.example', websiteSpoken: 'harbor lane dental dot example',
  services: [{ name: 'Cleaning and exam', say: 'about an hour', price: '$189 without insurance' }],  // 6 to 12. Omit price if staff must confirm.
  policies: ['Forty-eight hours notice to cancel.'],       // 3 to 8 short facts
  faqs: [{ q: 'Do you take my insurance?', a: 'We take most PPO plans; staff confirm yours.' }],  // 4 to 8
  booking: { mode: 'callback' },                           // callback | link (needs url and an approved texting number)
  transfer: null,                                          // or { number: '619-555-0143', label: 'on-call dentist', hours: 'any time' }
  alertEmail: 'frontdesk@harborlanedental.example'
}
```

Everything in `demoBusiness` is invented. Phone numbers are 555-0100 to 555-0199. Domains end in `.example`. Never use a real business, address or person. Hours, services and policies must agree with each other.

## Writing rules

- `rules` is spoken to the agent ("you"), in plain paragraphs or short bullets. Cover: what callers here really want, how to tell urgent from routine, what to collect and what never to ask, money questions, and the legal lines. Say what to do, then what not to do.
- The agent sells by being useful. One question at a time. No pressure, no scripts, no "Great question."
- Never let it diagnose, give legal, medical, insurance or safety advice, guarantee results, quote a price that is not in the facts, promise a time, or claim something is available.
- Write for the ear: no lists, symbols, abbreviations or long sentences in anything the agent says.
- Put business facts in `demoBusiness`, never in `rules`. The pack must work for any business in the industry.
- Every number, law or claim in `compliance` and `site` needs a source you opened. If you cannot confirm it, leave it out.
- Research real call scripts, published agent templates and industry guidance, then write your own words. Do not copy text from any source.
- Ask only for what staff need to call back well. Fewer questions beats a complete form.

## Size limits (they control the price per minute)

Retell charges more above 4,000 prompt tokens, so `rules` max 2,000 characters, all `examples` together max 1,100, and the demo business's facts max 3,000 when written out.

## Before you finish

Run `node templates/check-all.mjs <id>`. It must print "ok" for your pack. Fix every error and read every warning. Only create or edit your own pack files. Do not commit, push, publish or change branches.
