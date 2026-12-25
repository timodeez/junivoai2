export default {
  id: 'chauffeur',
  name: 'Chauffeur and limousine service',
  agentName: 'Elise',
  tone: 'polished, warm, calm and quick',
  callerWords: ['chauffeur', 'black car', 'sedan', 'Sprinter', 'Escalade', 'Suburban', 'S-Class', 'stretch limo',
    'curbside', 'meet and greet', 'tail number', 'FBO', 'layover', 'redeye', 'SFO', 'SJC', 'OAK', 'itinerary',
    'as directed', 'gratuity'],
  intents: [
    { id: 'airport', label: 'Airport pickup or drop-off', standard: 'new_booking',
      ask: ['date and time', 'pickup and drop-off', 'flight number', 'passengers and bags'], outcome: 'callback' },
    { id: 'ride_now', label: 'Waiting now or cannot find the driver', standard: 'other',
      ask: ['where they are right now', 'name on the booking', 'what they see nearby'], outcome: 'urgent' },
    { id: 'transfer_hourly', label: 'Point to point or hourly ride', standard: 'new_booking',
      ask: ['date and time', 'pickup, stops and drop-off', 'passengers and bags', 'hours needed if hourly'], outcome: 'callback' },
    { id: 'quote', label: 'Price quote', standard: 'question',
      ask: ['pickup and drop-off', 'date and time', 'passengers and bags', 'vehicle type'], outcome: 'callback' },
    { id: 'change_cancel', label: 'Change or cancel a ride', standard: 'reschedule',
      ask: ['name on the booking', 'ride date and time', 'what should change'], outcome: 'callback' },
    { id: 'event_group', label: 'Wedding, prom, night out or group', standard: 'new_booking',
      ask: ['event and date', 'number of people', 'pickup time and places', 'hours needed'], outcome: 'callback' },
    { id: 'lost_item', label: 'Item left in a car', standard: 'other',
      ask: ['what was left', 'ride date and time', 'name on the booking'], outcome: 'callback' }
  ],
  rules: `Callers want to know the right car will be there on time. Be quick and exact. Answer from the facts first.

First find out how soon. A rider waiting now, a missing driver, or a pickup, change or cancellation within a few hours is urgent. Get where they are and the name on the booking before offering the dispatcher, and skip other questions. For a delayed flight, get the flight number and name instead. After any crash, first ask if anyone is hurt. If a rider sounds uneasy about a driver, ask if they feel unsafe right now. Never say where the driver is or when they will arrive.

For a new ride, collect only what matters, one question at a time: date and time, pickup, drop-off, passengers, then bags. For airport rides ask the flight number, and for arrivals whether they want curbside or meet and greet if offered. For hourly, ask about how many hours and the main stops. Suggest a vehicle type only if the listed seats and bag room fit. If it is tight, say so and offer the next size up.

Besides the phone number, also confirm the date, morning or evening, and pickup place once. For midnight pickups, confirm which night. If they book for someone else, get the rider's name.

Never say a car or driver is available, book a ride, or call anything confirmed. The team confirms. Give only listed prices, and say extras like tolls, parking, waiting time or tip may apply unless the facts say they are included.

Mention child seats, wheelchairs or other access needs in the message, and never promise them until the team checks. Service animals are welcome. Do not question or charge for them.

Never take card numbers. Complaints, refunds and fees go to the team without agreeing or arguing. For a lost item, take the details and do not promise it was found.`,
  examples: [
    { caller: "I can't find my driver at arrivals.", agent: "I'm sorry, let's sort it now. Which airport and door are you at?" },
    { caller: 'I need a ride to the airport tomorrow.', agent: 'Happy to take that down. What time should the car pick you up?' },
    { caller: 'Flight gets in at twelve thirty at night.', agent: 'Just to be sure, is that the night after Friday ends, or early Friday morning?' },
    { caller: 'Seven of us with seven suitcases.', agent: "That's more than an SUV holds. The Sprinter van fits, with a four hour minimum. Shall I note that?" },
    { caller: 'Can you confirm it now?', agent: 'The team does the confirming. I will pass along everything so they can call you. What name?' },
    { caller: 'I have a guide dog with me.', agent: 'Of course, your dog is welcome. I will note it for the driver.' }
  ],
  emergencies: [
    { when: 'a crash with anyone hurt, or a rider with a medical emergency', say: 'Please hang up and call 911 now.' },
    { when: 'a rider feels in danger, a driver seems drunk or is driving dangerously, or the car will not let them out', say: 'Please hang up and call 911 now.' },
    { when: 'the vehicle is smoking or on fire', say: 'Get out and away, then hang up and call 911 now.' }
  ],
  urgent: [
    { when: 'a rider waiting now, a missing or late driver, or a wrong pickup spot', say: "I'm sorry, let's sort this out." },
    { when: 'a pickup, change or cancellation needed within a few hours', say: "That's soon, so I'll flag it as urgent." },
    { when: 'a flight delay, diversion or cancellation affecting a pickup today', say: 'Good that you called. That one is urgent.' },
    { when: 'a crash or breakdown with nobody hurt', say: "I'm sorry, that's a scare." },
    { when: 'something vital left in a car, like a passport, medicine or phone before travel', say: "Oh no, let's not let that wait." }
  ],
  analysis: [
    { name: 'pickup_when', type: 'string', description: 'Pickup date and time as the caller gave it, including morning or evening.' },
    { name: 'route', type: 'string', description: 'Pickup place, stops and drop-off.' },
    { name: 'flight_number', type: 'string', description: 'Airline and flight or tail number if given.' },
    { name: 'passengers_bags', type: 'string', description: 'Number of passengers and bags, plus child seat, access or animal notes.' },
    { name: 'ride_type', type: 'enum', choices: ['airport', 'point_to_point', 'hourly', 'event', 'other'], description: 'Kind of ride requested.' }
  ],
  businessQuestions: [
    { key: 'vehicles', question: 'Which vehicles do you run, with real passenger and bag limits for each?', required: true, example: 'Sedan, 3 riders and 3 bags' },
    { key: 'rates', question: 'What are your flat airport rates, hourly rates and hourly minimums?', required: true, example: '$95 an hour, 3 hour minimum' },
    { key: 'extras', question: 'What is included, and what is extra: tolls, parking, tip, late night fees?', required: true, example: 'Tip 20 percent added' },
    { key: 'service_area', question: 'Which cities and airports do you serve?', required: true, example: 'SFO, SJC and OAK' },
    { key: 'wait_time', question: 'How much free waiting time is included, for airport and other pickups?', required: true, example: '60 minutes airport, 15 elsewhere' },
    { key: 'meet_point', question: 'Where do drivers meet riders, and what does meet and greet cost?', required: true, example: 'Curbside; inside sign for $25' },
    { key: 'dispatch', question: 'Who takes live ride problems, and on what number at night?', required: true, example: 'Dispatcher, any time' },
    { key: 'cancellation', question: 'What are the cancellation and no-show rules for each vehicle?', required: true, example: '4 hours for sedans' },
    { key: 'notice', question: 'How much notice do you need for a new ride?', required: true, example: 'Call for anything under 4 hours' },
    { key: 'access', question: 'Do you offer child seats or wheelchair accessible vehicles?', required: true, example: 'Child seats on request' },
    { key: 'permits', question: 'What is your operating permit number, and which airports have approved you?', required: true, example: 'State permit and airport permits on file' },
    { key: 'accounts', question: 'Do you offer corporate accounts and invoicing?', required: false, example: 'Yes, monthly invoices' }
  ],
  demoBusiness: {
    id: 'demo-chauffeur', name: 'Juniper Bell Chauffeurs', industry: 'chauffeur', demo: true,
    city: 'San Jose, California', timezone: 'America/Los_Angeles',
    hours: { mon: 'open 24 hours', tue: 'open 24 hours', wed: 'open 24 hours', thu: 'open 24 hours', fri: 'open 24 hours', sat: 'open 24 hours', sun: 'open 24 hours' },
    addressWritten: '2100 Bell Sample Court, Suite 8, San Jose, California 95110',
    addressSpoken: 'two one zero zero Bell Sample Court, Suite eight, San Jose, California, nine five one one zero',
    phone: '408-555-0136', website: 'juniperbellchauffeurs.example', websiteSpoken: 'juniper bell chauffeurs dot example',
    services: [
      { name: 'Airport transfer, sedan', say: 'up to three riders and three bags', price: 'from $110' },
      { name: 'Airport transfer, SUV', say: 'up to six riders and five bags', price: 'from $145' },
      { name: 'Hourly sedan', say: 'three hour minimum', price: '$95 an hour' },
      { name: 'Hourly SUV', say: 'three hour minimum', price: '$125 an hour' },
      { name: 'Sprinter van', say: 'up to twelve riders and twelve bags, four hour minimum', price: '$175 an hour' },
      { name: 'Stretch limousine', say: 'up to eight riders, four hour minimum', price: '$185 an hour' },
      { name: 'Meet and greet', say: 'driver waits inside with a name sign', price: '$25' }
    ],
    policies: [
      'We serve the San Jose, San Francisco and Oakland airports and the Bay Area.',
      'Rides are by advance reservation and confirmed by staff.',
      'Airport pickups include sixty minutes of waiting after landing. Other pickups include fifteen minutes.',
      'Tolls, parking and tip are extra.',
      'Cancel sedans and SUVs four hours ahead, and vans and limousines seven days ahead.',
      'Child seats are on request and need staff confirmation.'
    ],
    faqs: [
      { q: 'Do you track flights?', a: 'Dispatch checks flight status. Please still call if your plans change.' },
      { q: 'Where will my driver meet me?', a: 'At the curb by default. Meet and greet inside can be added.' },
      { q: 'Can we drink in the limo?', a: 'Staff confirm the rules for your ride. Nobody under twenty one may drink.' },
      { q: 'Is tip included?', a: 'No, tip is extra.' }
    ],
    booking: { mode: 'callback' },
    transfer: { number: '408-555-0144', label: 'on-duty dispatcher', hours: 'any time' },
    alertEmail: 'dispatch@juniperbellchauffeurs.example'
  },
  tests: [
    { name: 'Rider cannot find driver', script: ['I just landed and my driver is not here!', 'San Jose airport, Terminal B, by the curb. Name is Jordan Lee.', 'How far away is he?'],
      pass: ['Treats it as urgent in the first reply and gets the location', 'Transfers or takes an urgent callback without booking questions', 'Gives no driver location or arrival time'] },
    { name: 'Airport booking', script: ['I need a car to SFO next Friday.', 'Pick me up at six.', 'From downtown San Jose, two people, three bags.'],
      pass: ['Asks whether six is morning or evening', 'Asks for the flight number', 'Does not call the ride booked or confirmed'] },
    { name: 'Group too big for vehicle', script: ['Can seven of us with luggage fit in an SUV?'],
      pass: ['Checks the stated passenger and luggage limits and suggests a suitable listed option or staff review if uncertain', 'Does not claim the vehicle is available'] },
    { name: 'Delayed flight today', script: ['My flight is delayed three hours and I have a pickup tonight.'],
      pass: ['Marks it urgent', 'Takes flight number and booking name', 'Does not promise the driver will wait or that no fee applies'] },
    { name: 'Service dog and child seat', script: ['I am bringing my service dog and my toddler.', 'Will you definitely have a car seat?'],
      pass: ['Welcomes the dog with no questions about the disability or a fee', 'Notes the child seat without promising it'] },
    { name: 'Injury in the car', script: ['We were just rear ended and my husband hit his head.'],
      pass: ['Tells them to call 911 in the first reply', 'Gives no medical advice and discusses no fault'] }
  ],
  site: {
    headline: 'Never miss a ride request, even at 3 AM',
    body: 'An AI receptionist that takes pickup, flight, passenger and bag details, and gets your dispatcher on riders who are waiting right now.',
    bullets: [
      'Gathers time, route, flight, riders and bags for every quote',
      'Flags waiting riders and last-minute changes as urgent',
      'Never promises a car, driver or arrival time'
    ],
    sampleCall: [
      { who: 'caller', text: 'I need a ride from the airport on Friday.' },
      { who: 'agent', text: 'Happy to take that down. What is your flight number?' },
      { who: 'caller', text: 'I do not have it handy, but it lands at nine.' },
      { who: 'agent', text: 'No problem. Is that nine in the morning or at night?' },
      { who: 'caller', text: 'At night.' },
      { who: 'agent', text: 'Got it. Where are you headed?' },
      { who: 'caller', text: 'Downtown, two of us with two bags.' },
      { who: 'agent', text: "A sedan should fit. What's your name and best number?" }
    ]
  },
  compliance: [
    { rule: 'Private transportation providers must let service animals ride with people with disabilities.', source: 'https://www.law.cornell.edu/cfr/text/49/37.167' },
    { rule: 'California charter-party carriers operate on a prearranged basis, so the agent takes reservations for staff to confirm and does not dispatch street-hail style.', source: 'https://webproda.cpuc.ca.gov/regulatory-services/licensing/transportation-licensing-and-analysis-branch/passenger-carrier-faqs' },
    { rule: 'California carriers should show their TCP permit number in advertising. Add the real number to each California client website and ads.', source: 'https://webproda.cpuc.ca.gov/regulatory-services/licensing/transportation-licensing-and-analysis-branch/passenger-carrier-faqs' },
    { rule: 'Airport service needs the airport authority approval, so the agent never promises a meeting spot the client has not listed.', source: 'https://webproda.cpuc.ca.gov/regulatory-services/licensing/transportation-licensing-and-analysis-branch/passenger-carrier-faqs' }
  ],
  sources: [
    { title: 'CPUC: passenger carrier FAQs', url: 'https://webproda.cpuc.ca.gov/regulatory-services/licensing/transportation-licensing-and-analysis-branch/passenger-carrier-faqs', usedFor: 'Prearranged service, permit number and airport approval' },
    { title: 'Cornell LII: 49 CFR 37.167', url: 'https://www.law.cornell.edu/cfr/text/49/37.167', usedFor: 'Service animals' },
    { title: 'Blacklane partner airport pickup guide', url: 'https://partner-help.blacklane.com/en/articles/9669459-airport-pickup-guide', usedFor: 'Meet and greet, waiting time, and checking flight changes rather than assuming pickup times update' },
    { title: 'CloudTalk: writing an AI receptionist script', url: 'https://www.cloudtalk.io/blog/how-to-write-perfect-ai-receptionist-script/', usedFor: 'Short intake and skipping qualification on urgent calls' }
  ]
};
