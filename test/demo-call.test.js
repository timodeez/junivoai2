import test from 'node:test';
import assert from 'node:assert/strict';
import { startDemo, DEMO_AGENTS, MAX_CALL_MS, _resetDemoMemory } from '../api/_lib/demoCall.js';
import { AGENTS } from '../src/config.js';

const NOW = Date.UTC(2026, 11, 24, 20);
const headers = { origin: 'https://www.junivoai.com', host: 'www.junivoai.com', 'sec-fetch-site': 'same-origin' };

function fixture(env = {}) {
  _resetDemoMemory();
  const calls = [];
  const start = (options = {}) => startDemo({ body: { agent_id: DEMO_AGENTS[0] }, headers, ip: '203.0.113.5', now: NOW,
    env: { PORTAL_SECRET: 'c'.repeat(64), ...env }, createCall: async (o) => { calls.push(o); return { access_token: 'token' }; }, ...options });
  return { calls, start };
}

test('every demo call is capped at three minutes', async () => {
  const { calls, start } = fixture();
  assert.deepEqual(await start(), { status: 200, body: { access_token: 'token' } });
  assert.deepEqual(calls, [{ agent_id: DEMO_AGENTS[0], agent_override: { agent: { max_call_duration_ms: MAX_CALL_MS } } }]);
  assert.equal(MAX_CALL_MS, 180000);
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

test('the daily total stops everyone, and a call that never started is given back', async () => {
  const { start } = fixture({ DEMO_DAILY_LIMIT: '2' });
  const failing = { createCall: async () => { throw new Error('private-detail'); } };
  const original = console.error;
  console.error = () => {};
  try { assert.deepEqual(await start({ ip: '1', ...failing }), { status: 500, body: { error: 'Failed to create web call' } }); } finally { console.error = original; }
  for (const ip of ['2', '3']) assert.equal((await start({ ip })).status, 200);
  assert.equal((await start({ ip: '4' })).status, 429);
});

test('only three demos start within one call length', async () => {
  const { start } = fixture();
  for (const ip of ['1', '2', '3']) assert.equal((await start({ ip })).status, 200);
  assert.equal((await start({ ip: '4' })).status, 429);
  assert.equal((await start({ ip: '4', now: NOW + MAX_CALL_MS })).status, 200);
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

test('storage trouble keeps a cap in place', async () => {
  const { start } = fixture({ DEMO_DAILY_LIMIT: '1' });
  const store = { read: async () => { throw new Error('down'); } };
  const original = console.error;
  console.error = () => {};
  try {
    assert.equal((await start({ store })).status, 200);
    assert.equal((await start({ store })).status, 429);
  } finally { console.error = original; }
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
