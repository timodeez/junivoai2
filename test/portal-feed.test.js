import test from 'node:test';
import assert from 'node:assert/strict';
import { loadFeed } from '../api/_lib/portalFeed.js';

const now = Date.UTC(2026, 1, 12, 10);
const start = now - 30 * 86400000;
const env = {
  SECRET_API_KEY_RETELL: 'fixture', PORTAL_SECRET: 's'.repeat(48),
  PORTAL_VOICE_IDS: 'voiceA, voiceB', PORTAL_SMS_ID: 'textA',
};
const good = { ok: true, partial: false };
const down = { ok: false, partial: false };
const partial = { ok: true, partial: true };

function call(n, data = { needs_staff_followup: false }, extra = {}) {
  return { call_type: 'phone_call', direction: 'inbound', agent_id: 'voiceA',
    call_id: 'synthetic_' + n, start_timestamp: now - n, call_status: 'ended',
    call_analysis: { custom_analysis_data: data }, ...extra };
}
function sms(n, data = {}, extra = {}) {
  return { chat_type: 'sms_chat', agent_id: 'textA', chat_id: 'synthetic_' + n,
    start_timestamp: now - n, chat_status: 'ended', message_with_tool_calls: [{ role: 'user' }],
    chat_analysis: { custom_analysis_data: data }, ...extra };
}
function page(items, cursor) {
  return { items, has_more: !!cursor, pagination_key: cursor };
}
async function read({ calls = [page([])], chats = [page([])], settings = env } = {}) {
  const requests = [];
  const fetchImpl = async (url, opts) => {
    const body = JSON.parse(opts.body);
    requests.push({ url, body, method: opts.method, redirect: opts.redirect, cache: opts.cache,
      authorized: opts.headers.Authorization === 'Bearer ' + settings.SECRET_API_KEY_RETELL });
    const data = (url.endsWith('list-calls') ? calls : chats).shift();
    if (data instanceof Error) throw data;
    return { ok: data !== false, json: async () => data };
  };
  const result = await loadFeed({ env: settings, now, fetchImpl });
  return { result, requests };
}

test('v3 calls and chats request only scoped inbound channels over 30 days', async () => {
  const { requests, result } = await read();
  assert.equal(requests.length, 2);
  for (const [idx, req] of requests.entries()) {
    const voice = idx === 0;
    assert.equal(req.url, 'https://api.retellai.com/v3/' + (voice ? 'list-calls' : 'list-chats'));
    assert.equal(req.method, 'POST');
    assert.equal(req.redirect, 'error');
    assert.equal(req.cache, 'no-store');
    assert.equal(req.authorized, true);
    const criteria = req.body.filter_criteria;
    assert.deepEqual(criteria.agent, (voice ? ['voiceA', 'voiceB'] : ['textA']).map(agent_id => ({ agent_id })));
    assert.deepEqual(criteria.start_timestamp, { type: 'range', op: 'bt', value: [start, now] });
    assert.deepEqual(criteria.direction, { type: 'enum', op: 'in', value: ['inbound'] });
    assert.deepEqual(criteria[voice ? 'call_type' : 'chat_type'],
      { type: 'enum', op: 'in', value: [voice ? 'phone_call' : 'sms_chat'] });
  }
  assert.deepEqual(result, { items: [], sources: { Call: good, SMS: good } });
});

test('strict output shape and HMAC scope, no pass-through of untrusted metadata', async () => {
  const fixture = () => ({ calls: [page([call(2, { language: 'untrusted', urgency: 'untrusted',
      needs_staff_followup: false, unrelated: 'untrusted' }, { metadata: { extra: 'untrusted' } })])],
    chats: [page([sms(2, { language: 'untrusted' })])] });
  const { result } = await read(fixture());
  const second = await read(fixture());
  assert.deepEqual(result, second.result);
  assert.equal(result.items.length, 2);
  for (const item of result.items) {
    assert.deepEqual(Object.keys(item).sort(), ['at', 'channel', 'id', 'lang', 'link', 'reason', 'review']);
    assert.match(item.id, /^r_[a-f0-9]{24}$/);
    assert.equal(item.reason, 'Inquiry');
    assert.equal(item.lang, item.channel === 'Call' ? 'EN' : '-');
  }
  assert.notEqual(result.items[0].id, result.items[1].id);
  const rotated = await read({ ...fixture(), settings: { ...env, PORTAL_SECRET: 'x'.repeat(48) } });
  assert.ok(rotated.result.items.every(x => !result.items.some(y => y.id === x.id)));
  assert.doesNotMatch(JSON.stringify(result), /untrusted|synthetic|voiceA|textA|fixture/);
});

test('reject other agents, test rows, web, outbound, future and stale sessions locally', async () => {
  const drops = [
    { agent_id: 'unrelated' }, { direction: 'outbound' }, { agent_tag: 'staging' },
    { metadata: { is_test: true } }, { metadata: { source: 'test-run' } }, { is_simulation: true },
    { custom_attributes: { mode: 'demo' } }, { start_timestamp: now + 1 }, { start_timestamp: start - 1 },
  ];
  const { result } = await read({
    calls: [page([...drops.map((x, i) => call(i, undefined, x)), call(15, {}, { call_type: 'web_call' }),
      call(16, {}, { direction: undefined }), call(17, {}, { agent_id: 'voiceB', start_timestamp: start })])],
    chats: [page([...drops.map((x, i) => sms(i, {}, x)), sms(12, {}, { chat_type: 'api_chat' }),
      sms(13, {}, { message_with_tool_calls: [{ role: 'agent' }, { role: 'user' }] }),
      sms(14, {}, { direction: 'inbound', message_with_tool_calls: undefined })])],
  });
  assert.deepEqual(result.items.map(x => [x.channel, x.at, x.lang]), [['SMS', now - 14, '-'], ['Call', start, 'KO']]);
  assert.deepEqual(result.sources, { Call: good, SMS: good });
});

test('Unknown language selects only SMS without a recognized language', async () => {
  const { result } = await read({ chats: [page([
    sms(1), sms(2, { language: 'unrecognized' }), sms(3, { language: 'Korean' }), sms(4, { language: 'en-US' }),
  ])] });
  assert.deepEqual(result.items.filter(row => row.lang === '-').map(row => row.at), [now - 1, now - 2]);
  assert.deepEqual(result.items.map(row => row.lang), ['-', '-', 'KO', 'EN']);
});

test('triage distinguishes escalation, review, failure and confirmed link flags', async () => {
  const { result } = await read({
    calls: [page([call(1, { urgency: 'high', needs_staff_followup: false }),
      call(2, { needs_staff_followup: true, sms_sent: true }), call(3, {}, { call_status: 'error' }),
      call(4, { needs_staff_followup: false, sms_sent: true, language: 'ko' }),
      call(5, undefined, { disconnection_reason: 'credit_exhausted' }), call(6, {})])],
    chats: [page([sms(7, { language: 'English', booking_link_sent: 'true' }), sms(8, {}, { is_escalated: true }),
      sms(9, { sms_sent: true }), sms(10, {}, { chat_analysis: { chat_successful: false } })])],
  });
  assert.deepEqual(result.items.map(x => [x.reason, x.review, x.link]), [
    ['Urgent', true, false], ['Review', true, true], ['Failed', true, false], ['Booking link', false, true],
    ['Failed', true, false], ['Review', true, false], ['Booking link', false, true],
    ['Staff requested', true, false], ['Inquiry', false, false], ['Failed', true, false],
  ]);
  assert.equal(result.items[3].lang, 'KO');
  assert.equal(result.items[6].lang, 'EN');
});

test('SMS handoffs use the latest matched tool result only and never disclose messages', async () => {
  const user = { role: 'user', content: '{"accepted":true,"method":"text"}' };
  const invoke = { role: 'tool_call_invocation', name: 'request_staff_followup', tool_call_id: 'untrusted',
    created_timestamp: now };
  const resultFor = (method, accepted = true) => ({ role: 'tool_call_result', tool_call_id: 'untrusted',
    content: JSON.stringify({ method, accepted }) });
  const rows = [
    [], [invoke], [invoke, resultFor('call')], [invoke, resultFor('text')],
    [invoke, resultFor('call', false)], [invoke, resultFor('untrusted')],
    [invoke, { ...resultFor('call'), tool_call_id: 'unmatched' }],
    [invoke, resultFor('call'), { ...invoke, tool_call_id: 'next' }],
    [invoke, resultFor('text')],
    [invoke, { ...resultFor('call'), successful: false }],
  ].map((tail, i) => sms(i, i === 8 ? { urgency: 'high' } : {}, { message_with_tool_calls: [
    user, { role: 'user', created_timestamp: now - 1, content: i === 3 ? '문자' : 'CALL' }, ...tail] }));
  const { result } = await read({ chats: [page(rows)] });
  assert.deepEqual(result.items.map(row => row.reason), [
    'Inquiry', 'Review', 'Call requested', 'Text requested', 'Review', 'Review', 'Review', 'Inquiry', 'Urgent', 'Review',
  ]);
  assert.ok(result.items.every(row => row.review === (row.reason !== 'Inquiry')));
  assert.doesNotMatch(JSON.stringify(result), /untrusted|accepted|tool_call/);
});

test('a guessed tool choice, a later withdrawal or a rejection cannot display a contact request', async () => {
  const user = content => ({ role: 'user', content, created_timestamp: now - 5 });
  const invoke = { role: 'tool_call_invocation', name: 'request_staff_followup', tool_call_id: 'test',
    created_timestamp: now - 2 };
  const result = { role: 'tool_call_result', tool_call_id: 'test', content: '{"accepted":true,"method":"call"}' };
  const rows = [
    [user('yes please'), invoke, result], [user('text'), invoke, result], [user('both'), invoke, result],
    [user('call'), invoke, { ...result, content: '{"accepted":false,"clarify":true}' }],
    [user('call'), invoke, result, user('STOP')], [user('do not call me'), invoke, result],
    [user('text me the link'), invoke, result],
  ].map((messages, i) => sms(i + 12, {}, { message_with_tool_calls: messages }));
  const { result: feed } = await read({ chats: [page(rows)] });
  assert.equal(feed.items.length, rows.length);
  assert.ok(feed.items.every(row => ['Inquiry', 'Review'].includes(row.reason)));
  assert.doesNotMatch(JSON.stringify(feed), /STOP|please|call me/);
});

test('SMS dashboard verifies reply_method inputs, excludes mixed fields and accepts historical method alone', async () => {
  const rows = [
    { reply_method: 'text', consent: true }, { method: 'text', consent: true },
    { reply_method: 'text', method: 'text', consent: true }, { reply_method: 'call', consent: true },
    { reply_method: 'text', consent: false },
  ].map((args, i) => sms(i + 15, {}, { message_with_tool_calls: [
    { role: 'user', content: '문자', created_timestamp: now - 5 },
    { role: 'tool_call_invocation', name: 'request_staff_followup', tool_call_id: 't',
      created_timestamp: now - 2, arguments: JSON.stringify(args) },
    { role: 'tool_call_result', tool_call_id: 't', content: '{"accepted":true,"method":"text"}' },
  ] }));
  const { result } = await read({ chats: [page(rows)] });
  assert.deepEqual(result.items.map(row => row.reason),
    ['Text requested', 'Text requested', 'Inquiry', 'Inquiry', 'Inquiry']);
});

test('only a real handoff event timestamp can reopen a thread', async () => {
  const event = { role: 'tool_call_invocation', name: 'request_staff_followup', created_timestamp: now - 3 };
  const rows = [event, { ...event, role: 'user' }, { ...event, created_timestamp: now + 1 },
    { ...event, created_timestamp: now - 30 }].map((m, i) =>
      sms(i + 10, {}, { message_with_tool_calls: [{ role: 'user', content: 'CALL', created_timestamp: now - 6 }, m] }));
  const { result } = await read({ chats: [page(rows)] });
  assert.deepEqual(result.items.map(r => r.requestedAt), [now - 3, undefined, undefined, undefined]);
});

test('pagination deduplicates, preserves per-source failures and stops repeated cursors', async () => {
  const { result, requests } = await read({ calls: [page([call(1)], 'same'), page([call(1), call(2)], 'same')],
    chats: [new Error('untrusted')] });
  assert.deepEqual(result.sources, { Call: partial, SMS: down });
  assert.equal(result.items.length, 2);
  assert.equal(requests.length, 3);
  assert.equal(requests.at(-1).body.pagination_key, 'same');
  assert.doesNotMatch(JSON.stringify(result), /untrusted|same/);
});

test('failed later pages and unverifiable SMS direction show incomplete data', async () => {
  const { result } = await read({ calls: [page([call(1)], 'more'), false],
    chats: [page([sms(1, {}, { message_with_tool_calls: undefined })])] });
  assert.equal(result.items.length, 1);
  assert.deepEqual(result.sources, { Call: partial, SMS: partial });
  const malformed = await read({ calls: [{ items: [] }], chats: [false] });
  assert.deepEqual(malformed.result.sources, { Call: down, SMS: down });
});

test('no broad fallback when a credential, secret or scope is missing', async () => {
  for (const patch of [{ SECRET_API_KEY_RETELL: '' }, { PORTAL_SECRET: 'short' },
    { PORTAL_VOICE_IDS: 'one,one', PORTAL_SMS_ID: '' }, { PORTAL_VOICE_IDS: '', PORTAL_SMS_ID: '*' }]) {
    const { requests, result } = await read({ settings: { ...env, ...patch } });
    assert.equal(requests.length, 0);
    assert.deepEqual(result.sources, { Call: down, SMS: down });
  }
  const { requests, result } = await read({ settings: { ...env, PORTAL_SMS_ID: '' } });
  assert.equal(requests.length, 1);
  assert.deepEqual(result.sources, { Call: good, SMS: down });
});

test('bounded pagination never silently reports complete on truncation', async () => {
  const { result, requests } = await read({
    calls: Array.from({ length: 8 }, (_, i) => page([call(i)], 'cursor' + i)),
    chats: [page([sms(4)], 'next'), page([sms(5)])],
  });
  assert.deepEqual(result.sources, { Call: partial, SMS: good });
  assert.equal(result.items.length, 8);
  assert.equal(requests.length, 8);
});
