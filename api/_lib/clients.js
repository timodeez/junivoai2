// Who may sign in to the dashboard and which client's data each login reaches.
//
// SkinPress keeps its original PORTAL_* settings and its original saved record.
// Every other client is one entry in PORTAL_CLIENTS, a JSON list. `npm run client:new`
// prints the entry for a new business. An entry with any problem is switched off as a
// whole and never partly trusted, and a problem in one entry never affects the others.

export const FIRST_CLIENT = 'skinpress';

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const AGENT = /^agent_[A-Za-z0-9_-]{2,154}$/;
const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
const LABEL = /^[^\u0000-\u001f\u007f<>]{1,60}$/;
const label = value => typeof value === 'string' && LABEL.test(value) && value.trim().length > 0;
const LINKS = ['book', 'manage', 'packages', 'social', 'meta', 'calls', 'chats'];
const LANGUAGES = ['EN', 'KO'];

const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const emailOf = (v) => (typeof v === 'string' ? v.trim().toLowerCase() : '');
const split = (v) => String(v ?? '').split(',').map((s) => s.trim());

function need(ok) {
  if (!ok) throw new TypeError('Invalid client entry');
}

function timeZone(value = 'America/Los_Angeles') {
  need(typeof value === 'string');
  new Intl.DateTimeFormat('en-US', { timeZone: value }); // throws on an unknown zone
  return value;
}

function offers(value) {
  need(value===undefined || Array.isArray(value));
  const codes = new Set();
  return list(value).map((o) => {
    need(object(o) && typeof o.code==='string' && /^[A-Z0-9]{2,12}$/.test(o.code) && !codes.has(o.code) && label(o.name)
      && Number.isInteger(o.n) && o.n > 0 && Number.isFinite(o.price) && o.price >= 0 && typeof o.word==='string' && /^[A-Z0-9]{2,20}$/.test(o.word));
    codes.add(o.code);
    return { code: o.code, name: o.name, n: o.n, price: o.price, word: o.word };
  });
}

function firstClient(env) {
  const retell = 'https://dashboard.retellai.com/' + encodeURIComponent(env.PORTAL_RETELL_ORG);
  return {
    id: FIRST_CLIENT, name: 'SkinPress MedSpa', phone: '(562) 356-7154', kind: 'clinic', bookingSystem: 'Boulevard',
    timeZone: 'America/Los_Angeles', languages: ['EN', 'KO'], drafts: true,
    emails: split(env.PORTAL_EMAILS).map(emailOf).filter(Boolean),
    voice: split(env.PORTAL_VOICE_IDS).map((id, i) => ({ id, language: i === 0 ? 'EN' : 'KO' })),
    // Both phone agents must be listed, or the call list is marked partial.
    voiceCount: 2,
    sms: String(env.PORTAL_SMS_ID ?? '').trim(),
    links: {
      book: 'https://skinpressmedspa.com/#book-now', manage: 'https://blvd.app/@skinpressmedspa/login',
      packages: 'https://skinpressmedspa.com/packages/',
      social: 'https://app.manychat.com/' + encodeURIComponent(env.PORTAL_MANYCHAT_ID) + '/cms',
      meta: 'https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=' + encodeURIComponent(env.PORTAL_META_ID),
      calls: retell + '/call-history', chats: retell + '/chat-history',
    },
    offers: [
      { code: 'SP01', name: 'LaseMD Ultra', n: 3, price: 1300, word: 'ULTRA' },
      { code: 'SP02', name: 'PicoSure Pro', n: 3, price: 1800, word: 'PICO' },
      { code: 'SP03', name: 'PicoSure Pro', n: 5, price: 2500, word: 'FIVE' },
    ],
    contacts: false, records: 'desk', quota: 'draft-quota',
  };
}

function addedClient(entry) {
  // Compare the same string identity for routing, membership and storage.
  // RegExp.test alone coerces arrays, which could alias another desk's path.
  need(object(entry) && typeof entry.id==='string' && ID.test(entry.id) && entry.id.length <= 40 && entry.id !== FIRST_CLIENT && label(entry.name));
  const emails = list(entry.emails).map(emailOf);
  need(emails.length > 0 && emails.every((e) => EMAIL.test(e)));
  const voice = list(entry.voice).map((v) => {
    need(object(v) && typeof v.id==='string' && AGENT.test(v.id) && LANGUAGES.includes(v.language ?? 'EN'));
    return { id: v.id, language: v.language ?? 'EN' };
  });
  need(voice.length > 0 && voice.length <= 10);
  need(entry.sms == null || (typeof entry.sms==='string' && AGENT.test(entry.sms)));
  const links = {};
  need(entry.links===undefined || object(entry.links));
  for (const [name, url] of Object.entries(entry.links ?? {})) {
    need(LINKS.includes(name) && typeof url === 'string');
    const target = new URL(url);
    need(target.protocol === 'https:' && !target.username && !target.password);
    links[name] = target.href;
  }
  for (const value of [entry.phone, entry.kind, entry.bookingSystem]) need(value == null || label(value));
  return {
    id: entry.id, name: entry.name, phone: entry.phone ?? '', kind: entry.kind ?? 'business',
    bookingSystem: entry.bookingSystem ?? 'your booking system', timeZone: timeZone(entry.timezone),
    languages: LANGUAGES.filter((l) => voice.some((v) => v.language === l)), drafts: entry.drafts === true,
    emails, voice, ...(entry.sms ? { sms: entry.sms } : {}), links, offers: offers(entry.offers),
    contacts: true, records: 'desk-' + entry.id, quota: 'draft-quota-' + entry.id,
  };
}

function entries(env) {
  if (!env.PORTAL_CLIENTS) return [];
  try {
    const parsed = JSON.parse(env.PORTAL_CLIENTS);
    if (Array.isArray(parsed)) return parsed;
  } catch { /* reported below without the content */ }
  console.error('PORTAL_CLIENTS is not a valid JSON list');
  return [];
}

/** All usable clients. Logins, agents and ids are never shared: the later entry is switched off. */
export function loadClients(env = process.env) {
  const clients = [firstClient(env)];
  const used = (pick) => new Set(clients.flatMap(pick));
  const agentsOf = (c) => [...c.voice.map((v) => v.id), ...(c.sms ? [c.sms] : [])];
  entries(env).forEach((entry, index) => {
    try {
      const client = addedClient(entry);
      const own = agentsOf(client);
      need(new Set(own).size === own.length && new Set(client.emails).size === client.emails.length);
      need(!used((c) => [c.id]).has(client.id));
      need(!client.emails.some((e) => used((c) => c.emails).has(e)));
      need(!own.some((a) => used(agentsOf).has(a)));
      clients.push(client);
    } catch {
      console.error('PORTAL_CLIENTS entry ' + (index + 1) + ' is invalid and switched off');
    }
  });
  return clients;
}

export const clientFor = (clients, email) => (email && clients.find((c) => c.emails.includes(email))) || null;

/** Once there are other clients, only SkinPress's own agents may use the default alert route. */
export function mayUseDefaultRoute(env, agentId) {
  if (!String(env.PORTAL_CLIENTS ?? '').trim()) return true;
  return Boolean(agentId) && firstClient(env).voice.some((v) => v.id === agentId);
}

/** Added clients have no Retell login, so their dashboard shows who to call back. */
export const seesContacts = (env, agentId) => loadClients(env).some((c) => c.contacts && c.voice.some((v) => v.id === agentId));

/** What the browser may know about its own client. Never includes emails or agent ids. */
export function publicConfig(client, env = process.env) {
  const link = (name) => client.links[name] ?? '';
  return {
    clinic: client.name, phone: client.phone, writable: true, bookingSystem: client.bookingSystem,
    timeZone: client.timeZone, languages: client.languages,
    channels: ['Call', ...(client.sms == null ? [] : ['SMS']), 'Instagram', 'Facebook'],
    draftsEnabled: client.drafts && !!env.OPENAI_API_KEY?.trim(),
    book: link('book'), manage: link('manage'), packages: link('packages'), social: link('social'),
    meta: link('meta'), calls: link('calls'), chats: link('chats'),
    offers: client.offers,
  };
}
