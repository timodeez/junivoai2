// Two businesses on one dashboard. These tests sign in as one and try to reach the other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makePortal } from '../api/portal.js';
import { loadClients, clientFor, publicConfig } from '../api/_lib/clients.js';
import { createStore } from '../api/_lib/portalStore.js';
import { deskChange, needs } from '../src/pages/deskState.js';
import { handleRetellWebhook, routeFor, _resetSeen } from '../api/_lib/retellAlert.js';
import { sign } from 'retell-sdk';

const NOW = Date.UTC(2026, 11, 20, 18);
const SKIN = 'desk@skinpress.test';
const DENTAL = 'desk@harborlane.test';
const CARS = 'desk@crownline.test';
const dental = { id: 'harbor-lane', name: 'Harbor Lane Dental', phone: '619-555-0142', kind: 'dental office',
  timezone: 'America/New_York', emails: [DENTAL], voice: [{ id: 'agent_dental_01' }], drafts: true,
  links: { book: 'https://harborlane.test/book' },
  offers: [{ code: 'DN01', name: 'Whitening', n: 1, price: 300, word: 'SMILE' }] };
const cars = { id: 'crownline', name: 'Crownline Exotics', emails: [CARS], voice: [{ id: 'agent_cars_01' }], sms: 'agent_cars_sms' };
const base = {
  VERCEL: '1', VERCEL_ENV: 'production', PORTAL_SECRET: 'c'.repeat(64), PORTAL_EMAILS: SKIN,
  ALERT_EMAIL_FROM: 'signin@example.test', RESEND_API_KEY: 'unit-test-only', OPENAI_API_KEY: 'unit-test-only',
  SECRET_API_KEY_RETELL: 'fixture', PORTAL_VOICE_IDS: 'agent_skin_en,agent_skin_ko', PORTAL_SMS_ID: 'agent_skin_sms',
  PORTAL_MANYCHAT_ID: 'mc-private', PORTAL_META_ID: 'meta-private', PORTAL_RETELL_ORG: 'org-private',
  PORTAL_CLIENTS: JSON.stringify([dental, cars]),
};
const agents = ['agent_skin_en', 'agent_skin_ko', 'agent_dental_01', 'agent_cars_01'];

function quiet(fn) {
  const original = console.error;
  const lines = [];
  console.error = (...a) => lines.push(a.join(' '));
  try { return { value: fn(), lines }; } finally { console.error = original; }
}

function fixture(env = { ...base }) {
  const rows = new Map();
  const codes = new Map();
  const workspaces = new Map();
  const asked = [];
  const broken = new Set();
  const store = {
    async read(path) {
      if (broken.has(path)) throw new Error('unreadable');
      return structuredClone(rows.get(path) ?? { data: null, etag: null });
    },
    async write(path, data, etag) {
      if ((rows.get(path)?.etag ?? null) !== etag) throw Object.assign(new Error(), { code: 'conflict' });
      rows.set(path, { data: structuredClone(data), etag: (etag ?? 0) + 1 });
    },
  };
  const reply = (value) => ({ ok: true, json: async () => value });
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    if (url === 'https://api.resend.com/emails') { codes.set(body.to[0], body.text.match(/\b\d{8}\b/)[0]); return reply({}); }
    if (url === 'https://api.openai.com/v1/responses') {
      asked.push(body.instructions);
      return reply({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: 'A brighter smile starts here' }] }] });
    }
    asked.push(body.filter_criteria.agent.map((a) => a.agent_id));
    if (url.endsWith('/list-chats')) return reply({ items: [], has_more: false });
    // A provider that ignores the filter and returns every client's calls.
    return reply({ has_more: false, items: agents.map((agent_id, i) => ({ agent_id, call_id: 'call_' + i, call_type: 'phone_call',
      direction: 'inbound', call_status: 'ended', start_timestamp: NOW - 60000, call_analysis: { call_successful: true,
        custom_analysis_data: { needs_staff_followup: i > 1, callback_confirmed: true, caller_name: 'Caller ' + agent_id, callback_number: '1-619-555-010' + i, service: 'cleaning' } } })) });
  };
  let clock = NOW;
  const handler = makePortal({ env, store, fetchImpl, now: () => clock });
  async function send(body, cookie = '', workspace = workspaces.get(cookie)) {
    const res = { headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
      status(n) { this.code = n; return this; }, json(data) { this.body = data; return this; } };
    await handler({ method: 'POST', body, headers: { host: 'www.junivoai.com', origin: 'https://www.junivoai.com',
      'content-type': 'application/json', 'sec-fetch-site': 'same-origin', cookie,
      ...(workspace ? {'x-junivo-workspace': workspace} : {}) } }, res);
    res.cookie = (name) => [res.headers['set-cookie'] ?? []].flat().find((v) => v.startsWith(name + '='))?.split(';')[0] || '';
    return res;
  }
  async function login(email) {
    const asking = await send({ action: 'request', email });
    const done = await send({ action: 'verify', email, code: codes.get(email) }, asking.cookie('__Host-jv-challenge'));
    assert.equal(done.code, 200);
    const cookie = done.cookie('__Host-jv-session');
    workspaces.set(cookie,done.body.workspace);
    return { cookie, config: done.body.config, workspace: done.body.workspace };
  }
  return { env, rows, asked, broken, store, send, login, codes, advance(ms) { clock += ms; } };
}

const inquiry = (campaign = '') => ({ type: 'manual', channel: 'Instagram', lang: 'EN', campaign, stage: 'New', revenue: 0, resolved: false });

test('connection checks follow the signed-in workspace and cannot disclose other clients or delivery secrets', async () => {
  const f = fixture({ ...base, RETELL_WEBHOOK_API_KEY: 'webhook-secret', ALERT_ROUTES: JSON.stringify({
    default: { email_to: 'private@skinpress.test' },
    agent_cars_01: { email_to: ['private@crownline.test'] },
  }) });
  const clinic = await f.login(DENTAL);
  const fleet = await f.login(CARS);
  const data = await f.send({ action: 'data', client: cars.id, connections: { callAlerts: 'configured' } }, clinic.cookie);
  assert.deepEqual(data.body.connections, { calls: 'connected', callAlerts: 'missing', booking: 'configured' });
  const other = await f.send({ action: 'data' }, fleet.cookie);
  assert.deepEqual(other.body.connections, {
    calls: 'connected', texts: 'connected', callAlerts: 'configured', textAlerts: 'configured', booking: 'manual',
  });
  assert.deepEqual(f.asked, [['agent_dental_01'], ['agent_cars_01'], ['agent_cars_sms']]);
  const swapped = await f.send({ action: 'data' }, clinic.cookie, fleet.workspace);
  assert.equal(swapped.code, 409);
  assert.equal(swapped.body.connections, undefined);
  const anonymous = await f.send({ action: 'data' });
  assert.equal(anonymous.code, 401);
  assert.equal(anonymous.body.connections, undefined);
});

test('each login sees only its own business in the session', async () => {
  const f = fixture();
  const { cookie, config } = await f.login(DENTAL);
  const session = await f.send({ action: 'session' }, cookie);
  assert.equal(config.clinic, 'Harbor Lane Dental');
  assert.deepEqual(session.body.config, config);
  const text = JSON.stringify(session.body);
  for (const secret of ['SkinPress', '562', 'SP01', 'Boulevard', 'mc-private', 'meta-private', 'org-private', 'Crownline', 'agent_', '@']) {
    assert.ok(!text.includes(secret), secret);
  }
  assert.deepEqual(config.channels, ['Call', 'Instagram', 'Facebook']);
  assert.deepEqual(config.languages, ['EN']);
  const first = await f.login(SKIN);
  assert.equal(first.config.clinic, 'SkinPress MedSpa');
  assert.ok(!JSON.stringify(first.config).includes('Harbor'));
});

test('a login only ever asks for, and only ever receives, its own calls', async () => {
  const f = fixture();
  const b = await f.login(DENTAL);
  const data = await f.send({ action: 'data' }, b.cookie);
  assert.equal(data.code, 200);
  assert.deepEqual(f.asked, [['agent_dental_01']]);
  assert.equal(data.body.items.length, 1);
  assert.equal(data.body.items[0].lang, 'EN');
  assert.deepEqual(data.body.sources, { Call: { ok: true, partial: false } });
  f.asked.length = 0;
  const a = await f.login(SKIN);
  const skin = await f.send({ action: 'data' }, a.cookie);
  assert.deepEqual(f.asked.flat().sort(), ['agent_skin_en', 'agent_skin_ko', 'agent_skin_sms']);
  assert.deepEqual(skin.body.items.map((i) => i.lang).sort(), ['EN', 'KO']);
  const ids = new Set(skin.body.items.map((i) => i.id));
  assert.ok(!data.body.items.some((i) => ids.has(i.id)));
});

test('saved work stays with the client that saved it', async () => {
  const f = fixture();
  const a = await f.login(SKIN);
  const b = await f.login(DENTAL);
  assert.equal((await f.send({ action: 'save', revision: 0, change: inquiry('SP01') }, a.cookie)).code, 200);
  const before = structuredClone(f.rows.get('desk'));
  // A client can't use another client's campaign code.
  assert.equal((await f.send({ action: 'save', revision: 0, change: inquiry('SP01') }, b.cookie)).code, 400);
  const form = new FormData();
  form.set('channel', 'Instagram');
  form.set('lang', 'EN');
  form.set('campaign', 'DN01');
  assert.equal((await f.send({ action: 'save', revision: 0, change: deskChange({}, 'New', form) }, b.cookie)).code, 200);
  assert.deepEqual(f.rows.get('desk'), before);
  assert.equal(f.rows.get('desk-harbor-lane').data.manual[0].campaign, 'DN01');
  const mine = await f.send({ action: 'data' }, b.cookie);
  assert.deepEqual(mine.body.manual.map((m) => m.campaign), ['DN01']);
  // An id from the other client's desk can't be updated.
  const { type, channel, lang, ...status } = inquiry();
  const id = before.data.manual[0].id;
  assert.equal((await f.send({ action: 'save', revision: 1, change: { type: 'update', id, ...status } }, b.cookie)).code, 400);
});

test('a desk with no campaign selector accepts earlier forms that omit campaign', async () => {
  const f = fixture({ ...base, PORTAL_CLIENTS: JSON.stringify([dental, { ...cars, offers: [] }]) });
  const a = await f.login(CARS);
  const b = await f.login(DENTAL);
  assert.deepEqual(a.config.offers, []);
  // JSON.stringify drops the undefined field from a form without a select.
  const { campaign, ...change } = inquiry();
  const save = (cookie, revision, change) => f.send({ action: 'save', revision, change }, cookie);
  assert.equal((await save(b.cookie, 0, change)).code, 400);
  for (const campaign of ['DN01', 'unknown', null, 0]) {
    assert.equal((await save(a.cookie, 0, { ...change, campaign })).code, 400);
  }
  assert.equal((await save(a.cookie, 0, { ...change, notes: 'extra' })).code, 400);
  const saved = await save(a.cookie, 0, change);
  assert.equal(saved.code, 200);
  assert.equal(saved.body.manual[0].campaign, '');
  const followUp = { type: 'update', id: saved.body.manual[0].id, stage: 'Contacted', resolved: true, revenue: 0 };
  assert.equal((await save(a.cookie, 1, { ...followUp, campaign: 'DN01' })).code, 400);
  assert.equal((await save(a.cookie, 1, followUp)).code, 200);
  const { body } = await f.send({ action: 'data' }, a.cookie);
  assert.deepEqual(body.updates[followUp.id], { campaign: '', stage: 'Contacted', revenue: 0, resolved: true });
  assert.equal(f.rows.has('desk-harbor-lane'), false);
});

test('a no-offer desk logs inquiries and saves follow-ups and payments across reloads', async () => {
  const f = fixture({ ...base, PORTAL_CLIENTS: JSON.stringify([dental, { ...cars, offers: [] }]) });
  const { cookie, config } = await f.login(CARS);
  assert.deepEqual(config.offers, []);
  const load = async () => (await f.send({ action: 'data' }, cookie)).body;
  const save = async (revision, row, stage, values) => {
    const form = new FormData();
    for (const [name, value] of Object.entries(values)) form.set(name, value);
    const change = JSON.parse(JSON.stringify(deskChange(row, stage, form)));
    assert.equal(change.campaign, '');
    const result = await f.send({ action: 'save', revision, change }, cookie);
    assert.equal(result.code, 200);
  };
  await save(0, {}, 'New', { channel: 'Instagram', lang: 'EN' });
  const { manual: [inquiry], items: [call] } = await load();
  assert.ok(needs(inquiry) && needs(call));
  await save(1, call, 'Contacted', { resolved: 'on' });
  await save(2, inquiry, 'Paid', { revenue: '125.50', resolved: 'on' });
  const data = await load();
  assert.equal(data.revision, 3);
  assert.equal(needs({ ...call, ...data.updates[call.id] }), false);
  assert.equal(data.updates[call.id].stage, 'Contacted');
  assert.deepEqual(data.updates[inquiry.id], { campaign: '', stage: 'Paid', revenue: 125.50, resolved: true });
  const other = await f.login(DENTAL);
  const theirs = await f.send({ action: 'data' }, other.cookie);
  assert.deepEqual(theirs.body.manual, []);
  assert.deepEqual(theirs.body.updates, {});
});

test('naming another client in the request changes nothing', async () => {
  const f = fixture();
  const a = await f.login(SKIN);
  await f.send({ action: 'save', revision: 0, change: inquiry('SP01') }, a.cookie);
  const b = await f.login(DENTAL);
  f.asked.length = 0;
  const extra = { client: 'skinpress', clientId: 'skinpress', id: 'skinpress', email: SKIN, records: 'desk', agent: 'agent_skin_en' };
  const session = await f.send({ action: 'session', ...extra }, b.cookie);
  assert.equal(session.body.config.clinic, 'Harbor Lane Dental');
  const data = await f.send({ action: 'data', ...extra }, b.cookie);
  assert.deepEqual(data.body.manual, []);
  assert.deepEqual(f.asked, [['agent_dental_01']]);
});

test('drafts use the client’s own offers, wording and daily allowance', async () => {
  const f = fixture();
  const b = await f.login(DENTAL);
  assert.equal((await f.send({ action: 'draft', offer: 'SP01', language: 'en' }, b.cookie)).code, 400);
  assert.equal((await f.send({ action: 'draft', offer: 'DN01', language: 'ko' }, b.cookie)).code, 400);
  assert.equal((await f.send({ action: 'draft', offer: 'DN01', language: 'en' }, b.cookie)).code, 200);
  assert.match(f.asked.at(-1), /dental office social post/);
  assert.ok(f.rows.has('draft-quota-harbor-lane') && !f.rows.has('draft-quota'));
  const c = await f.login(CARS);
  assert.equal(c.config.draftsEnabled, false);
  assert.equal((await f.send({ action: 'draft', offer: 'DN01', language: 'en' }, c.cookie)).code, 503);
});

test('a session ends when its email moves to another client, and old sessions are SkinPress only', async () => {
  const f = fixture();
  const b = await f.login(DENTAL);
  f.env.PORTAL_CLIENTS = JSON.stringify([{ ...dental, emails: ['new@harborlane.test'] }, { ...cars, emails: [CARS, DENTAL] }]);
  assert.equal((await f.send({ action: 'data' }, b.cookie)).code, 401);
  f.env.PORTAL_CLIENTS = JSON.stringify([dental, cars]);
  assert.equal((await f.send({ action: 'session' }, b.cookie)).code, 200);
  const a = await f.login(SKIN);
  for (const row of f.rows.values()) for (const s of row.data.sessions ?? []) delete s.client;
  assert.equal((await f.send({ action: 'session' }, b.cookie)).code, 401);
  assert.equal((await f.send({ action: 'session' }, a.cookie)).code, 200);
});

test('a removed client can no longer sign in or use an open session', async () => {
  const f = fixture();
  const b = await f.login(DENTAL);
  f.env.PORTAL_CLIENTS = JSON.stringify([cars]);
  assert.equal((await f.send({ action: 'data' }, b.cookie)).code, 401);
});

test('a stale tab cannot read, write or spend against the newly authenticated workspace', async () => {
  const f=fixture();
  const old=await f.login(CARS);
  const current=await f.login(DENTAL);
  for (const workspace of [old.workspace,'']) {
    for (const body of [
      {action:'data'}, {action:'save',revision:0,change:inquiry()},
      {action:'draft',offer:'DN01',language:'en'},
    ]) {
      const result=await f.send(body,current.cookie,workspace);
      assert.equal(result.code,409);
      assert.equal(result.body.error,'client_changed');
    }
  }
  assert.equal(f.asked.length,0);
  assert.ok(!f.rows.has('desk-harbor-lane') && !f.rows.has('draft-quota-harbor-lane'));
});

test('an unused login code cannot move to a different business', async () => {
  const f=fixture();
  const challenge=await f.send({action:'request',email:DENTAL});
  f.env.PORTAL_CLIENTS=JSON.stringify([{...cars,emails:[DENTAL]}]);
  const result=await f.send({action:'verify',email:DENTAL,code:f.codes.get(DENTAL)},challenge.cookie('__Host-jv-challenge'));
  assert.equal(result.code,401);
});

test('a provider update must match a visible interaction in this workspace', async () => {
  const f=fixture();
  const a=await f.login(CARS);
  const b=await f.login(DENTAL);
  const fromA=(await f.send({action:'data'},a.cookie)).body.items[0];
  const fromB=(await f.send({action:'data'},b.cookie)).body.items[0];
  const update=id=>({action:'save',revision:0,change:{type:'update',id,campaign:'',stage:'Contacted',revenue:0,resolved:true}});
  assert.equal((await f.send(update(fromA.id),b.cookie)).code,400);
  assert.equal((await f.send(update(fromB.id),b.cookie)).code,200);
  assert.deepEqual(Object.keys(f.rows.get('desk-harbor-lane').data.updates),[fromB.id]);
});

test('one unreadable login record does not lock out the other clients', async () => {
  const f = fixture();
  const a = await f.login(SKIN);
  const b = await f.login(DENTAL);
  const accounts = [...f.rows.keys()].filter((k) => k.startsWith('auth-'));
  f.broken.add(accounts[1]);
  assert.equal((await f.send({ action: 'session' }, a.cookie)).code, 200);
  assert.equal((await f.send({ action: 'session' }, b.cookie)).code, 503);
});

test('an entry with any problem is switched off alone, and SkinPress always stays on', () => {
  const bad = [
    { ...dental,id:['crownline'] },{ ...dental,id:123 },{ ...dental,name:{} },{ ...dental,name:'   ' },
    { ...dental,voice:[{id:['agent_skin_en']}] },{ ...dental,sms:['agent_cars_sms'] },
    { ...dental,links:{book:'https://staff:token@example.test/'} },{...dental,links:[]},
    { ...dental, id: 'skinpress' }, { ...dental, id: '../desk' }, { ...dental, id: 'Harbor' }, { ...dental, emails: [] },
    { ...dental, emails: ['not-an-email'] }, { ...dental, emails: [SKIN] }, { ...dental, voice: [] }, { ...dental, voice: [{ id: 'PASTE_AGENT_ID' }] },
    { ...dental, voice: [{ id: 'agent_skin_en' }] }, { ...dental, sms: 'agent_skin_sms' }, { ...dental, voice: [{ id: 'agent_x_00001', language: 'FR' }] },
    { ...dental, links: { book: 'javascript:alert(1)' } }, { ...dental, links: { other: 'https://x.test' } }, { ...dental, timezone: 'Mars/Base' },
    { ...dental, offers: [{ code: 'x', name: 'y', n: 1, price: 1, word: 'Z' }] }, null, 'text',
  ];
  for (const entry of bad) {
    const { value, lines } = quiet(() => loadClients({ ...base, PORTAL_CLIENTS: JSON.stringify([entry, cars]) }));
    assert.deepEqual(value.map((c) => c.id), ['skinpress', 'crownline'], JSON.stringify(entry));
    assert.deepEqual(lines, ['PORTAL_CLIENTS entry 1 is invalid and switched off']);
  }
  for (const raw of ['{', '{}', '"x"']) {
    const { value } = quiet(() => loadClients({ ...base, PORTAL_CLIENTS: raw }));
    assert.deepEqual(value.map((c) => c.id), ['skinpress']);
  }
  const { value } = quiet(() => loadClients({ ...base, PORTAL_CLIENTS: JSON.stringify([dental, { ...cars, emails: [DENTAL] }, { ...cars, id: 'other', voice: dental.voice }]) }));
  assert.deepEqual(value.map((c) => c.id), ['skinpress', 'harbor-lane']);
  assert.equal(clientFor(value, ''), null);
  assert.ok(!JSON.stringify(publicConfig(value[1], base)).includes('agent_'));
});

test('each client has its own encrypted file, and one file cannot stand in for another', async () => {
  const files = new Map();
  let n = 0;
  const sdk = {
    async get(path) { const v = files.get(path); return v ? { statusCode: 200, stream: new Response(v.body).body, blob: { etag: v.etag } } : null; },
    async put(path, body) { files.set(path, { body, etag: '"' + ++n + '"' }); },
  };
  const store = createStore({ PORTAL_DATA_KEY: 'a'.repeat(64) }, sdk);
  await store.write('desk', { who: 'a' }, null);
  await store.write('desk-harbor-lane', { who: 'b' }, null);
  assert.deepEqual([...files.keys()], ['junivo-v1/desk.json', 'junivo-v1/desk-harbor-lane.json']);
  files.set('junivo-v1/desk-harbor-lane.json', files.get('junivo-v1/desk.json'));
  await assert.rejects(store.read('desk-harbor-lane'), /authenticate/);
  for (const key of ['desk-', 'desk-../x', 'desk-A', 'desk--x', 'draft-quota-', 'desk-a/b', 'auth-harbor']) await assert.rejects(store.read(key), TypeError);
});

test('an added client’s call never alerts the default business', async () => {
  const sent = [];
  const key = 'unit-test-key';
  const call = async (agentId, routes) => {
    _resetSeen();
    const rawBody = JSON.stringify({ event: 'call_analyzed', call: { call_id: 'call_' + agentId, agent_id: agentId, call_type: 'phone_call', direction: 'inbound',
      call_analysis: { custom_analysis_data: { needs_staff_followup: true, urgency: 'high' } } } });
    const signature = await sign(rawBody, key);
    const env = { ...base, RETELL_WEBHOOK_API_KEY: key, ALERT_ROUTES: JSON.stringify(routes) };
    return handleRetellWebhook({ rawBody, signature, env, fetchImpl: async (url) => { sent.push(url); return { ok: true, status: 200, json: async () => ({}), text: async () => '' }; } });
  };
  const original = console.error;
  console.error = () => {};
  try {
    const fallback = { default: { slack_webhook_url: 'https://hooks.slack.test/skinpress' } };
    const missing = await call('agent_dental_01', fallback);
    assert.equal(missing.status, 503);
    assert.deepEqual(sent, []);
    const routed = await call('agent_dental_01', { ...fallback, agent_dental_01: { slack_webhook_url: 'https://hooks.slack.test/dental' } });
    assert.equal(routed.body.alerted, true);
    assert.deepEqual(sent, ['https://hooks.slack.test/dental']);
  } finally { console.error = original; }
  // However broken the list is, only SkinPress's own agents reach its default route.
  const routes = { default: 'skinpress', agent_own: 'own' };
  for (const PORTAL_CLIENTS of [base.PORTAL_CLIENTS, '[{},]', '[{"voice":"agent_new"}]', '{']) {
    const env = { ...base, PORTAL_CLIENTS };
    assert.equal(routeFor(routes, 'agent_skin_ko', env), 'skinpress');
    assert.equal(routeFor(routes, 'agent_own', env), 'own');
    for (const id of ['agent_new', 'agent_cars_sms', undefined]) assert.equal(routeFor(routes, id, env), null);
  }
  assert.equal(routeFor(routes, 'agent_new', { ...base, PORTAL_CLIENTS: '' }), 'skinpress');
});

test('an added client sees who to call back, and SkinPress’s dashboard is unchanged', async () => {
  const f = fixture();
  const skin = await f.login(SKIN);
  const other = await f.login(DENTAL);
  const first = await f.send({ action: 'data' }, skin.cookie);
  assert.ok(first.body.items.length > 0 && !/Caller|555-01|cleaning/.test(JSON.stringify(first.body)));
  const { body } = await f.send({ action: 'data' }, other.cookie);
  assert.deepEqual(body.items.map((i) => i.contact), [{ name: 'Caller agent_dental_01', service: 'cleaning', times: '', number: '(619) 555-0102' }]);
});

test('a stalled login record does not delay another client', async () => {
  const f = fixture();
  const { cookie } = await f.login(CARS);
  const read = f.store.read;
  f.store.read = (path) => { f.reads = (f.reads ?? 0) + 1; return f.reads === 1 ? new Promise(() => {}) : read(path); };
  const result = await Promise.race([f.send({ action: 'session' }, cookie), new Promise((r) => { setTimeout(r, 1000, 'delayed').unref(); })]);
  assert.equal(result.code, 200);
});
