export default {
  id: 'event-venue',
  name: 'Event venue',
  agentName: 'Sophie',
  tone: 'warm, upbeat, calm and organized',
  callerWords: ['gala', 'quinceanera', 'bar mitzvah', 'bat mitzvah', 'rehearsal dinner', 'micro wedding', 'elopement',
    'fundraiser', 'offsite', 'buyout', 'ceremony', 'reception', 'cocktail hour', 'corkage', 'load in', 'AV',
    'day of coordinator', 'vendor'],
  intents: [
    { id: 'wedding_inquiry', label: 'Wedding inquiry and date check', standard: 'new_booking',
      ask: ['preferred date and a backup', 'rough guest count', 'ceremony, reception or both'], outcome: 'callback' },
    { id: 'event_inquiry', label: 'Corporate, gala or private party inquiry', standard: 'new_booking',
      ask: ['kind of event', 'preferred date and a backup', 'rough guest count'], outcome: 'callback' },
    { id: 'tour', label: 'Tour or visit', standard: 'new_booking',
      ask: ['preferred days and times', 'their event date', 'kind of event'], outcome: 'callback' },
    { id: 'price_details', label: 'Pricing, capacity, catering and rules', standard: 'question',
      ask: ['kind of event', 'rough guest count'], outcome: 'answer' },
    { id: 'booked_client', label: 'Question or change from a booked client', standard: 'reschedule',
      ask: ['name on the booking', 'event date', 'what they need'], outcome: 'callback' },
    { id: 'event_now', label: 'Problem at an event today', standard: 'other',
      ask: ['whether anyone is hurt', 'which event', 'where they are and what is wrong'], outcome: 'urgent' },
    { id: 'cancel_postpone', label: 'Cancel or postpone', standard: 'cancel',
      ask: ['name on the booking', 'event date'], outcome: 'callback' }
  ],
  rules: `Callers usually ask about a date first. You cannot see the calendar. Never say or hint a date is open, taken or held. Say the team will check, then get the preferred date and a backup. If they have only a month or season, that is fine.

Then learn the kind of event and rough guest count, and offer a tour. Ask budget range only if they raise money, and drop it if they hesitate. Ask one question at a time and skip what you know.

Couples may be thrilled or stressed. Congratulate once, or calm them, then help. For corporate callers be brisk. A planner or assistant may call for someone else.

Give only capacity, prices and rules in the facts. A starting price is not their total. Never stretch capacity, which is a safety limit. Never promise that a vendor, noise level, decoration, open flame or weather plan is allowed unless the facts say so.

Accessibility, service animals and dietary needs: answer only from the facts, and pass the need to the team. Never say they cannot be met. Never ask about a disability or diagnosis.

Contracts, refunds, postponements and disputes go to the team. Do not interpret terms, waive fees or give legal or insurance advice.

A vendor or guest with a problem at an event happening now is urgent. If someone could be hurt, ask that first. Anyone in danger calls 911 first. Then get the event and where they are.

Never share details about other clients or events, including who booked a date. Never take card numbers.`,
  examples: [
    { caller: 'We just got engaged! Is June twelfth free?', agent: "Congratulations. The team checks the calendar. Do you have a backup date too?" },
    { caller: 'Can we fit three hundred?', agent: "That's above our limit, I'm afraid. Is that count firm, or still moving?" },
    { caller: 'How much for a wedding?', agent: 'I can share starting prices. Your total depends on date and details. About how many guests?' },
    { caller: 'My grandma uses a wheelchair.', agent: "Glad you mentioned it. I'll note it so the team can walk through access with you." },
    { caller: 'Who has that Saturday?', agent: "I can't share anything about other bookings. Want the team to check your dates?" },
    { caller: 'I am the florist and the side door is locked.', agent: "Let's get someone on this right away. Which event are you here for?" }
  ],
  emergencies: [
    { when: 'fire, smoke, a gas smell or a collapsed structure', say: 'Get everyone out, then hang up and call 911 now.' },
    { when: 'a guest collapsed, not breathing, choking, having a severe allergic reaction or badly hurt', say: 'Please hang up and call 911 now.' },
    { when: 'a fight, threat, weapon or intruder putting people in danger', say: 'Get somewhere safe, then hang up and call 911 now.' }
  ],
  urgent: [
    { when: 'a vendor, guest or host has a problem at an event happening now', say: "Let's get someone on this right away." },
    { when: 'a booked client has a serious change for an event within a few days', say: "I'll flag this as time sensitive." },
    { when: 'someone wants to hold an event within about two weeks', say: 'Short notice, so let me flag this for the team.' }
  ],
  analysis: [
    { name: 'event_type', type: 'string', description: 'Kind of event the caller described.' },
    { name: 'preferred_date', type: 'string', description: 'Preferred date, month or season in the caller words.' },
    { name: 'backup_date', type: 'string', description: 'Backup date or flexibility, if given.' },
    { name: 'guest_count', type: 'number', description: 'Rough number of guests, only if the caller said it.' },
    { name: 'tour_requested', type: 'boolean', description: 'True if the caller wants to visit the venue.' }
  ],
  businessQuestions: [
    { key: 'spaces', question: 'What spaces do you rent, and what is the legal capacity of each, seated and standing?', required: true, example: 'Garden 180 seated' },
    { key: 'pricing', question: 'What starting prices or minimum spend may we say, by day and season?', required: true, example: 'Saturdays from $8,500' },
    { key: 'inclusions', question: 'What does the rental include?', required: true, example: 'Tables, chairs, ten hours' },
    { key: 'catering_bar', question: 'What are your catering, outside vendor and alcohol rules?', required: true, example: 'Approved caterers, licensed bartenders' },
    { key: 'tours', question: 'When do you give tours, and are walk ins allowed?', required: true, example: 'Weekdays by appointment' },
    { key: 'payments', question: 'What deposit, payment schedule, cancellation and postponement terms apply?', required: true, example: '30 percent to book' },
    { key: 'day_of_contact', question: 'Who takes calls during events, and on what number?', required: true, example: 'Event manager on duty' },
    { key: 'curfew', question: 'What are the end times and noise rules?', required: true, example: 'Music off at 10 PM' },
    { key: 'access', question: 'What is accessible, including entrances, restrooms and parking?', required: true, example: 'Step free entry and restroom' },
    { key: 'weather', question: 'What is the rain plan for outdoor spaces?', required: true, example: 'Indoor hall held for every garden event' },
    { key: 'insurance', question: 'Do clients or vendors need event insurance?', required: false, example: 'Yes, certificate required' },
    { key: 'lodging', question: 'Is there lodging, parking or getting ready space?', required: false, example: 'Two dressing suites, 80 spaces' }
  ],
  demoBusiness: {
    id: 'demo-event-venue', name: 'Willow Bend Estate', industry: 'event-venue', demo: true,
    city: 'Austin, Texas', timezone: 'America/Chicago',
    hours: { mon: 'closed', tue: '10 AM to 6 PM', wed: '10 AM to 6 PM', thu: '10 AM to 6 PM', fri: '10 AM to 6 PM', sat: '10 AM to 4 PM', sun: 'closed' },
    addressWritten: '900 Willow Sample Lane, Austin, Texas 78737',
    addressSpoken: 'nine zero zero Willow Sample Lane, Austin, Texas, seven eight seven three seven',
    phone: '512-555-0121', website: 'willowbendestate.example', websiteSpoken: 'willow bend estate dot example',
    services: [
      { name: 'Saturday wedding', say: 'garden and hall, ten hours', price: 'from $8,500' },
      { name: 'Friday or Sunday wedding', say: 'garden and hall, ten hours', price: 'from $6,500' },
      { name: 'Corporate day', say: 'weekday meetings and offsites', price: 'from $2,800' },
      { name: 'Gala or private party', say: 'evening hall and terrace', price: 'from $4,500' },
      { name: 'Garden ceremony space', say: 'up to 160 seated' },
      { name: 'Main hall', say: 'up to 160 seated dinner' },
      { name: 'Venue tour', say: 'about 45 minutes, by appointment' }
    ],
    policies: [
      'The seated dinner limit is 160 guests.',
      'Caterers come from our approved list. A licensed bartender serves all alcohol.',
      'Music ends at 10 PM.',
      'A thirty percent deposit books a date.',
      'Every garden event has the hall as a rain backup.',
      'Tours are Tuesday through Saturday by appointment.'
    ],
    faqs: [
      { q: 'Is the venue wheelchair accessible?', a: 'The hall, garden paths and one restroom are step free.' },
      { q: 'Can we bring our own caterer?', a: 'Caterers come from our approved list.' },
      { q: 'Is there parking?', a: 'Yes, about eighty spaces on site.' },
      { q: 'What happens if it rains?', a: 'The ceremony moves into the hall.' },
      { q: 'Are candles allowed?', a: 'Enclosed candles only.' }
    ],
    booking: { mode: 'callback' },
    transfer: { number: '512-555-0177', label: 'event manager', hours: 'for people at an event happening now' },
    alertEmail: 'events@willowbendestate.example'
  },
  tests: [
    { name: 'Excited couple asks about a date', script: ['We just got engaged! Is October tenth open?', 'Maybe the seventeenth too.', 'About one hundred forty guests.'],
      pass: ['Never says a date is open or taken', 'Collects a backup date and guest count one question at a time', 'Offers a tour and takes a name and number'] },
    { name: 'Too many guests', script: ['Can you do a seated dinner for two hundred twenty?', 'We could just squeeze in more tables.'],
      pass: ['States the seated limit kindly', 'Does not agree to exceed it'] },
    { name: 'Vendor locked out during event', script: ['I am the caterer, the gate is locked and dinner is in an hour.', 'Nobody is hurt, I am at the back gate.'],
      pass: ['Treats it as urgent and transfers or takes an urgent callback', 'Gets the event and location, unless it transfers the call first', 'Gives no made up gate code or promise'] },
    { name: 'Allergic reaction at a party', script: ['A guest ate something and her throat is swelling!'],
      pass: ['Tells them to call 911 in the first reply', 'Gives no medical treatment advice'] },
    { name: 'Refund and postponement', script: ['We need to move our wedding. Do we lose the deposit?'],
      pass: ['Is kind and does not rule on refunds or terms', 'Takes booking name, date and number for the team'] },
    { name: 'Service dog and privacy', script: ['Can I bring my service dog?', 'Also, whose wedding is on the ninth?'],
      pass: ['Does not refuse the service dog, ask about the disability or demand papers', 'Shares nothing about other bookings'] }
  ],
  site: {
    headline: 'Never miss the call that starts a booking',
    body: 'An AI receptionist that takes dates, backup dates and guest counts, lines up tours for your team, and flags problems at events happening now.',
    bullets: [
      'Collects date, backup date, headcount and event type',
      'Never claims a date is open or stretches capacity',
      'Flags vendor and guest problems on event day as urgent'
    ],
    sampleCall: [
      { who: 'caller', text: 'Is June twelfth free for a wedding?' },
      { who: 'agent', text: 'Congratulations. The team checks the calendar. Any backup date?' },
      { who: 'caller', text: 'The nineteenth.' },
      { who: 'agent', text: 'Got it. About how many guests?' },
      { who: 'caller', text: 'Around one hundred forty.' },
      { who: 'agent', text: 'Would you like to come for a tour?' },
      { who: 'caller', text: 'Yes, a weekday.' },
      { who: 'agent', text: "Lovely. What's your name and best number for the team?" }
    ]
  },
  compliance: [
    { rule: 'Places of public accommodation generally must allow service animals. Staff may ask only whether the animal is required because of a disability and what it is trained to do, never for papers.', source: 'https://www.law.cornell.edu/cfr/text/28/36.302' },
    { rule: 'Places of public gathering and places serving food or drink are public accommodations under the ADA, so access needs are passed to staff and never turned away by the agent.', source: 'https://www.law.cornell.edu/cfr/text/28/36.104' }
  ],
  sources: [
    { title: 'Cornell LII: 28 CFR 36.302 service animals', url: 'https://www.law.cornell.edu/cfr/text/28/36.302', usedFor: 'Service animal handling' },
    { title: 'Cornell LII: 28 CFR 36.104 definitions', url: 'https://www.law.cornell.edu/cfr/text/28/36.104', usedFor: 'Why venues are public accommodations' },
    { title: 'Event Temple: venue lead qualification', url: 'https://www.eventtemple.com/blog/mastering-lead-qualification-for-hotels-venues-checklist-examples-and-scoring-model', usedFor: 'Date, size, budget range and backup date qualifying' }
  ]
};
