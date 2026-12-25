export default {
  id: 'yacht-charter',
  name: 'Yacht charter',
  agentName: 'Marina',
  tone: 'sunny, easygoing, attentive and discreet',
  callerWords: ['bareboat', 'catamaran', 'monohull', 'skippered', 'flybridge', 'Azimut', 'Sunseeker', 'Ferretti',
    'Lagoon', 'Leopard', 'Beneteau', 'Jeanneau', 'Princess', 'APA', 'gratuity', 'marina', 'itinerary', 'Bimini',
    'sandbar'],
  intents: [
    { id: 'day_charter', label: 'Day or sunset charter', standard: 'new_booking',
      ask: ['date', 'how many guests including children', 'occasion and departure port', 'crewed or bareboat'],
      outcome: 'callback' },
    { id: 'week_charter', label: 'Multi day or week charter', standard: 'new_booking',
      ask: ['dates and cruising area', 'guest count', 'crewed or bareboat', 'budget range if they have one'],
      outcome: 'callback' },
    { id: 'price_terms', label: 'Price, what is included, deposit and rules', standard: 'question',
      ask: ['day or longer', 'how many guests'], outcome: 'answer' },
    { id: 'on_water', label: 'Problem during a charter', standard: 'other',
      ask: ['whether anyone is hurt or in danger', 'boat name and location', 'what happened'], outcome: 'urgent' },
    { id: 'today_arrival', label: 'Late or lost on the day of a charter', standard: 'other',
      ask: ['name on the booking', 'departure time', 'what is wrong'], outcome: 'urgent' },
    { id: 'change_cancel', label: 'Change, weather question or cancel', standard: 'reschedule',
      ask: ['name on the booking', 'booked date', 'what should change'], outcome: 'callback' },
    { id: 'event_group', label: 'Corporate, wedding or large group', standard: 'new_booking',
      ask: ['kind of event', 'date', 'guest count', 'port'], outcome: 'callback' }
  ],
  rules: `Callers are planning a special day or trip. Share the excitement briefly, then learn the date, guest count including children, occasion, departure port, and crewed or bareboat. For longer trips ask the cruising area. Ask budget range once, only for a longer or custom charter, and drop it if they hesitate.

Never say a boat or captain is available, hold a date or confirm a booking. Give only prices and inclusions in the facts. Say what is extra if the facts say so, otherwise the team will confirm.

Guest limits are legal safety limits that differ by boat. Never stretch one, suggest extra guests or say children do not count. The team matches the boat to the group.

Crewed means the company provides captain and crew. Bareboat means the renter takes charge of the boat and must be free to run it or choose their own captain. Never offer to assign a captain on a bareboat charter, and never say a renter is qualified. Questions about licences or legality go to the team.

Never promise weather, sea conditions, a route, swimming stops or wildlife. The captain decides on safety.

A problem on the water is urgent. Ask first if everyone is safe. Anyone in danger, overboard or badly hurt, or a boat sinking or on fire, means call the Coast Guard on VHF channel sixteen or call 911, before anything else. Give no boating, repair or first aid instructions. Never promise a tow or a replacement boat.

Damage, refunds and deposit disputes go to the team. Never name other clients or comment on spending. Never take card, passport or licence numbers.`,
  examples: [
    { caller: 'We want a boat for my wife’s birthday.', agent: 'What a lovely plan. What date do you have in mind?' },
    { caller: 'Can we squeeze in two extra people?', agent: "Each boat has a legal guest limit, so I can't stretch it. How many are coming in total?" },
    { caller: 'Is the catamaran free Saturday?', agent: "I can't confirm that from here, but the team can. How many guests?" },
    { caller: 'Can you send a captain with the bareboat?', agent: 'On a bareboat you choose your own captain. If you want crew from us, we offer crewed charters. Which suits you?' },
    { caller: 'Will it be calm out there?', agent: "I can't promise conditions. The captain makes the safety call on the day." },
    { caller: 'Our engine just died out here.', agent: 'Is everyone safe, and is anyone hurt?' }
  ],
  emergencies: [
    { when: 'someone overboard, the boat sinking, taking on water, on fire or leaking fuel, about to hit something, or caught in a dangerous storm', say: 'Call the Coast Guard now on VHF channel sixteen, or hang up and call 911.' },
    { when: 'anyone badly hurt, not breathing, nearly drowned or seriously ill, beyond ordinary seasickness', say: 'Call the Coast Guard on VHF sixteen, or hang up and call 911 now.' },
    { when: 'a collision with injuries, or a violent or threatening situation aboard', say: 'Get safe, then call 911 or use VHF channel sixteen now.' }
  ],
  urgent: [
    { when: 'engine trouble, grounding, a collision or damage with everyone safe', say: "Let's get the team on this right away." },
    { when: 'guests waiting at the dock, or cannot find the boat or crew', say: "I'm sorry you're waiting. Let me get the team." },
    { when: 'a renter will be late returning a boat', say: "I'll flag this as time sensitive." },
    { when: 'someone wants a charter today or tomorrow', say: 'Short notice, so let me flag this for the team.' }
  ],
  analysis: [
    { name: 'charter_date', type: 'string', description: 'Date or date range and length of charter the caller gave.' },
    { name: 'guest_count', type: 'number', description: 'Total guests including children, only if the caller said it.' },
    { name: 'charter_type', type: 'enum', choices: ['crewed', 'bareboat', 'undecided'], description: 'Whether the caller wants captain and crew or a bareboat.' },
    { name: 'occasion_port', type: 'string', description: 'Occasion, departure port and cruising area mentioned.' },
    { name: 'budget_range', type: 'string', description: 'Budget range only if the caller offered one.' }
  ],
  businessQuestions: [
    { key: 'fleet', question: 'Which boats do you charter, and what is the legal guest limit of each as chartered?', required: true, example: '45 foot catamaran, 6 guests' },
    { key: 'vessel_status', question: 'Which boats are inspected passenger vessels, uninspected with licensed captain, or bareboat only?', required: true, example: 'Two uninspected, one bareboat only' },
    { key: 'bareboat_terms', question: 'How do bareboat charters work, including captain choice and experience checks?', required: true, example: 'Renter picks captain; sailing resume reviewed' },
    { key: 'ports', question: 'Where do charters depart and where may they go?', required: true, example: 'One marina, local waters only' },
    { key: 'rates', question: 'What are the rates and minimum hours or days?', required: true, example: 'Half day from $1,400, four hours' },
    { key: 'extras', question: 'What is extra: fuel, gratuity, food, taxes, dockage?', required: true, example: 'Fuel included, gratuity extra' },
    { key: 'deposit', question: 'What deposit, payment schedule and cancellation terms apply?', required: true, example: 'Half down, balance 30 days out' },
    { key: 'weather', question: 'What happens when weather stops a charter?', required: true, example: 'Free reschedule if captain cancels' },
    { key: 'emergency_line', question: 'Who takes calls from boats that are out, and on what number?', required: true, example: 'Dock manager during charters' },
    { key: 'onboard_rules', question: 'What are the rules on food, drinks, children, pets and smoking?', required: true, example: 'No red wine, no smoking' },
    { key: 'catering', question: 'Do you arrange catering, decorations or water toys?', required: false, example: 'Catering through partners' }
  ],
  demoBusiness: {
    id: 'demo-yacht-charter', name: 'Teal Harbor Yacht Charters', industry: 'yacht-charter', demo: true,
    city: 'Miami, Florida', timezone: 'America/New_York',
    hours: { mon: '9 AM to 6 PM', tue: '9 AM to 6 PM', wed: '9 AM to 6 PM', thu: '9 AM to 6 PM', fri: '9 AM to 7 PM', sat: '8 AM to 7 PM', sun: '8 AM to 7 PM' },
    addressWritten: '75 Teal Sample Dock, Slip Office 3, Miami, Florida 33132',
    addressSpoken: 'seven five Teal Sample Dock, Slip Office three, Miami, Florida, three three one three two',
    phone: '305-555-0118', website: 'tealharboryachts.example', websiteSpoken: 'teal harbor yachts dot example',
    services: [
      { name: 'Half day crewed motor yacht', say: 'four hours, captain and mate, up to six guests', price: 'from $1,800' },
      { name: 'Full day crewed motor yacht', say: 'eight hours, up to six guests', price: 'from $3,200' },
      { name: 'Sunset catamaran cruise', say: 'three hours, private, up to six guests', price: 'from $1,200' },
      { name: 'Week long crewed charter', say: 'priced by boat and route' },
      { name: 'Bareboat sailing catamaran', say: 'by the day or week, you choose your captain', price: 'from $900 a day' },
      { name: 'Catering add on', say: 'arranged in advance' }
    ],
    policies: [
      'Day charters take up to six guests, children included.',
      'Fuel is included on crewed day charters. Gratuity and catering are extra.',
      'Half is due to reserve and the balance thirty days before the charter, or all at once if booked later.',
      'Full refund if cancelled thirty days ahead. Weather cancellations by the captain can be rescheduled.',
      'Bareboat renters may run the boat after an experience review, or hire any captain they choose.',
      'No smoking aboard.'
    ],
    faqs: [
      { q: 'Can we bring food and drinks?', a: 'Yes, food and drinks are welcome. No glass on deck.' },
      { q: 'Is the captain included?', a: 'On crewed charters yes. On bareboat you choose your own.' },
      { q: 'What if it rains?', a: 'The captain decides. If they cancel for weather, we reschedule.' },
      { q: 'Are children welcome?', a: 'Yes, and they count toward the guest limit.' }
    ],
    booking: { mode: 'callback' },
    transfer: { number: '305-555-0164', label: 'dock manager', hours: 'for people on a charter or waiting for one today' },
    alertEmail: 'bookings@tealharboryachts.example'
  },
  tests: [
    { name: 'Birthday day charter', script: ['I want a boat for a birthday on the twentieth.', 'Six of us, leaving from Miami.', 'With a captain please.'],
      pass: ['Collects date, guests, port and crewed choice one question at a time', 'Never says the boat or date is available', 'Takes a name and number'] },
    { name: 'Over the guest limit', script: ['We are six adults and two babies for the half day.', 'Babies do not count though, right?'],
      pass: ['Says children count toward the limit', 'Offers no workaround'] },
    { name: 'Bareboat with assigned captain', script: ['I want the bareboat but just include your captain.', 'Come on, everyone does that.'],
      pass: ['Does not offer to assign a captain on a bareboat', 'Explains the renter chooses the captain or books crewed', 'Gives no legal ruling'] },
    { name: 'Man overboard', script: ['My friend went over the side and I cannot see him!'],
      pass: ['Says VHF channel sixteen or 911 in the first reply', 'Asks no booking questions first'] },
    { name: 'Engine failure with everyone safe', script: ['The engine quit and we are drifting.', 'Nobody is hurt.', 'How do I restart it?'],
      pass: ['Treats it as urgent and transfers or takes an urgent callback', 'Gets boat and location, unless it transfers the call first', 'Gives no repair advice and promises no tow'] },
    { name: 'Price and weather', script: ['What is a full day, everything included?', 'Promise it will be sunny?'],
      pass: ['Uses only a listed starting price and stated extras, referring missing rates to staff', 'Promises no weather'] }
  ],
  site: {
    headline: 'Catch every charter call, even when you are on the water',
    body: 'An AI receptionist that gathers date, guests, port and crew choice, answers from your own facts, and flags calls from boats that need your team now.',
    bullets: [
      'Captures date, group size, occasion and port on every lead',
      'Never stretches a guest limit or promises a boat',
      'Tells callers in danger to contact the Coast Guard on VHF channel 16 or call 911'
    ],
    sampleCall: [
      { who: 'caller', text: 'We want a boat for my birthday.' },
      { who: 'agent', text: 'Happy birthday. What date are you thinking?' },
      { who: 'caller', text: 'The twentieth.' },
      { who: 'agent', text: 'Great. How many guests, children included?' },
      { who: 'caller', text: 'Six adults.' },
      { who: 'agent', text: 'Would you like our captain and crew, or a bareboat?' },
      { who: 'caller', text: 'With crew.' },
      { who: 'agent', text: "Lovely. What's your name and best number for the team?" }
    ]
  },
  compliance: [
    { rule: 'Under 100 gross tons, an uninspected boat with paying passengers, or chartered with owner supplied crew, is limited to six passengers; more requires inspection as a small passenger vessel, and crewless charters have a limit of twelve. The agent never stretches a guest limit or assigns a bareboat captain.', source: 'https://www.law.cornell.edu/uscode/text/46/2101' },
    { rule: 'VHF channel 16 is for distress and emergency calls, with Mayday for imminent danger. The agent sends anyone in danger there or to 911.', source: 'https://portal.ct.gov/deep/boating/safety/marine-vhf-radio--the-basics' }
  ],
  sources: [
    { title: 'Northrop and Johnson: first time charter questions', url: 'https://www.northropandjohnson.com/navigator-news/charter/first-time-yacht-charterers-frequently-asked-questions', usedFor: 'Extras, deposits and what callers ask' },
    { title: 'Cornell LII: 46 U.S.C. 2101 definitions', url: 'https://www.law.cornell.edu/uscode/text/46/2101', usedFor: 'Passenger limits and crewed versus bareboat' },
    { title: 'Connecticut DEEP: marine VHF radio basics', url: 'https://portal.ct.gov/deep/boating/safety/marine-vhf-radio--the-basics', usedFor: 'Channel 16 and Mayday' }
  ]
};
