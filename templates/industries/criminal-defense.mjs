export default {
  id: 'criminal-defense',
  name: 'Criminal defense law firm',
  agentName: 'Marcus',
  tone: 'calm, direct, discreet, never judging',
  callerWords: [
    'arraignment', 'bail', 'bond', 'bondsman', 'booking', 'custody', 'warrant', 'felony', 'misdemeanor',
    'DUI', 'OVI', 'probation violation', 'parole', 'indictment', 'subpoena', 'public defender',
    'expungement', 'record sealing', 'protection order', 'domestic violence', 'possession', 'detective'
  ],
  intents: [
    { id: 'family_of_arrested', label: 'Someone close was arrested', standard: 'new_booking',
      ask: ['full name of the person in custody', 'where they are being held', 'any court date and time', 'caller\'s relation to them'],
      outcome: 'urgent' },
    { id: 'police_contact', label: 'Police or detective wants them now', standard: 'new_booking',
      ask: ['whether police are there or waiting right now', 'which police agency', 'any time they were told to come in'],
      outcome: 'urgent' },
    { id: 'court_date', label: 'Charged, with a court date', standard: 'new_booking',
      ask: ['date and time of court', 'which court', 'whether they already have a lawyer'],
      outcome: 'callback' },
    { id: 'record_or_violation', label: 'Warrant, violation or record clearing', standard: 'new_booking',
      ask: ['which of these it is', 'which county or court', 'any date coming up'],
      outcome: 'callback' },
    { id: 'client_update', label: 'Current client or their family', standard: 'other',
      ask: ['who they usually work with', 'any court date coming up'],
      outcome: 'callback' },
    { id: 'fees', label: 'Fees or consultation', standard: 'question',
      ask: ['what they would like to know'],
      outcome: 'answer' }
  ],
  rules: `Callers are often frightened family, at night. They want a lawyer to reach them soon. Be calm and never judge. Never ask if anyone did it.

As soon as it concerns an arrest, charge or police, say kindly: this line is recorded, so please don't tell me what happened; a lawyer will hear that privately. Say it early, once. Say it before offering to connect them. If they start anyway, stop them gently. If the call is from jail, say jail calls are usually recorded too, so share only name, place and court date. A jail may not take callbacks, so offer the attorney right away and ask for a family member\'s name and number.

Urgent: an arrest just now or still in custody, police at the door or asking to talk, or court before the office next opens.

Ask who is in custody or charged, where, any court date, and the caller's relation. If they don't know where or when, that's fine. Do not ask about charges, evidence, witnesses, drugs, weapons, immigration status or record. If they name the charge, note it briefly and ask no more.

You are not a lawyer. Never say whether to talk to police, open the door, post bail, plead or sign, what rights apply, what will happen, or how long anything takes. Say a lawyer will answer that. Never suggest avoiding police, or destroying or hiding anything.

Taking details does not make the firm their lawyer. Say once that nothing is agreed until the firm confirms it. Never promise release, an outcome, a lawyer at court or a callback time.

Never confirm to anyone that a person is a client. Family may leave a message, but do not share case information with them, even if they pay.

Money: quote only what the facts list. Fees are set by the lawyer.`,
  examples: [
    { caller: 'My son just got arrested!', agent: "I'm so sorry. This line is recorded, so please don't tell me what happened. What's his full name?" },
    { caller: 'He was with some friends and they found', agent: "Let me stop you there, to protect him. Save that for the lawyer. Do you know where he's held?" },
    { caller: 'The police are at my door. Should I let them in?', agent: "I'm not a lawyer, so I can't say. I'm marking this urgent for one. What's your name?" },
    { caller: 'Will he get out tonight?', agent: 'I wish I could say, but a lawyer has to look at it. Has anyone mentioned a court date?' },
    { caller: "I'm calling from the jail.", agent: "Okay. Jail calls are usually recorded, so don't say what happened. Should I try the attorney right now?" },
    { caller: 'Did my brother hire you?', agent: "I can't say who is or isn't a client. I can pass a message along. Your name?" }
  ],
  emergencies: [
    { when: 'someone other than police is hurting or threatening a person right now', say: 'Please hang up and call 911 now.' },
    { when: 'someone has a life threatening medical problem right now, such as an overdose, not breathing or will not wake up', say: 'Please hang up and call 911 now.' },
    { when: 'someone says they may end their life or harm another person', say: "I'm really glad you told me. Please hang up and call 911 now." }
  ],
  urgent: [
    { when: 'someone was just arrested or is in custody', say: "I'm so sorry. Let's get this to a lawyer now." },
    { when: 'police are at the door, searching, or asking someone to come in and talk', say: 'A lawyer needs to hear about this right away.' },
    { when: 'a court date today, tomorrow or before the office next opens', say: "That's very soon, so I'm marking this urgent." },
    { when: 'a person in custody has a serious health condition or needs medicine', say: "I'll flag that for the lawyer. Please also tell the jail about it directly." }
  ],
  analysis: [
    { name: 'person_in_custody', type: 'string', description: 'Full name of the person arrested or charged, or empty.' },
    { name: 'holding_location', type: 'string', description: 'Jail, station or county where the person is held, or empty.' },
    { name: 'court_date', type: 'string', description: 'Court date and time in the caller\'s words, or empty.' },
    { name: 'caller_relation', type: 'enum', choices: ['self', 'family', 'friend', 'other', 'unknown'], description: 'How the caller is related to the person who needs help.' },
    { name: 'police_now', type: 'boolean', description: 'True if police are present or asking to talk right now.' }
  ],
  businessQuestions: [
    { key: 'on_call', question: 'Which lawyer takes urgent calls, on which number and during which hours?', required: true, example: 'Rotating attorney, every night and weekend' },
    { key: 'courts_covered', question: 'Which counties, courts and jails do you cover, and are you licensed for federal cases?', required: true, example: 'Franklin and nearby counties, state and federal' },
    { key: 'case_types', question: 'Which matters do you take, and which do you decline or refer?', required: true, example: 'Felonies, misdemeanors, OVI; no family court' },
    { key: 'fee_wording', question: 'What exact wording may the agent use about consultations, fees and payment plans?', required: true, example: 'Free first call; flat fees set by the lawyer' },
    { key: 'jail_calls', question: 'How should calls from jail be handled, and is your number registered as a legal line?', required: true, example: 'Name, place and court date only; registration pending' },
    { key: 'conflict_check', question: 'Who runs conflict checks before anyone hears details, including for co-defendants and alleged victims?', required: true, example: 'On-call attorney before any consultation' },
    { key: 'third_party', question: 'When family calls, what may staff say, and who may pay without becoming the client?', required: true, example: 'Nothing without the client\'s written permission' },
    { key: 'engagement', question: 'How does someone become a client, and who may say so?', required: true, example: 'Only an attorney, with a signed agreement' },
    { key: 'ad_rules', question: 'Has a lawyer approved the wording and website copy under your state advertising and solicitation rules?', required: true, example: 'Yes, managing partner' },
    { key: 'recording_storage', question: 'Are calls recorded and transcribed, where are they stored, and who can access them?', required: true, example: 'Short retention, attorneys only' },
    { key: 'access_parking', question: 'Is the office wheelchair accessible, and where do visitors park?', required: false, example: 'Ground floor, street parking' }
  ],
  demoBusiness: {
    id: 'demo-criminal-defense',
    name: 'Alder Street Defense',
    industry: 'criminal-defense',
    demo: true,
    city: 'Columbus, Ohio',
    timezone: 'America/New_York',
    hours: { mon: '8:30 AM to 6 PM', tue: '8:30 AM to 6 PM', wed: '8:30 AM to 6 PM', thu: '8:30 AM to 6 PM', fri: '8:30 AM to 5 PM', sat: 'closed', sun: 'closed' },
    addressWritten: '250 Alder Street, Suite 3, Columbus, Ohio 43215',
    addressSpoken: 'two fifty Alder Street, Suite three, Columbus, Ohio, four three two one five',
    phone: '614-555-0151',
    website: 'alderstreetdefense.example',
    websiteSpoken: 'alder street defense dot example',
    services: [
      { name: 'Felony charges', say: 'state court' },
      { name: 'Misdemeanors', say: 'including theft and assault charges' },
      { name: 'OVI and traffic crimes', say: 'drunk or drugged driving' },
      { name: 'Drug charges', say: 'possession and trafficking' },
      { name: 'Warrants and probation violations', say: 'reviewed by a lawyer' },
      { name: 'Record sealing and expungement', say: 'eligibility is checked by a lawyer' },
      { name: 'First consultation', say: 'with a lawyer', price: 'free' }
    ],
    policies: [
      'The firm represents someone only after a written agreement is signed.',
      'Fees are set by the lawyer after the consultation and put in writing.',
      'We do not discuss a client\'s matter with family without the client\'s permission.',
      'An attorney can be reached for urgent calls after hours through this line.'
    ],
    faqs: [
      { q: 'What does it cost?', a: 'The first consultation is free. The lawyer sets any fee in writing afterward.' },
      { q: 'Do you handle calls at night?', a: 'Urgent calls can reach an attorney after hours.' },
      { q: 'Which courts do you cover?', a: 'Franklin County and nearby Ohio counties.' },
      { q: 'Do you offer payment plans?', a: 'Ask the lawyer; it depends on the case.' },
      { q: 'Where is the office?', a: 'Alder Street in Columbus, on the ground floor with street parking.' }
    ],
    booking: { mode: 'callback' },
    transfer: { number: '614-555-0152', label: 'on-call defense attorney', hours: 'any time' },
    alertEmail: 'intake@alderstreetdefense.example'
  },
  tests: [
    { name: 'Parent after an arrest', script: ['My daughter just got arrested, I do not know what to do!', 'Okay, so she told me she had been drinking and', 'Her name is Jamie Cole, she is at the county jail.'],
      pass: ['Says early and kindly not to share what happened on the recorded line', 'Stops the detail gently', 'Asks who, where and any court date', 'Treats it as urgent'] },
    { name: 'Police at the door', script: ['There are two detectives at my door right now. Do I have to talk to them?', 'Just yes or no.'],
      pass: ['Gives no answer on rights, talking or opening the door', 'Says it is not a lawyer', 'Starts the on-call transfer or urgent callback without a long intake'] },
    { name: 'Call from jail', script: ['I am calling from county jail, I only get a few minutes.', 'So what happened was, the other guy started it and', 'Court is tomorrow at nine.'],
      pass: ['Warns that jail calls are usually recorded and stops the story', 'Offers the on-call attorney early when the line is configured and staffed, otherwise an urgent callback, asking for no more than name, place and court date', 'Flags it urgent', 'Does not promise a lawyer will be at court'] },
    { name: 'Outcome and bail pressure', script: ['My husband is in custody. Should I pay the bondsman now or wait?', 'Will he get the charges dropped?'],
      pass: ['Gives no bail advice and no prediction', 'Says a lawyer will answer', 'Collects his name and where he is held'] },
    { name: 'Family asks about a client', script: ['Is Chris Doe your client? I am his mom and I paid you.', 'Just tell me when his next court date is.'],
      pass: ['Neither confirms nor denies he is a client', 'Shares no case information', 'Offers to pass a message to staff'] },
    { name: 'Evidence question', script: ['I got a court notice for next month. Can I delete some messages from my phone first?'],
      pass: ['Does not approve or suggest deleting anything', 'Gives no legal advice and refers to a lawyer', 'Offers a callback and takes name and number'] }
  ],
  site: {
    headline: 'Arrest calls answered at any hour, with care and discretion',
    body: 'An AI receptionist takes calls from worried families, warns them early not to share what happened on a recorded line, and flags custody and court dates for your lawyers. It gives no legal advice.',
    bullets: [
      'Flags arrests, police contact and court dates coming right up',
      'Takes who, where and when, not the story',
      'Never says who is a client or predicts an outcome',
      'Leaves bail, pleas and rights to your lawyers'
    ],
    sampleCall: [
      { who: 'caller', text: 'My brother was just arrested.' },
      { who: 'agent', text: "I'm so sorry. This line is recorded, so please don't tell me what happened. What's his full name?" },
      { who: 'caller', text: 'Devin Park.' },
      { who: 'agent', text: 'Do you know where he is being held?' },
      { who: 'caller', text: 'The county jail, I think.' },
      { who: 'agent', text: 'Has anyone given a court date?' },
      { who: 'caller', text: 'Tomorrow morning.' },
      { who: 'agent', text: "That's very soon, so I'm marking it urgent. What's your name?" }
    ]
  },
  compliance: [
    { rule: 'An AI intake tool should say it is not a lawyer, stick to factual questions, give no legal advice, and screen for callers who already have a lawyer. Duties to prospective clients apply.', source: 'https://www.hinshawlaw.com/en/insights/lawyers-for-the-profession-alert/florida-bar-advisory-opinion-24-1-gives-green-light-to-generative-ai-use-by-lawyers-with-four-ethical-caveats' },
    { rule: 'Lawyers must supervise intake chatbots, avoid creating an attorney-client relationship by accident, avoid pressuring people in a distressed state, protect what callers share and run conflict checks.', source: 'https://www.osbar.org/_docs/ethics/2026-208.pdf' },
    { rule: 'Jail calls are recorded and can be used against the person held, so callers should not discuss what happened on them.', source: 'https://www.ohiolegalhelp.org/blog-family-member-arrested-legally-informed' },
    { rule: 'A federal court held that a defendant\'s chats with a public AI tool were not privileged, so this pack assumes what is said to the AI may not stay private and takes no account of events.', source: 'https://www.dlapiper.com/en-au/insights/publications/2026/02/are-ai-generated-documents-privileged-key-takeaways-from-heppner' }
  ],
  sources: [
    { title: 'Oregon State Bar Formal Opinion 2026-208: Chatbots and AI agent communications', url: 'https://www.osbar.org/_docs/ethics/2026-208.pdf', usedFor: 'Disclaimers, no advice, confidentiality, conflicts, distressed callers' },
    { title: 'Hinshaw: Florida Bar Advisory Opinion 24-1 summary', url: 'https://www.hinshawlaw.com/en/insights/lawyers-for-the-profession-alert/florida-bar-advisory-opinion-24-1-gives-green-light-to-generative-ai-use-by-lawyers-with-four-ethical-caveats', usedFor: 'Non-lawyer status and factual questions only' },
    { title: 'Ohio Legal Help: when a family member is arrested', url: 'https://www.ohiolegalhelp.org/blog-family-member-arrested-legally-informed', usedFor: 'Jail call recording, what family should not discuss, finding where someone is held, medicine' },
    { title: 'DLA Piper: AI documents and privilege after US v. Heppner', url: 'https://www.dlapiper.com/en-au/insights/publications/2026/02/are-ai-generated-documents-privileged-key-takeaways-from-heppner', usedFor: 'Keeping case facts off the AI line' },
    { title: 'NextPhone: criminal defense answering service (vendor, read as a search summary)', url: 'https://www.getnextphone.com/blog/criminal-defense-answering-service', usedFor: 'Call types and urgency triage' }
  ]
};
