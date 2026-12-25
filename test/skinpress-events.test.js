import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { createHandler } from '../api/skinpress-events.js';

const env = {
  SKINPRESS_EVENTS_INGEST_TOKEN: 'I'.repeat(40),
  SKINPRESS_EVENTS_READ_TOKEN: 'R'.repeat(40),
  SKINPRESS_EVENTS_HASH_KEY: 'T'.repeat(40),
  UPSTASH_REDIS_REST_URL: 'https://test-only.upstash.io',
  UPSTASH_REDIS_REST_TOKEN: 'U'.repeat(40),
};
const post = 'Bearer ' + env.SKINPRESS_EVENTS_INGEST_TOKEN;
const get = 'Bearer ' + env.SKINPRESS_EVENTS_READ_TOKEN;
const payload = { channel: 'instagram', campaign: 'sp01', language: 'ko', kind: 'inquiry', contact_id: '100001' };
const now = Date.parse('2026-12-15T13:00:00.000Z');
const sample = { id: 'mc_d372be57043703499926679a', channel: 'instagram', campaign: 'sp01',
  language: 'ko', kind: 'inquiry', timestamp: new Date(now).toISOString() };

// Exercise the HTTP boundary without network requests or live credentials.
function fixture(overrides = {}) {
  const sent = [];
  let result = 'created';
  const handler = createHandler({
    env: { ...env, ...overrides }, clock: () => now,
    fetchImpl: async (url, opts) => {
      sent.push({ url, ...opts, command: JSON.parse(opts.body) });
      if (result instanceof Error) throw result;
      return { ok: result !== 'down', json: async () => ({ result }) };
    },
  });
  async function request({ method = 'POST', token = method === 'POST' ? post : get, data = payload,
    url = '/api/skinpress-events', headers = {}, parsed = false, stream = false } = {}) {
    const bytes = Buffer.from(typeof data === 'string' ? data : JSON.stringify(data));
    const req = stream ? Readable.from([bytes.subarray(0, 12), bytes.subarray(12)])
      : parsed ? { body: data } : { rawBody: bytes };
    Object.assign(req, { url, method, headers: { 'content-type': 'application/json; charset=UTF-8',
      authorization: token, ...headers } });
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; },
      status(v) { this.code = v; return this; }, json(body) { this.body = body; } };
    await handler(req, res);
    assert.match(res.headers['Cache-Control'], /no-store/);
    return res;
  }
  return { request, sent, reply(v) { result = v; } };
}

test('fail closed on missing, weak, shared or unsafe configuration', async () => {
  for (const patch of [
    ...Object.keys(env).map(key => ({ [key]: '' })),
    { SKINPRESS_EVENTS_READ_TOKEN: 'short' },
    { SKINPRESS_EVENTS_INGEST_TOKEN: env.SKINPRESS_EVENTS_READ_TOKEN },
    { SKINPRESS_EVENTS_HASH_KEY: env.SKINPRESS_EVENTS_INGEST_TOKEN },
    { UPSTASH_REDIS_REST_URL: 'https://test-only.upstash.io.example.invalid' },
    { UPSTASH_REDIS_REST_URL: 'http://test-only.upstash.io' },
  ]) {
    const f = fixture(patch);
    assert.equal((await f.request()).code, 503);
    assert.equal(f.sent.length, 0);
  }
});

test('read and write secrets are directional and never accepted as query parameters', async () => {
  const f = fixture();
  for (const opts of [{ token: '' }, { token: get }, { method: 'GET', token: post },
    { token: post + 'ü' }, { token: 'Bearer ' + 'z'.repeat(40) }, { token: null, url: '/?key=test' }]) {
    assert.equal((await f.request(opts)).code, 401);
  }
  assert.equal((await f.request({ method: 'DELETE' })).code, 405);
  assert.equal((await f.request({ url: '/?cursor=1' })).code, 400);
  for (const url of ['/?cursor=-1', '/?cursor=1&cursor=2', '/?cursor=bad', '/?contact_id=123']) {
    assert.equal((await f.request({ method: 'GET', url })).code, 400);
  }
  assert.equal(f.sent.length, 0);
});

test('rejects unapproved keys, free text, raw contacts and extra data before persistence', async () => {
  const f = fixture();
  for (const data of [null, 'not JSON', [], {}, ...[
    { channel: 'sms' }, { kind: 'booked' }, { campaign: 'unknown' }, { language: 'English' },
    { kind: ['handoff'] }, { contact_id: 100001 }, { contact_id: '+15555550123' }, { contact_id: '01' },
    { contact_id: 'a'.repeat(32) }, { contact_id: '9'.repeat(25) }, { contact_id: '{{contact_id}}' },
    { name: 'example' }, { message: 'do not store' }, { timestamp: '2024-01-01T00:00:00Z' },
  ].map(patch => ({ ...payload, ...patch }))]) {
    const res = await f.request({ data });
    assert.equal(res.code, 400);
    assert.deepEqual(res.body, { ok: false });
  }
  assert.equal((await f.request({ headers: { 'content-type': 'text/plain' } })).code, 415);
  assert.equal((await f.request({ headers: { 'content-length': '4096' } })).code, 413);
  assert.equal((await f.request({ data: 'a'.repeat(1025), stream: true })).code, 413);
  assert.equal(f.sent.length, 0);
});

test('signed-in ingestion hashes identifiers before Upstash and returns a lookup reference', async () => {
  const f = fixture();
  for (const opts of [{ stream: true }, { parsed: true }, {}]) {
    const res = await f.request(opts);
    assert.equal(res.code, 200);
    assert.deepEqual(res.body, { ok: true, id: sample.id, duplicate: false });
  }
  const c = f.sent[0];
  assert.equal(c.url, env.UPSTASH_REDIS_REST_URL);
  assert.equal(c.headers.Authorization, 'Bearer ' + env.UPSTASH_REDIS_REST_TOKEN);
  assert.equal(c.redirect, 'error');
  assert.deepEqual(JSON.parse(c.command.at(-2)), sample);
  assert.equal(c.command.at(-1), String(30 * 86400));
  assert.equal(c.command[0], 'EVAL');
  assert.match(c.command[1], /ZADD/);
  assert.equal(c.command[2], 3);
  for (const field of [payload.contact_id, 'contact_id', env.SKINPRESS_EVENTS_HASH_KEY,
    env.SKINPRESS_EVENTS_INGEST_TOKEN, env.SKINPRESS_EVENTS_READ_TOKEN]) {
    assert.equal(c.body.includes(field), false);
  }
});

test('the same lead can progress through distinct milestones, retries reuse the same dedup key', async () => {
  const f = fixture();
  const result = [];
  for (const patch of [{}, { kind: 'link' }, { kind: 'handoff', language: 'en' },
    { channel: 'messenger' }, { campaign: 'direct' }, { contact_id: '100002' }]) {
    result.push((await f.request({ data: { ...payload, ...patch } })).body.id);
  }
  assert.deepEqual(result.slice(0, 3), [sample.id, sample.id, sample.id]);
  assert.equal(new Set(result).size, 4);
  assert.equal(new Set(f.sent.map(c => c.command[5])).size, 6);
  f.reply('duplicate');
  const retry = await f.request();
  assert.equal(retry.code, 200);
  assert.equal(retry.body.duplicate, true);
  assert.equal(f.sent.at(-1).command[5], f.sent[0].command[5]);
});

test('GET pages by exclusive numeric cursor and returns only the append-only event contract', async () => {
  const f = fixture();
  f.reply([]);
  const empty = await f.request({ method: 'GET' });
  assert.deepEqual(empty.body, { events: [], next: null });
  assert.equal(f.sent[0].command[2], 2);
  const rows = Array.from({ length: 201 }, (_, i) => [JSON.stringify(sample), String(now + i)]).flat();
  f.reply(rows);
  const first = await f.request({ method: 'GET' });
  assert.equal(first.body.events.length, 200);
  assert.equal(first.body.next, String(now + 199));
  f.reply(rows.slice(-2));
  const last = await f.request({ method: 'GET', url: '/?cursor=' + first.body.next });
  assert.equal(f.sent.at(-1).command.at(-2), String(now + 199));
  assert.deepEqual(last.body, { next: null, events: [sample] });
});

test('backend errors never echo the payload, unexpected storage records or provider diagnostics', async () => {
  const f = fixture();
  for (const result of ['down', new Error('secret provider diagnostic'), 'unexpected', null,
    [JSON.stringify({ ...sample, message: 'unexpected text' }), String(now)],
    [JSON.stringify({ ...sample, campaign: 'not-approved' }), String(now)],
    ['invalid', String(now)], ['partial page']]) {
    f.reply(result);
    const res = await f.request({ method: 'GET' });
    assert.equal(res.code, 503);
    assert.deepEqual(res.body, { ok: false });
  }
  f.reply('limited');
  for (const method of ['POST', 'GET']) {
    const res = await f.request({ method });
    assert.equal(res.code, 429);
    assert.equal(res.headers['Retry-After'], '60');
  }
});
