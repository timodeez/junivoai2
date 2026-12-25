import test from 'node:test';
import assert from 'node:assert/strict';
import { startDemo, DEMO_AGENTS, MAX_CALL_MS, START_WINDOW_MS } from '../api/_lib/demoCall.js';
import { webCallHandler } from '../api/create-web-call.js';
import { AGENTS } from '../src/config.js';
import { checkPublishedDemos } from '../scripts/demo-agents-check.mjs';

const NOW = Date.UTC(2026, 11, 24, 20);
const headers = { origin: 'https://www.junivoai.com', host: 'www.junivoai.com', 'sec-fetch-site': 'same-origin' };
const gateway = { call_id: 'call_demo', access_token: 'test-token', transport: 'gateway',
  ice_servers: [{ urls: ['turn:example.test'], username: 'temporary', credential: 'example' }] };

function memoryStore() {
  let data = null, etag = null;
  return {
    async read(key) {
      assert.equal(key, 'demo-quota');
      return { data, etag };
    },
    async write(key, next, match) {
      assert.equal(key, 'demo-quota');
      await null;
      if (etag !== match) throw Object.assign(new Error(), { code: 'conflict' });
      data = next;
      etag = (etag ?? 0) + 1;
    },
  };
}

function fixture(env = {}) {
  const store = memoryStore();
  const calls = [];
  const start = (options = {}) => startDemo({ body: { agent_id: DEMO_AGENTS[0] }, headers, ip: '203.0.113.5', now: NOW,
    store, env: { DEMO_DAILY_LIMIT: '25', PORTAL_SECRET: 'c'.repeat(64), ...env }, createCall: async (o) => { calls.push(o); return gateway; }, ...options });
  return { calls, start, store };
}

test('every demo call is capped at one minute with basic retention', async () => {
  const { calls, start } = fixture();
  assert.deepEqual(await start(), { status: 200, body: gateway });
  assert.deepEqual(calls, [{ agent_id: DEMO_AGENTS[0], agent_version: 'latest_published', agent_override: { agent: {
    max_call_duration_ms: MAX_CALL_MS, end_call_after_silence_ms: 20000, data_storage_setting: 'basic_attributes_only',
  } } }]);
  assert.equal(MAX_CALL_MS, 60000);
  assert.equal(START_WINDOW_MS, 180000);
});

test('one visitor gets four calls a day, then others can still call', async () => {
  const { calls, start } = fixture();
  const later = (n) => ({ now: NOW + n * MAX_CALL_MS });
  for (let i = 0; i < 4; i++) assert.equal((await start(later(i))).status, 200);
  assert.equal((await start(later(5))).status, 429);
  assert.equal((await start({ ip: '203.0.113.6', ...later(5) })).status, 200);
  assert.equal((await start({ now: NOW + 24 * 3600 * 1000 })).status, 200);
  assert.equal(calls.length, 6);
});

test('the daily total includes ambiguous provider failures and missing tokens', async () => {
  const { start, calls } = fixture({ DEMO_DAILY_LIMIT: '2' });
  const failing = { createCall: async () => { throw new Error('private-detail'); } };
  assert.deepEqual(await start(failing), { status: 502, body: { error: 'Failed to create web call' } });
  assert.equal((await start({ createCall: async () => ({}) })).status, 502);
  assert.equal((await start({ ip: '192.0.2.4' })).status, 429);
  assert.equal(calls.length, 0);
});

test('only three demos start within three minutes even with shorter calls', async () => {
  const { start } = fixture();
  for (const ip of ['192.0.2.1', '192.0.2.2', '192.0.2.3']) assert.equal((await start({ ip })).status, 200);
  assert.equal((await start({ ip: '192.0.2.4' })).status, 429);
  assert.equal((await start({ ip: '192.0.2.4', now: NOW + MAX_CALL_MS })).status, 429);
  assert.equal((await start({ ip: '192.0.2.4', now: NOW + START_WINDOW_MS })).status, 200);
});

test('one IPv6 network counts as one visitor', async () => {
  const { start } = fixture({ DEMO_VISITOR_LIMIT: '1' });
  assert.equal((await start({ ip: '2001:db8:1:2:aaaa::1' })).status, 200);
  assert.equal((await start({ ip: '2001:db8:1:2:bbbb::2' })).status, 429);
  assert.equal((await start({ ip: '2001:db8:1:3::1' })).status, 200);
});

test('simultaneous starts can’t slip past the limit, and addresses are never stored', async () => {
  let row = { data: null, etag: null };
  const store = {
    async read() { return structuredClone(row); },
    async write(_key, data, etag) {
      await null;
      if (etag !== row.etag) throw Object.assign(new Error(), { code: 'conflict' });
      row = { data, etag: (etag ?? 0) + 1 };
    },
  };
  const { calls, start } = fixture({ DEMO_DAILY_LIMIT: '2' });
  await Promise.all(['198.51.100.1', '198.51.100.2', '198.51.100.3', '198.51.100.4'].map((ip) => start({ ip, store })));
  assert.equal(calls.length, 2);
  assert.equal(row.data.total, 2);
  assert.ok(!JSON.stringify(row).includes('198.51'));
});

test('missing, corrupt and unavailable storage pause all demos without calling Retell', async () => {
  const { start, calls } = fixture({ DEMO_DAILY_LIMIT: '1' });
  const down = async () => { throw Error('offline'); };
  for (const store of [null, { read: down }, { ...memoryStore(), write: down },
    { read: async () => ({ data: { total: -1 }, etag: 1 }) }]) {
    assert.equal((await start({ store })).status, 503);
  }
  assert.equal(calls.length, 0);
});

test('other sites and unlisted agents are refused before anything is counted', async () => {
  const { calls, start } = fixture({ DEMO_DAILY_LIMIT: '1' });
  for (const h of [{}, { ...headers, origin: 'https://evil.test' }, { ...headers, 'sec-fetch-site': 'cross-site' }]) assert.equal((await start({ headers: h })).status, 403);
  for (const agent_id of [undefined, 'agent_05effaab803486386ca4d04f26']) assert.equal((await start({ body: { agent_id } })).status, 403);
  assert.equal((await start()).status, 200);
  assert.equal(calls.length, 1);
});

test('the website only offers agents the server allows', () => {
  assert.deepEqual(AGENTS.map((a) => a.id).sort(), [...DEMO_AGENTS].sort());
});
test('1,000 concurrent starts across both languages share a single three-call window', async () => {
  const { start, calls, store } = fixture();
  const results = await Promise.all(Array.from({ length: 1000 }, (_, i) => start({
    ip: '198.51.100.' + (1 + i % 200), body: { agent_id: DEMO_AGENTS[i % 2] },
  })));
  assert.equal(results.filter(r => r.status === 200).length, 3);
  assert.equal(results.filter(r => r.status === 429).length, 997);
  assert.equal(calls.length, 3);
  const { data } = await store.read('demo-quota');
  assert.equal(data.total, 3);
  assert.equal(data.recent.length, 3);
});

test('midnight Pacific refreshes the visitor hash and daily quota, preserving the rolling window', async () => {
  const { start, store } = fixture();
  const midnight = Date.UTC(2026, 11, 25, 8);
  for (let i = 0; i < 3; i++) assert.equal((await start({ now: midnight - 1000 })).status, 200);
  const before = (await store.read('demo-quota')).data;
  assert.equal((await start({ now: midnight })).status, 429);
  assert.equal((await start({ now: midnight + START_WINDOW_MS })).status, 200);
  const after = (await store.read('demo-quota')).data;
  assert.notEqual(Object.keys(before.visitors)[0], Object.keys(after.visitors)[0]);
  assert.equal(after.total, 1);
});

test('alternate IPv6 spellings and IPv4-mapped addresses cannot bypass personal limits', async () => {
  const { start } = fixture({ DEMO_VISITOR_LIMIT: '1' });
  assert.equal((await start({ ip: '2001:0db8:0000:0:abcd:ef01:23:4' })).status, 200);
  assert.equal((await start({ ip: '2001:db8::42' })).status, 429);
  assert.equal((await start({ ip: '::ffff:192.0.2.3' })).status, 200);
  assert.equal((await start({ ip: '192.0.2.3' })).status, 429);
});

test('client agents, malformed directories, unexpected fields and untrusted origins spend nothing', async () => {
  const id = DEMO_AGENTS[0];
  for (const env of [
    { PORTAL_CLIENTS: JSON.stringify([{ voice: [{ id }] }]) },
    { PORTAL_CLIENTS: JSON.stringify([{ voice: [{ id: 'agent_other' }], sms: id }]) },
    { PORTAL_CLIENTS: '{' },
    { PORTAL_SMS_ID: id }, { PORTAL_VOICE_IDS: 'agent_other, ' + id },
    { ALERT_ROUTES: JSON.stringify({ [id]: {} }) },
    { ALERT_ROUTES: JSON.stringify({ [' ' + id + ' ']: {} }) }, { ALERT_ROUTES: '[]' },
    { DEMO_VISITOR_LIMIT: '0' }, { DEMO_DAILY_LIMIT: '0' }, { DEMO_DAILY_LIMIT: 'bad' },
    { DEMO_DAILY_LIMIT: undefined },
  ]) {
    const { start, calls } = fixture(env);
    assert.equal((await start()).status, 503);
    assert.equal(calls.length, 0);
  }
  const { start, calls } = fixture();
  assert.equal((await start({ body: { agent_id: id, agent_override: {} } })).status, 403);
  assert.equal((await start({ headers: { origin: 'https://evil.test', host: 'evil.test' } })).status, 403);
  assert.equal((await start({ headers: { ...headers, origin: 'http://' + headers.host } })).status, 403);
  assert.equal(calls.length, 0);
});

function endpoint(settings = {}, providerStatus = 200, store = memoryStore()) {
  const env = { DEMO_RETELL_API_KEY: 'fake-demo-key', DEMO_DAILY_LIMIT: '2',
    DEMO_VISITOR_LIMIT: '1', SECRET_API_KEY_RETELL: 'fake-phone-key', ...settings };
  if (env.DEMO_RETELL_API_KEY === undefined) delete env.DEMO_RETELL_API_KEY;
  const requests = [];
  const handler = webCallHandler({ env, store, fetchImpl: async (url, init) => {
    requests.push({ url, method: init.method, redirect: init.redirect, signal: init.signal,
      headers: new Headers(init.headers), body: JSON.parse(init.body) });
    return Response.json({ ...gateway, internal: 'hidden', expires_at: Date.now() + 60000,
      ice_servers: gateway.ice_servers.map(server => ({ ...server, hidden: true })) }, { status: providerStatus });
  } });
  async function send(extra = {}, method = 'POST', body = { agent_id: DEMO_AGENTS[0] }) {
    const req = { method, body, socket: { remoteAddress: '192.0.2.1' },
      headers: { ...headers, 'content-type': 'application/json', ...extra } };
    const res = { headers: {}, setHeader(k,v){this.headers[k]=v;},
      status(code){ this.code=code; return this; }, json(body){ this.body=body; return this; } };
    return handler(req, res);
  }
  return { requests, send };
}

test('1,000 simultaneous endpoint requests cannot spend without a shared quota reservation', async () => {
  for (const failure of ['missing', 'read', 'write', 'conflict']) {
    let reads = 0;
    const matches = [];
    const store = failure === 'missing' ? null : {
      async read() {
        reads++;
        if (failure === 'read') throw Error('offline');
        return { data: { day: '2000-01-01', total: 0, visitors: {}, recent: [] }, etag: 'v1' };
      },
      async write(key, _next, etag) {
        matches.push([key, etag]);
        if (failure === 'conflict') throw Object.assign(Error(), { code: 'conflict' });
        throw Error('offline');
      },
    };
    const { requests, send } = endpoint({ VERCEL: '1' }, 200, store);
    const results = await Promise.all(Array.from({ length: 1000 }, (_, i) =>
      send({ 'x-vercel-forwarded-for': '198.51.100.' + (1 + i % 200) })));
    assert.equal(requests.length, 0, failure);
    const status = failure === 'conflict' ? 429 : 503;
    assert.ok(results.every(r => r.code === status && !r.body.access_token), failure);
    if (store) assert.equal(reads, failure === 'conflict' ? 4000 : 1000, failure);
    assert.equal(matches.length, ['write', 'conflict'].includes(failure) ? reads : 0, failure);
    assert.ok(matches.every(([key, etag]) => key === 'demo-quota' && etag === 'v1'), failure);
  }
});

test('endpoint sends exactly one v3 request with the dedicated key and published version', async () => {
  const { requests, send } = endpoint({}, 201);
  const res = await send();
  assert.equal(res.code, 200);
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.deepEqual(res.body, gateway);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, 'https://api.retellai.com/v3/create-web-call');
  assert.equal(requests[0].method, 'POST');
  assert.equal(requests[0].redirect, 'error');
  assert.ok(requests[0].signal instanceof AbortSignal);
  assert.equal(requests[0].headers.get('authorization'), 'Bearer fake-demo-key');
  assert.equal(requests[0].body.agent_version, 'latest_published');
  assert.equal(requests[0].body.agent_override.agent.max_call_duration_ms, MAX_CALL_MS);
  const failure = endpoint({},503);
  assert.equal((await failure.send()).code, 502);
  assert.equal(failure.requests.length, 1);
});

test('the phone key requires explicit opt-in, and pausing does not spend tokens', async () => {
  for (const settings of [
    { DEMO_RETELL_API_KEY: undefined }, { DEMO_RETELL_API_KEY: 'fake-phone-key' },
    { DEMO_USE_SHARED_KEY: '1', DEMO_RETELL_API_KEY: '' },
    { DEMO_DAILY_LIMIT: '' }, { DEMO_DAILY_LIMIT: '0', DEMO_USE_SHARED_KEY: '1' },
  ]) {
    const { send, requests } = endpoint(settings);
    assert.equal((await send()).code, 503);
    assert.equal(requests.length, 0);
  }
  const { send, requests } = endpoint({ DEMO_USE_SHARED_KEY: '1', DEMO_RETELL_API_KEY: undefined });
  assert.equal((await send()).code, 200);
  assert.equal(requests[0].headers.get('authorization'), 'Bearer fake-phone-key');
});

test('Express ignores forwarded addresses and Vercel requires its own client header', async () => {
  const local = endpoint();
  assert.equal((await local.send({},'GET')).code,405);
  assert.equal((await local.send({ 'content-type':'text/plain' })).code,415);
  assert.equal((await local.send()).code,200);
  assert.equal((await local.send({ 'x-real-ip':'192.0.2.5', 'x-vercel-forwarded-for':'192.0.2.6' })).code,429);
  const serverless = endpoint({ VERCEL:'1' });
  assert.equal((await serverless.send({ 'x-real-ip':'192.0.2.1' })).code,503);
  assert.equal((await serverless.send({ 'x-vercel-forwarded-for':'192.0.2.1' })).code,200);
  assert.equal((await serverless.send({ 'x-vercel-forwarded-for':'192.0.2.1', 'x-forwarded-for':'192.0.2.9' })).code,429);
});

test('the two language preflights never write, return secrets or call Retell, and starts recheck quota', async () => {
  const store = memoryStore();
  const { send, requests } = endpoint({ DEMO_DAILY_LIMIT: '1' }, 201, store);
  const check = agent_id => send({}, 'POST', { agent_id, check_only: 'limits' });
  const results = await Promise.all(Array.from({ length: 100 }, (_, i) => check(DEMO_AGENTS[i % 2])));
  for (const response of results) {
    assert.equal(response.code, 200);
    assert.deepEqual(response.body, { available: true });
    assert.equal(response.headers['Cache-Control'], 'no-store');
  }
  assert.deepEqual(await store.read('demo-quota'), { data: null, etag: null });
  assert.equal(requests.length, 0);
  assert.equal((await send()).code, 200);
  assert.equal((await check(DEMO_AGENTS[1])).code, 429);
  assert.equal((await send()).code, 429);
  assert.equal(requests.length, 1);
});

test('opening the homepage never reads or writes storage', async () => {
  let used = 0;
  const store = { async read() { used++; return { data: null, etag: null }; }, async write() { used++; } };
  const { send, requests } = endpoint({ DEMO_DAILY_LIMIT: '1' }, 201, store);
  for (let i = 0; i < 100; i++) {
    const response = await send({}, 'POST', { agent_id: DEMO_AGENTS[i % 2], check_only: true });
    assert.equal(response.code, 200);
    assert.deepEqual(response.body, { available: true });
  }
  assert.equal(used, 0);
  assert.equal((await send({}, 'POST', { agent_id: DEMO_AGENTS[0], check_only: 'limits' })).code, 200);
  assert.equal(used, 1);
  assert.equal(requests.length, 0);
});

test('unconfigured, unsafe, cross-site and malformed readiness requests cannot issue calls', async () => {
  const agent_id = DEMO_AGENTS[0];
  const check = { agent_id, check_only: 'limits' };
  for (const settings of [{ DEMO_DAILY_LIMIT: '0' }, { DEMO_RETELL_API_KEY: undefined },
    { PORTAL_VOICE_IDS: agent_id }, { PORTAL_CLIENTS: 'not JSON' }]) {
    const { send, requests } = endpoint(settings);
    assert.equal((await send({}, 'POST', check)).code, 503);
    assert.equal((await send({}, 'POST', { agent_id, check_only: true })).code, 503);
    assert.equal(requests.length, 0);
  }
  const { send, requests } = endpoint({}, 201, { async read() { throw Error('unavailable'); } });
  assert.equal((await send({}, 'POST', check)).code, 503);
  assert.equal((await send({ origin: 'https://other.test' }, 'POST', check)).code, 403);
  for (const body of [{ ...check, agent_id: 'unknown' }, { ...check, extra: true },
    { ...check, check_only: false }, { ...check, check_only: 'true' }]) {
    assert.equal((await send({}, 'POST', body)).code, 403);
  }
  assert.equal(requests.length, 0);
});

test('a retired, mismatched, stale or malformed gateway response never exposes connection details', async () => {
  for (const bad of [{ transport: 'livekit' }, { agent_id: DEMO_AGENTS[1] }, { call_type: 'phone_call' },
    { call_id: '' }, { call_id: 'call/invalid' }, { access_token: ' ' }, { expires_at: NOW - 1 },
    { ice_servers: null }, { ice_servers: [{ urls: ['https://example.test'] }] }]) {
    const { start } = fixture({ DEMO_DAILY_LIMIT: '1' });
    const result = await start({ createCall: async () => ({ ...gateway, ...bad }) });
    assert.deepEqual(result, { status: 502, body: { error: 'Failed to create web call' } });
    assert.equal((await start()).status, 429);
  }
});

test('operator publication check uses only read-only requests and reports language and status', async () => {
  const env = { DEMO_RETELL_API_KEY: 'fake-demo-key' };
  const requests = [];
  const result = await checkPublishedDemos({ env, fetchImpl: async (url, options) => {
    requests.push({ url, options });
    return Response.json({ agent_id: DEMO_AGENTS[0], is_published: true, version: 0, private: 'hidden' });
  } });
  assert.deepEqual(result, [{ language: 'English', published: true }, { language: 'Korean', published: false }]);
  assert.equal(requests.length, 2);
  for (const [index, { url, options }] of requests.entries()) {
    assert.equal(url, 'https://api.retellai.com/get-agent/' + DEMO_AGENTS[index] + '?version=latest_published');
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.Authorization, 'Bearer fake-demo-key');
    assert.equal(options.body, undefined);
  }
  for (const settings of [{}, { SECRET_API_KEY_RETELL: 'phone' }, { ...env, PORTAL_VOICE_IDS: DEMO_AGENTS.join(',') }]) {
    let reads = 0;
    const unavailable = await checkPublishedDemos({ env: settings, fetchImpl: () => { reads++; } });
    assert.equal(reads, 0);
    assert.ok(unavailable.every(item => !item.published));
  }
});

test('an approved shared three-start pilot is capped across both languages and visitor networks', async () => {
  const { send, requests } = endpoint({ VERCEL: '1', DEMO_RETELL_API_KEY: undefined, DEMO_USE_SHARED_KEY: '1',
    DEMO_DAILY_LIMIT: '3', DEMO_VISITOR_LIMIT: '1' }, 201);
  const attempt = n => send({ 'x-vercel-forwarded-for': '192.0.2.' + n }, 'POST', { agent_id: DEMO_AGENTS[n % 2] });
  assert.equal((await attempt(1)).code, 200);
  assert.equal((await attempt(1)).code, 429);
  assert.equal((await attempt(2)).code, 200);
  assert.equal((await attempt(3)).code, 200);
  assert.equal((await attempt(4)).code, 429);
  assert.equal(requests.length, 3);
  assert.ok(requests.every(({ headers }) => headers.get('authorization') === 'Bearer fake-phone-key'));
  const { start } = fixture({ DEMO_DAILY_LIMIT: '3' });
  for (let n = 0; n < 3; n++) assert.equal((await start({ now: NOW + n * START_WINDOW_MS })).status, 200);
  assert.equal((await start({ now: NOW + 3 * START_WINDOW_MS, ip: '192.0.2.4' })).status, 429);
});
