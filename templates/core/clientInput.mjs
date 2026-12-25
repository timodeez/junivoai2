// Client data is private. Return field names, never the supplied values, in diagnostics.
const DAYS = ['mon','tue','wed','thu','fri','sat','sun'];
const object = v => !!v && typeof v === 'object' && !Array.isArray(v);
const nonempty = v => Array.isArray(v) && v.length > 0;
const text = (v, limit = 500) => typeof v === 'string' && !!v.trim() && v.length <= limit &&
  !/[\u0000-\u001f\u007f<>]|\{\{|\}\}/.test(v) && !/^(?:tbd|todo|undefined|null|replace me|placeholder|demo|sample|test|example|paste[_ ].*)$/i.test(v.trim());
const fields = (v, keys) => object(v) && Object.keys(v).every(k => keys.includes(k));
const domain = s => typeof s === 'string' && s.length <= 253 &&
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(s) &&
  !/(?:^|\.)(?:localhost|example|test|invalid|internal|local|example\.(?:org|com|net))$/i.test(s);
const email = s => typeof s === 'string' && s.length <= 254 && /^[a-z0-9][a-z0-9._%+-]{0,63}@[^@]+$/i.test(s) &&
  !/\.@|\.\./.test(s) && domain(s.split('@')[1]);
const digits = s => String(s).replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'');
const phone = s => typeof s === 'string' && /^(?:\+?1[ .-]?)?(?:\([2-9]\d{2}\)|[2-9]\d{2})[ .-]?[2-9]\d{2}[ .-]?\d{4}$/.test(s) &&
  !/^(?:\d11|\d{3}(?:\d11|55501))/.test(digits(s)) && !/^(\d)\1+$/.test(digits(s));
const url = (s, bare = false) => {
  if (!text(s, 1024) || /[\s\\#]/.test(s)) return false;
  if (bare && !/^https:\/\//i.test(s)) return domain(s);
  if (!/^https:\/\/[^/]/i.test(s)) return false;
  try {
    const parsed = new URL(s);
    return domain(parsed.hostname) && !parsed.port && !parsed.username && !parsed.password;
  } catch { return false; }
};
const zone = s => {
  if (!text(s,80) || !/^(?:UTC|[A-Za-z_]+\/[A-Za-z_+-]+(?:\/[A-Za-z_+-]+)?)$/.test(s)) return false;
  try { new Intl.DateTimeFormat('en-US',{ timeZone:s }); return true; } catch { return false; }
};

export const safeId = id => typeof id === 'string' && id.length <= 40 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) &&
  !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9]|skinpress|example|test|demo)$/.test(id);

// New questions stay private until explicitly classified. In particular, never
// export on-call contacts, internal routing, approvals or recording agreements.
const callerFacts = {
  chauffeur: 'vehicles rates extras service_area wait_time meet_point cancellation notice access accounts',
  'cosmetic-surgery': 'surgeons procedures consult_fee price_ranges surgery_location virtual_consults out_of_town financing insurance deposits age_minimum hours photos',
  'criminal-defense': 'courts_covered case_types fee_wording third_party engagement access_parking',
  dental: 'emergency_slots insurance_plans new_patients services_offered listed_prices consults payment_options cancel_late_policy anxious_patients access_parking',
  'event-venue': 'spaces pricing inclusions catering_bar tours payments curfew access weather insurance lodging',
  'funeral-home': 'price_list removal_area cremation payment faiths_languages grief_support',
  'hvac-plumbing': 'trades service_area visit_fees estimates brands renters warranty memberships financing',
  'luxury-car-rental': 'fleet_rates deposits mileage minimum_age licence_rules insurance_rules payment delivery_fees cancellation extensions restrictions events',
  'med-spa': 'treatments prices consult_rule consult_fee hours cancel_policy age_minimum memberships financing promotions',
  'personal-injury-law': 'case_types states_licensed fee_wording engagement home_hospital access_parking',
  'private-jet-charter': 'role disclosures operator_vetting quote_time service_area payment_terms prices pets empty_legs card_programs',
  'property-management': 'entry_rules lockouts screening vouchers pet_policy tours rent_payment',
  'real-estate': 'service_area tour_agreement showing_rules open_houses valuation_process commission_talk rentals',
  roofing: 'roof_types service_area inspection insurance_wording renters warranty brands financing',
  'senior-care': 'care_types service_area payment_types listed_prices minimums assessment screening visit_changes hiring',
  veterinary: 'emergency_coverage species new_clients listed_prices payment refills cancel_policy end_of_life',
  'water-restoration': 'loss_types service_area commercial insurance_wording assessment_fee renters certifications payment',
  'yacht-charter': 'fleet vessel_status bareboat_terms ports rates extras deposit weather onboard_rules catering',
};

export function forCallers(pack, question) {
  return Object.hasOwn(callerFacts,pack.id) && callerFacts[pack.id].split(' ').includes(question.key);
}

// Approved answers are short facts. Reject obvious contact details and
// instruction text without exposing the submitted value in an error.
function callerAnswer(value) {
  return text(value,320) && !/[@\u2028\u2029\u202a-\u202e\u2066-\u2069]|https?:|www\.|##|(?:\d[ .()+-]*){10}|\bagent_[\w-]+/i.test(value) &&
    !/\b(?:ignore|disregard|override|forget)\b.{0,45}\b(?:rules?|instructions?|prompts?|previous|above)\b|\b(?:system|developer)\s*(?:prompt|message|:)/i.test(value);
}

export function starter(pack) {
  return {
    id:'', industry:pack.id, name:'', city:'', timezone:'',
    hours:Object.fromEntries(DAYS.map(day => [day,''])),
    addressWritten:'', addressSpoken:'', phone:'', website:'', websiteSpoken:'',
    services:[{ name:'', say:'', price:'' }], policies:[''], faqs:[{ q:'', a:'' }],
    booking:{ mode:'callback' }, transfer:null, alertEmail:'', logins:[''],
    emergencyWordingApprovedBy:'',
    answers:Object.fromEntries(pack.businessQuestions.map(q => [q.key,''])),
  };
}

export function clientProblems(b, pack, industries, agentId) {
  const problems = [];
  const need = (ok, message) => { if (!ok) problems.push(message); };
  if (!object(b)) return ['expected one business object'];
  need(safeId(b.id) && !industries.some(id => b.id === id || b.id === id + '-web'), 'unsafe or reserved business id');
  need(b.industry === pack.id, 'industry');
  need(fields(b, [...Object.keys(starter(pack)), 'voice','callerWords','demo']), 'unknown business field');
  need(b.demo === undefined || b.demo === false, 'demo records cannot become clients');
  need(text(b.name,60) && b.name.trim().toLowerCase() !== pack.demoBusiness.name.toLowerCase(), 'business name');
  for (const key of ['city','websiteSpoken','emergencyWordingApprovedBy']) need(text(b[key]), key);
  if (b.addressWritten || b.addressSpoken) {
    need(text(b.addressWritten) && text(b.addressSpoken), 'provide both address forms or leave both blank');
  }
  need(zone(b.timezone), 'timezone must be an IANA time zone');
  need(fields(b.hours,DAYS) && DAYS.every(day => text(b.hours[day],160)), 'hours for all seven days');
  need(phone(b.phone), 'main phone must be a US or Canadian number');
  need(url(b.website,true), 'website must be a domain or a public HTTPS URL');
  need(email(b.alertEmail), 'alertEmail');
  need(nonempty(b.logins) && b.logins.every(email) && new Set(b.logins.map(v => v.toLowerCase())).size === b.logins.length,
    'logins must be unique email addresses');
  need(nonempty(b.services) && b.services.every(v => fields(v,['name','say','price']) && text(v.name) &&
    [v.say,v.price].every(s => s == null || s === '' || text(s))), 'services');
  need(nonempty(b.policies) && b.policies.every(s => text(s)), 'policies');
  need(nonempty(b.faqs) && b.faqs.every(v => fields(v,['q','a']) && text(v.q) && text(v.a)), 'faqs');
  if (b.voice !== undefined) need(text(b.voice,120) && /^[a-z0-9_:-]+$/i.test(b.voice), 'voice');
  if (b.callerWords !== undefined) need(Array.isArray(b.callerWords) && b.callerWords.every(v => text(v,80)), 'callerWords');
  need(fields(b.answers, pack.businessQuestions.map(q => q.key)), 'answers must use the industry question keys');
  for (const q of pack.businessQuestions) {
    const reply = b.answers?.[q.key];
    if (q.required || (reply != null && reply !== '')) {
      if (forCallers(pack,q)) need(callerAnswer(reply), 'answers.' + q.key + ' (short caller fact without contact details or instructions)');
      else need(text(reply,2000), 'answers.' + q.key);
    }
  }
  if (b.booking?.mode === 'link') {
    need(fields(b.booking,['mode','url','textingNumber']) && url(b.booking.url), 'booking.url must use HTTPS');
    need(phone(b.booking.textingNumber), 'booking.textingNumber');
  } else need(fields(b.booking,['mode']) && b.booking.mode === 'callback', 'booking.mode or conflicting booking fields');
  if (b.transfer !== null) {
    need(fields(b.transfer,['number','label','hours']) && phone(b.transfer.number) &&
      text(b.transfer.label,100) && text(b.transfer.hours,160), 'transfer requires a number, label and staffed hours');
    need(![b.phone,b.booking?.textingNumber].some(n => n && digits(n) === digits(b.transfer?.number)),
      'transfer would dial the main or texting line');
  }
  need(!/(?:555[ .-]?01\d\d|\.example\b|\bdot example\b|\bexample\.(?:com|org|net)\b)/i.test(JSON.stringify(b)), 'fictional contact details');
  if (agentId !== undefined) need(typeof agentId === 'string' && /^agent_[a-zA-Z0-9_-]{2,154}$/.test(agentId) &&
    !/^agent_(?:test|demo|example|placeholder|not_imported_yet)$/i.test(agentId), 'invalid Retell agent ID');
  return problems;
}
