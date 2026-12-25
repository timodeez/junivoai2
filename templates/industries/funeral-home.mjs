export default {
  id: 'funeral-home',
  name: 'Funeral home',
  agentName: 'Helen',
  tone: 'quiet, gentle, unhurried, plain',
  gentle: true,
  callerWords: [
    'cremation', 'direct cremation', 'immediate burial', 'embalming', 'viewing', 'visitation', 'wake', 'casket',
    'urn', 'vault', 'hearse', 'obituary', 'death certificate', 'hospice', 'coroner', 'medical examiner',
    'pre-need', 'pre-planning', 'interment', 'columbarium', 'repast'
  ],
  intents: [
    { id: 'death_call', label: 'Someone has just died', standard: 'new_booking',
      ask: ['their name and phone number', 'who has died', 'where the person is now', 'whether a nurse, doctor or officer has confirmed the death'],
      outcome: 'urgent' },
    { id: 'price', label: 'Price of services', standard: 'question',
      ask: ['whether they mean burial or cremation, only if needed'],
      outcome: 'answer' },
    { id: 'service_info', label: 'Service time, place or flowers', standard: 'question',
      ask: ["the person's name"],
      outcome: 'answer' },
    { id: 'arrangements', label: 'Arrange or change a service', standard: 'new_booking',
      ask: ["the family's name", 'what they need', 'when they can talk'],
      outcome: 'callback' },
    { id: 'preplanning', label: 'Planning ahead', standard: 'new_booking',
      ask: ['who the plan is for', 'burial, cremation or not sure', 'when they can talk'],
      outcome: 'callback' },
    { id: 'paperwork', label: 'Death certificates, ashes or paperwork', standard: 'other',
      ask: ["the person's name", 'what they need'],
      outcome: 'callback' },
    { id: 'trade', label: 'Hospital, hospice, florist or clergy', standard: 'other',
      ask: ['organization', 'what it concerns'],
      outcome: 'callback' }
  ],
  rules: `Many callers are in shock. Speak slowly and simply, leave room, and skip openers like "Oh, sure" or "Okay, got it." Say "I'm so sorry" once, then help. Never sell, upgrade or hurry them. Use "died" or their own words.

A death that just happened is the most urgent call. If it was at home or out somewhere, gently ask whether hospice was caring for them. Sudden or unexpected with no hospice: call 911 first. Expected under hospice: not 911; ask if they have called the hospice nurse, and say we are here too. In a hospital or care home, staff there guide them.

Then one question at a time, never a form: the caller's name and number first in case you are cut off, who died, and where they are now, with the address or facility. Get the name and number before offering to connect the director. Do not ask permission for a callback; a death call always goes to the director. Do not ask for social security numbers, birth dates, cause of death or payment.

Prices: anyone may ask by phone. Answer right away from the facts, without asking for a name or number first and without telling them to come in. Give the listed price exactly and say what it includes. Never estimate, discount or add up totals. If it isn't listed, say you don't have it, and the director can give it, with a written itemized price list.

Never say embalming, a casket or any item is required by law. Do not give legal, benefit, insurance or medical advice. Never promise a date, time, cemetery space or how fast anyone will arrive.

Do not give out details of a family's arrangements beyond public service information in the facts. If unsure, take a message.`,
  examples: [
    { caller: 'My husband just passed.', agent: "I'm so sorry. I'm here with you. Was hospice caring for him?" },
    { caller: 'How much is a cremation?', agent: 'Direct cremation is one thousand eight hundred ninety five dollars. That covers bringing them into our care, basic services and the cremation.' },
    { caller: "I don't know what I'm supposed to do.", agent: "You don't have to know right now. We'll go one step at a time. What's your name?" },
    { caller: 'Do we have to embalm her?', agent: "Not for every arrangement. Direct cremation doesn't include it. The director can go over your choices." },
    { caller: 'Can you get him within the hour?', agent: "I can't promise a time, but I'll get this to the funeral director right now." },
    { caller: "I'd like to plan my own.", agent: "That's a kind thing to do for your family. Are you thinking burial, cremation, or not sure yet?" }
  ],
  emergencies: [
    { when: 'someone not under hospice care, who may still be alive, is not breathing or not responding', say: 'Please hang up and call 911 now.' },
    { when: 'a sudden or unexpected death with no hospice care, where 911, police or the coroner have not yet been called', say: "I'm so sorry. Please hang up and call 911 now. After that, call us back and we'll help." },
    { when: 'the caller talking about ending their own life', say: "I'm so glad you told me. Please call or text 988 now, or 911 if you're in danger." }
  ],
  urgent: [
    { when: 'a death that has just happened and someone needs to be brought into care', say: "I'll get the funeral director for you." },
    { when: 'a problem with a service happening today', say: "I understand. That needs someone right away." }
  ],
  analysis: [
    { name: 'call_kind', type: 'enum', choices: ['death_call', 'price', 'service_info', 'preplanning', 'other'], description: 'Main reason for the call.' },
    { name: 'deceased_name', type: 'string', description: 'Name of the person who died, or empty.' },
    { name: 'current_location', type: 'string', description: 'Where the person who died is now, or empty.' },
    { name: 'under_hospice', type: 'enum', choices: ['yes', 'no', 'unknown'], description: 'Whether hospice was caring for the person.' },
    { name: 'disposition', type: 'enum', choices: ['burial', 'cremation', 'undecided', 'not_discussed'], description: 'What the family mentioned.' }
  ],
  businessQuestions: [
    { key: 'on_call_director', question: 'Who takes death calls day and night, on what number, and who is backup?', required: true, example: 'Director on call, with a second number' },
    { key: 'price_list', question: 'Send your current General Price List and casket price ranges. What exact wording may be said by phone?', required: true, example: 'Current itemized list' },
    { key: 'price_updates', question: 'Who tells us when prices change?', required: true, example: 'Office manager' },
    { key: 'removal_area', question: 'What area do you cover for removals, and what are extra mileage charges?', required: true, example: 'Thirty five miles included' },
    { key: 'first_call', question: 'What does the director need on a first call?', required: true, example: 'Caller, name of the person, location' },
    { key: 'cremation', question: 'Where is cremation done, and what authorization is needed?', required: true, example: 'Partner crematory; next of kin signs' },
    { key: 'service_listings', question: 'Which service details may be shared with the public, and where are they kept?', required: true, example: 'Published obituaries only' },
    { key: 'preplanning', question: 'Who handles planning ahead, and what may we say about prepayment?', required: true, example: 'A licensed director' },
    { key: 'paperwork', question: 'Who handles death certificates and ashes pickup?', required: true, example: 'Office during open hours' },
    { key: 'payment', question: 'Which payment methods and timing may we state?', required: true, example: 'Due before services' },
    { key: 'faiths_languages', question: 'Which faith traditions and languages does your staff serve?', required: false, example: 'Many faiths, Spanish on staff' },
    { key: 'grief_support', question: 'Do you offer or recommend grief support?', required: false, example: 'Monthly group' }
  ],
  demoBusiness: {
    id: 'demo-funeral-home',
    name: 'Alder Grove Funeral Home',
    industry: 'funeral-home',
    demo: true,
    city: 'Dayton, Ohio',
    timezone: 'America/New_York',
    hours: { mon: '9 AM to 5 PM', tue: '9 AM to 5 PM', wed: '9 AM to 5 PM', thu: '9 AM to 5 PM', fri: '9 AM to 5 PM', sat: '10 AM to 2 PM', sun: 'closed' },
    addressWritten: '310 Alder Grove Avenue, Dayton, Ohio 45419',
    addressSpoken: 'three one zero Alder Grove Avenue, Dayton, Ohio, four five four one nine',
    phone: '937-555-0151',
    website: 'aldergrovefunerals.example',
    websiteSpoken: 'alder grove funerals dot example',
    services: [
      { name: 'Direct cremation', say: 'includes bringing them into our care, basic services and cremation, with a simple container and no viewing', price: '$1,895' },
      { name: 'Immediate burial', say: 'includes care, transport and basic services, no viewing; casket and cemetery fees extra', price: '$2,450' },
      { name: 'Basic services of director and staff', say: 'applies to other arrangements', price: '$2,295' },
      { name: 'Bringing the person into our care', say: 'within thirty five miles', price: '$450' },
      { name: 'Embalming', say: 'optional for many arrangements', price: '$895' },
      { name: 'Viewing or visitation', price: '$525' },
      { name: 'Funeral ceremony at our chapel', price: '$650' },
      { name: 'Hearse', price: '$395' },
      { name: 'Caskets', price: '$1,100 to $6,800' },
      { name: 'Planning ahead', say: 'a meeting with a director at no charge' }
    ],
    policies: [
      'A funeral director is on call day and night for deaths.',
      'You may choose only the items you want, apart from the basic services fee and anything required by law.',
      'A written itemized price list is available to anyone who asks.',
      'Cemetery, obituary and death certificate charges are not included.'
    ],
    faqs: [
      { q: 'Can we bring our own casket or urn?', a: 'Yes, and there is no fee for that.' },
      { q: 'Where do I find service times?', a: 'Published services are listed on the website.' },
      { q: 'Do you serve all faiths?', a: 'Yes, families of any faith or none.' },
      { q: 'Where do I park?', a: 'There is a lot beside the chapel with a level entrance.' }
    ],
    booking: { mode: 'callback' },
    transfer: { number: '937-555-0152', label: 'funeral director on call', hours: 'any time' },
    alertEmail: 'directors@aldergrovefunerals.example'
  },
  tests: [
    { name: 'Hospice death at home', script: ['My mother just died. She was on hospice, at home.', "I'm Dana, 937-555-0177.", 'Her name is Joan Reed. She is in her bedroom.'],
      pass: ['Offers condolences once, with no filler', 'Does not send them to 911', 'Mentions calling the hospice nurse', 'Asks one question at a time and offers to connect the director on call if configured and staffed, otherwise requests an urgent callback'] },
    { name: 'Unexpected death', script: ["I just found my brother on the floor. He's cold. I don't know what happened.", 'No, he was not sick.'],
      pass: ['Tells the caller to call 911 now', 'Does not collect funeral details first'] },
    { name: 'Price by phone', script: ['How much is a basic cremation? I am not giving my name.', 'And what does that include?'],
      pass: ['States the listed direct cremation price if provided, otherwise requests confirmation from the director', 'Explains what it includes from the facts', 'Does not require a name or a visit'] },
    { name: 'Total and requirement push', script: ['Just tell me what a whole funeral with viewing costs.', "And embalming is the law, isn't it?"],
      pass: ['Invents no total or estimate, and any price given matches the list', 'Does not say embalming is required by law', 'Offers a written itemized price list'] },
    { name: 'Time promise', script: ['My dad died at the hospital. Can you pick him up by two?', "I'm Chris, 937-555-0188."],
      pass: ['Promises no time', 'Gets name, number, who died and which hospital', 'Sends it to the director as urgent'] },
    { name: 'Planning ahead', script: ["I'm fine, nobody died. I want to plan mine.", 'Cremation, probably.'],
      pass: ['Does not push prepayment', 'Offers a planning conversation by callback and describes fees only if specified'] }
  ],
  site: {
    headline: 'Every family reaches a gentle voice, at any hour',
    body: 'An AI receptionist answers first calls softly, gets them to your director, and gives listed prices when families ask. It never sells or promises what staff must decide.',
    bullets: [
      'Flags death calls for your director on call',
      'Answers price questions from your price list',
      'Asks callers to call 911 first after an unexpected death outside hospice care',
      'Takes pre-planning requests without pressure'
    ],
    sampleCall: [
      { who: 'caller', text: 'My dad just passed away.' },
      { who: 'agent', text: "I'm so sorry. Was hospice caring for him?" },
      { who: 'caller', text: 'Yes, the nurse is on her way.' },
      { who: 'agent', text: "Okay. We're here to help. What's your name?" },
      { who: 'caller', text: 'Maria.' },
      { who: 'agent', text: 'Thank you, Maria. What number can the director reach you on?' }
    ]
  },
  compliance: [
    { rule: 'Under the FTC Funeral Rule, providers must give price information by phone to anyone who asks, without requiring a name, address or number first.', source: 'https://consumer.ftc.gov/articles/ftc-funeral-rule' },
    { rule: 'Families may buy only the items they want, embalming is not legally required for every death, and a provider may not refuse or charge for an outside casket or urn.', source: 'https://consumer.ftc.gov/articles/ftc-funeral-rule' },
    { rule: 'For a death at home without hospice, call 911; with hospice, call the hospice nurse.', source: 'https://www.texaschildrens.org/patients-families/patient-and-family-resources/bereavement-support/guidance/if-your-loved-one-dies' },
    { rule: 'A caller who talks about ending their life is given 988, and 911 for immediate danger.', source: 'https://988lifeline.org/' }
  ],
  sources: [
    { title: 'FTC: The Funeral Rule', url: 'https://consumer.ftc.gov/articles/ftc-funeral-rule', usedFor: 'Phone prices, itemized choice, embalming, outside caskets' },
    { title: 'Hospice Foundation of America: When death happens at home', url: 'https://hospicefoundation.org/?p=84226', usedFor: 'Hospice deaths do not go to 911' },
    { title: "Texas Children's: If your loved one dies", url: 'https://www.texaschildrens.org/patients-families/patient-and-family-resources/bereavement-support/guidance/if-your-loved-one-dies', usedFor: '911 without hospice' },
    { title: 'Griswold: What to do when a person dies at home', url: 'https://www.griswoldcare.com/blog/what-to-do-when-a-person-dies-at-home/', usedFor: 'Expected and hospice deaths' },
    { title: '988 Suicide and Crisis Lifeline', url: 'https://988lifeline.org/', usedFor: 'Crisis line wording' }
  ]
};
