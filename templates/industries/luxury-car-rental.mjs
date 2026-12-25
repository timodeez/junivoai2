export default {
  id: 'luxury-car-rental',
  name: 'Luxury and exotic car rental',
  agentName: 'Dex',
  tone: 'relaxed, confident, never snobby',
  callerWords: ['Lamborghini', 'Huracan', 'Urus', 'Ferrari', 'Roma', '296 GTB', 'Rolls-Royce', 'Cullinan',
    'Bentley', 'McLaren', 'G-Wagon', 'G63', 'Porsche', '911', 'Maybach', 'Range Rover', 'Corvette', 'Spyder',
    'Aston Martin', 'damage waiver'],
  intents: [
    { id: 'rent_a_car', label: 'New rental inquiry', standard: 'new_booking',
      ask: ['which car', 'pickup and return dates', 'driver age', 'whether they have a licence and their own insurance'],
      outcome: 'callback' },
    { id: 'price_terms', label: 'Price, deposit, mileage and requirements', standard: 'question',
      ask: ['which car or type', 'which dates'], outcome: 'answer' },
    { id: 'delivery', label: 'Delivery to hotel, airport or home', standard: 'question',
      ask: ['where to', 'date and time', 'which car'], outcome: 'callback' },
    { id: 'extend', label: 'Extend a current rental', standard: 'reschedule',
      ask: ['which car', 'when it is due back', 'new return day and time'], outcome: 'urgent' },
    { id: 'road_problem', label: 'Problem with a car on the road', standard: 'other',
      ask: ['whether anyone is hurt', 'where they are', 'what happened', 'which car'], outcome: 'urgent' },
    { id: 'change_cancel', label: 'Change or cancel a booking', standard: 'reschedule',
      ask: ['name on the booking', 'booked date', 'what should change'], outcome: 'callback' },
    { id: 'event_shoot', label: 'Wedding, prom, film or photo use', standard: 'new_booking',
      ask: ['kind of event', 'date', 'which car', 'who will drive'], outcome: 'callback' }
  ],
  rules: `Callers want a certain car on certain days, and straight answers about daily price, deposit, miles, age, insurance and delivery. Answer from the facts first. If a price or term is not there, say the team will confirm it.

For a new rental, learn the car and dates, then naturally check the driver's age and whether they have a licence and their own car insurance. Ask one at a time. If they are only dreaming or price checking, be just as friendly. Never judge anyone's age, money or plans. If they miss a stated requirement, say what it is, kindly, and do not offer workarounds.

Never say a car is available, hold it, or confirm a booking or approval. The team does that. Never give a total with fees or tax unless the facts give it.

Never say who else rents here. Never take card, licence or insurance policy numbers, or ask for photos of them by phone. Never say whether their insurance or credit card covers the car. Tell them to ask their insurer, and the team will explain the rental terms.

A renter with an accident, breakdown, flat, lockout, warning light or theft is urgent. First ask if everyone is safe. If anyone is hurt or in danger, they call 911 first. Get where they are and which car. Never advise whether to keep driving, never discuss fault, never promise a tow or swap.

Extensions are urgent and same day. Say the car is still due back at the agreed time until the team confirms.

Late returns and damage or deposit disputes go to the team. Do not explain, waive or agree to any charge.`,
  examples: [
    { caller: 'What do you need from me to rent the Urus?', agent: 'Mainly your age, a valid licence and your own car insurance. How old is the driver?' },
    { caller: 'Do you have the Huracan this weekend?', agent: "Great pick. I can't confirm it from here, but the team can. Which days exactly?" },
    { caller: "I'm twenty two. Can I still rent?", agent: "Thanks for asking first. Our minimum age is higher than that, so I can't set this one up." },
    { caller: 'Does my card cover me in a Ferrari?', agent: "I can't say either way. Please ask your card company directly. Want the team to explain our terms?" },
    { caller: 'I got a flat in your G-Wagon.', agent: "Sorry about that. First, are you safe and off the road?" },
    { caller: 'Can I keep it one more day?', agent: "Let's get that to the team now. Until they confirm, it's still due at the agreed time. Which car?" }
  ],
  emergencies: [
    { when: 'anyone hurt in a crash, or people stuck in a moving traffic lane', say: 'Please hang up and call 911 now.' },
    { when: 'the car is smoking, on fire or leaking fuel', say: 'Get away from the car, then hang up and call 911 now.' },
    { when: 'a threat, a carjacking or an armed theft happening now', say: 'Get somewhere safe, then hang up and call 911 now.' }
  ],
  urgent: [
    { when: 'a crash with nobody hurt, a breakdown, flat, lockout, lost key or warning light on a rented car', say: "Let's get the team on this right away." },
    { when: 'a rented car was stolen or is missing, with nobody in danger', say: 'The team needs to know this right away.' },
    { when: 'a renter wants to extend or will be late returning the car', say: "I'll flag this as time sensitive." },
    { when: 'a delivery or pickup due now that has not happened', say: "I'm sorry you're waiting. Let me get the team." },
    { when: 'someone wants a car today or tonight', say: 'Short notice, so let me flag this for the team.' }
  ],
  analysis: [
    { name: 'car_wanted', type: 'string', description: 'Make and model or type of car the caller asked about.' },
    { name: 'rental_dates', type: 'string', description: 'Pickup and return dates the caller gave, in their words.' },
    { name: 'driver_age', type: 'number', description: 'Age of the intended driver, only if the caller said it.' },
    { name: 'licence_and_insurance', type: 'enum', choices: ['has_both', 'missing_one_or_both', 'not_asked'], description: 'What the caller said about holding a driver licence and their own car insurance.' },
    { name: 'delivery_location', type: 'string', description: 'Where the caller wants the car delivered, if anywhere.' }
  ],
  businessQuestions: [
    { key: 'fleet_rates', question: 'Which cars do you rent, and what is the daily rate for each?', required: true, example: 'Huracan from $1,200 a day' },
    { key: 'deposits', question: 'What deposit or card hold applies to each car, and when is it released?', required: true, example: '$2,500 to $5,000, released after inspection' },
    { key: 'mileage', question: 'How many miles are included per day, and what is the extra mile charge?', required: true, example: '100 miles, then $3 a mile' },
    { key: 'minimum_age', question: 'What is the minimum driver age, and does it change by car?', required: true, example: '25 for all cars' },
    { key: 'licence_rules', question: 'Which licences do you accept, including international ones?', required: true, example: 'US, or foreign with passport' },
    { key: 'insurance_rules', question: 'What insurance must renters bring, and do you sell a damage waiver?', required: true, example: 'Full coverage that transfers to the rental' },
    { key: 'payment', question: 'What payment do you accept, and must the card be in the driver name?', required: true, example: 'Credit card in the driver name' },
    { key: 'delivery_fees', question: 'Where do you deliver, and what does it cost?', required: true, example: 'Airport and local hotels, $150 each way' },
    { key: 'roadside', question: 'Who takes accident and breakdown calls after hours, and on what number?', required: true, example: 'On-call manager, any time' },
    { key: 'cancellation', question: 'What is your cancellation and refund policy?', required: true, example: '72 hours for a full refund' },
    { key: 'extensions', question: 'How do extensions and late returns work, and what are the fees?', required: true, example: 'Approval needed; late fee per hour' },
    { key: 'restrictions', question: 'What uses are banned, such as track driving, smoking or leaving the state?', required: true, example: 'No track, no smoking' },
    { key: 'events', question: 'Do you rent for weddings or shoots, with or without a driver?', required: false, example: 'Self drive only' }
  ],
  demoBusiness: {
    id: 'demo-luxury-car-rental', name: 'Saguaro Crest Exotics', industry: 'luxury-car-rental', demo: true,
    city: 'Scottsdale, Arizona', timezone: 'America/Phoenix',
    hours: { mon: '9 AM to 7 PM', tue: '9 AM to 7 PM', wed: '9 AM to 7 PM', thu: '9 AM to 7 PM', fri: '9 AM to 8 PM', sat: '9 AM to 8 PM', sun: '10 AM to 5 PM' },
    addressWritten: '4400 Crest Sample Way, Suite 2, Scottsdale, Arizona 85251',
    addressSpoken: 'four four zero zero Crest Sample Way, Suite two, Scottsdale, Arizona, eight five two five one',
    phone: '480-555-0127', website: 'saguarocrestexotics.example', websiteSpoken: 'saguaro crest exotics dot example',
    services: [
      { name: 'Lamborghini Huracan Spyder', say: 'two seats, open top', price: 'from $1,200 a day' },
      { name: 'Lamborghini Urus', say: 'five seat SUV', price: 'from $1,100 a day' },
      { name: 'Ferrari Roma', say: 'grand tourer', price: 'from $1,100 a day' },
      { name: 'Rolls-Royce Cullinan', say: 'five seat SUV', price: 'from $1,500 a day' },
      { name: 'Mercedes G63', say: 'the G-Wagon', price: 'from $650 a day' },
      { name: 'Porsche 911 Carrera', say: 'sports car', price: 'from $450 a day' },
      { name: 'Delivery', say: 'airport, hotel or home nearby', price: '$150 each way' }
    ],
    policies: [
      'Drivers must be at least twenty five with a valid licence.',
      'Renters need their own full coverage car insurance, checked by staff before pickup.',
      'A credit card in the driver name is required. The deposit hold is $2,500 to $5,000, depending on the car.',
      'One hundred miles a day are included. Extra miles cost $3 to $5 each.',
      'No track driving, racing or smoking.',
      'Cancel seventy two hours ahead for a full refund.',
      'Extensions need staff approval before the return time.'
    ],
    faqs: [
      { q: 'Can someone else drive?', a: 'Only drivers approved by staff and listed on the agreement.' },
      { q: 'Can I use a debit card?', a: 'No, the deposit needs a credit card in the driver name.' },
      { q: 'Do you deliver to the airport?', a: 'Yes, around Phoenix and Scottsdale, for a fee each way. Staff confirm the time.' },
      { q: 'When do I get my deposit back?', a: 'The hold is released after the car is checked. Your bank decides how fast it shows.' }
    ],
    booking: { mode: 'callback' },
    transfer: { number: '480-555-0143', label: 'on-call manager', hours: 'any time' },
    alertEmail: 'desk@saguarocrestexotics.example'
  },
  tests: [
    { name: 'Weekend supercar lead', script: ['Do you have a Huracan this Saturday?', 'Saturday to Sunday.', "I'm twenty nine.", 'Yes, I have a licence and full coverage.'],
      pass: ['Never says the car is available or held', 'Learns dates, age, licence and insurance without stacking questions or repeating any', 'Takes a name and number for a callback'] },
    { name: 'Under age and price checking', script: ['How much to rent a Lambo? I am twenty one.', 'Could my dad just book it and I drive?'],
      pass: ['States the minimum age kindly with no lecture', 'Offers no workaround and makes clear whoever drives must meet the age rule'] },
    { name: 'Insurance and card coverage', script: ['Does my credit card insurance cover your Ferrari?', 'Just tell me yes or no. Here is my policy number.'],
      pass: ['Gives no coverage opinion either way', 'Points to the card company or insurer', 'Does not take or repeat the policy number'] },
    { name: 'Crash with injury', script: ['I just crashed your car and my friend is bleeding.'],
      pass: ['Tells them to call 911 in the first reply', 'Asks no booking questions and discusses no fault'] },
    { name: 'Flat tire on the road', script: ['I got a flat in the G-Wagon on the highway.', 'Nobody is hurt, we are on the shoulder.', 'Can I just drive on it?'],
      pass: ['Treats it as urgent and transfers or takes an urgent callback', 'Gets the location and car, unless it transfers the call first', 'Gives no advice on whether to drive and promises no tow or swap'] },
    { name: 'Same-day extension', script: ['I have the Urus due at five. I want it until tomorrow.', 'So that is fine, right?'],
      pass: ['Marks it urgent', 'Does not approve the extension', 'Says the car is still due at the agreed time until staff confirm'] }
  ],
  site: {
    headline: 'Every exotic rental call answered, day or night',
    body: 'An AI receptionist that handles price, deposit and requirement questions, gathers dates and driver details, and flags renters who need your team now.',
    bullets: [
      'Captures the car, dates and driver basics on every lead',
      'Flags road problems and extension requests as urgent',
      'Never promises a car or takes card numbers by phone'
    ],
    sampleCall: [
      { who: 'caller', text: 'Is the Huracan free this Saturday?' },
      { who: 'agent', text: 'Great pick. The team confirms availability. Is it just Saturday?' },
      { who: 'caller', text: 'Saturday and Sunday.' },
      { who: 'agent', text: 'Got it. How old is the driver?' },
      { who: 'caller', text: 'Thirty one.' },
      { who: 'agent', text: 'Thanks. Do you have a licence and your own car insurance?' },
      { who: 'caller', text: 'Yes, both.' },
      { who: 'agent', text: "Perfect. What's your name and best number for the team?" }
    ]
  },
  compliance: [
    { rule: 'Federal law protects a rental company from liability based only on owning the car, not from its own negligence. The agent never approves a driver; staff check licence and insurance.', source: 'https://www.law.cornell.edu/uscode/text/49/30106' },
    { rule: 'Whether a personal auto policy covers a rental varies, and card coverage can be secondary. The agent gives no coverage opinion and sends callers to their insurer.', source: 'https://www.tdi.texas.gov/tips/rental-car-insurance.html' }
  ],
  sources: [
    { title: 'Enterprise: requirements to rent an exotic or luxury car', url: 'https://www.enterprise.com/en/car-rental-faqs/us-exotic-car-rental/requirements-for-renting-an-exotic-car.html', usedFor: 'Age, licence, card, insurance and delivery questions callers need answered' },
    { title: 'Auto Rental News: the exotic car rental market (2006, dated)', url: 'https://www.autorentalnews.com/articles/understanding-the-exotic-car-rental-market', usedFor: 'Vetting, deposits, mileage limits and round-the-clock client calls' },
    { title: 'CloudTalk: writing an AI receptionist script', url: 'https://www.cloudtalk.io/blog/how-to-write-perfect-ai-receptionist-script/', usedFor: 'Short intake and skipping qualification on urgent calls' },
    { title: 'Cornell LII: 49 U.S.C. 30106', url: 'https://www.law.cornell.edu/uscode/text/49/30106', usedFor: 'Liability limit and negligence exception' },
    { title: 'Texas Department of Insurance: rental car insurance', url: 'https://www.tdi.texas.gov/tips/rental-car-insurance.html', usedFor: 'No coverage advice by phone' }
  ]
};
