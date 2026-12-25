import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sign } from 'retell-sdk';
import { handleSmsHandoff } from '../api/_lib/smsHandoff.js';

const SIGNING_KEY = 'unit-test-signing-key';
const READ_KEY = 'unit-test-read-key';
const CHAT = 'chat_private123';
const SMS = 'agent_private456';
const MAIL = 'https://api.resend.com/emails';
const LOOKUP = 'https://api.retellai.com/get-chat/' + CHAT;
const ENV = {
  RETELL_WEBHOOK_API_KEY: SIGNING_KEY, SECRET_API_KEY_RETELL: READ_KEY,
  PORTAL_SMS_ID: SMS, PORTAL_VOICE_IDS: ' voice_en ,voice_ko',
  RESEND_API_KEY: 'fake_resend_secret', ALERT_EMAIL_FROM: 'alerts@example.test',
  ALERT_ROUTES: JSON.stringify({
    voice_en: { email_to: ['desk@example.test'], sms_to: '+15555550101', slack_webhook_url: 'https://example.test' },
    voice_ko: { email_to: 'second@example.test' }, default: { email_to: 'fallback@example.test' },
    [SMS]: { email_to: 'other@example.test' },
  }),
};
const user = (content, created_timestamp = Date.now()) => ({ role: 'user', content, created_timestamp });
const live = {
  message_with_tool_calls: [user('TEXT')],
  chat_id: CHAT, agent_id: SMS, chat_type: 'sms_chat', chat_status: 'ongoing', direction: 'inbound',
  transcript: 'TestName, private medical details, +15555550129', metadata: { email: 'sender@example.test' },
};
const args = { consent: true, method: 'text' };
const request = { name: 'request_staff_followup', chat: live, args };
const minimal = { ...request, chat: { chat_id: CHAT } };
const choose = (method, ...messages) => ({
  ...request, args: { consent: true, reply_method: method }, chat: { ...live, message_with_tool_calls: messages },
});

// All network calls are captured in memory, including failures. No real secrets or contacts.
async function run(payload = request, options = {}) {
  const rawBody = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const signature = options.signature ?? await sign(rawBody, SIGNING_KEY);
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (url === LOOKUP) {
      if (options.lookupError) throw new Error(live.transcript);
      const status = options.lookupStatus ?? 200;
      return { ok: status === 200, status, json: async () => {
        if (options.invalidJson) throw new Error(live.transcript);
        return options.provider ?? live;
      } };
    }
    if (url !== MAIL || options.mailError) throw new Error(live.transcript);
    const status = options.mailStatus ?? 200;
    return { ok: status === 200, status };
  };
  const result = await handleSmsHandoff({
    rawBody, signature, env: { ...ENV, ...options.env }, fetchImpl,
  });
  return { ...result, calls };
}

function rejected(result, urls = []) {
  assert.deepEqual(result.body, { accepted: false });
  assert.deepEqual(result.calls.map(c => c.url), urls);
}

test('requires the signed raw bytes even for a valid-looking request', async () => {
  const signature = await sign(JSON.stringify(request, null, 2), SIGNING_KEY);
  for (const options of [{ signature: '' }, { signature: 'invalid' }, { signature },
    { signature: await sign(JSON.stringify(request), 'wrong-key') }]) {
    const r = await run(request, options);
    rejected(r);
    assert.equal(r.status, 401);
  }
  for (const malformed of ['{', 'null', '[]', '{}']) rejected(await run(malformed));
});

test('only the exact function, explicit boolean consent and one allowed method can trigger a review', async () => {
  for (const invalid of [null, [], {}, { method: 'call' }, { consent: true }, { ...args, consent: false },
    { ...args, consent: 'true' }, { ...args, consent: 1 }, { ...args, method: 'email' },
    { ...args, method: ['text'] }, { ...args, method: 'TEXT' }, { ...args, method: 'call ' },
    { ...args, phone: '+15555550129' }, { ...args, comment: live.transcript }, { ...args, chat_id: CHAT }]) {
    rejected(await run({ ...request, args: invalid }));
  }
  for (const payload of [args, { ...request, event: 'chat_analyzed' }, { ...request, name: 'other_tool' },
    { ...request, event_type: 'chat_transfer_requested' }, { ...request, call: live }, { ...request, chat: null }]) {
    rejected(await run(payload));
  }
});

test('new input and legacy input have identical outputs and retry keys, including pending calls', async () => {
  for (const method of ['text', 'call']) {
    const results = [];
    const turn = user(method);
    for (const field of ['reply_method', 'method']) {
      const input = { [field]: method, consent: true };
      const pending = { role: 'tool_call_invocation', name: request.name, arguments: JSON.stringify(input) };
      const r = await run({ ...choose(method, turn, pending), args: input });
      assert.deepEqual(r.body, { accepted: true, method });
      assert.deepEqual(r.calls.map(c => c.url), [MAIL]);
      results.push(r.calls[0].init.headers['Idempotency-Key']);
    }
    assert.equal(results[0], results[1]);
  }
});

test('reject unsigned context, validation probes and mixed or malformed input fields', async () => {
  for (const consent of [true, false]) {
    const probe = { reply_method: 'text', consent };
    for (const payload of [probe, { args: probe }, { name: request.name, args: probe }]) rejected(await run(payload));
  }
  for (const input of [
    { reply_method: 'call', method: 'text', consent: true },
    { reply_method: 'text', method: 'text', consent: true },
    { reply_method: 'text', consent: false }, { reply_method: 'text', consent: 1 },
    { reply_method: 'text', consent: true, extra: true }, { reply_method: 'email', consent: true },
    { reply_method: ['text'], consent: true }, { reply_method: 'text' },
  ]) {
    rejected(await run({ ...request, args: input }));
    const pending = { role: 'tool_call_invocation', name: request.name, arguments: JSON.stringify(input) };
    rejected(await run(choose('text', user('TEXT'), pending)));
  }
});

test('signed live SMS accepts text or call and only emails the configured first voice desk', async () => {
  for (const method of ['call', 'text']) {
    const { body, status, calls } = await run(choose(method, user(method)));
    assert.equal(status, 200);
    assert.deepEqual(body, { accepted: true, method });
    assert.deepEqual(calls.map(c => c.url), [MAIL]);
    const { init } = calls[0];
    assert.equal(init.method, 'POST');
    const email = JSON.parse(init.body);
    assert.ok(email.subject.endsWith(method === 'text' ? 'a text reply' : 'a callback'));
    assert.deepEqual(email.to, ['desk@example.test']);
    assert.match(email.text, /Retell Chat History/);
    assert.match(email.text, /consent/);
    assert.match(email.text, /method/);
    assert.match(email.text, /withdrawn/);
    assert.match(email.text, /opt-outs/);
    assert.doesNotMatch(JSON.stringify([body, init.body, init.headers['Idempotency-Key']]),
      /private|TestName|medical|1555555|sender@|agent_|chat_|secret|unit-test/);
  }
});

test('only an exact English or Korean channel choice matches the requested method', async () => {
  for (const [method, examples] of Object.entries({
    text: ['TEXT', 'text please', 'Please text me here.', 'Can your staff text me here?', '문자', '문자로 부탁드려요',
      '문자로 답변 부탁드려요', '문자 주세요!'],
    call: ['CALL', 'call me back', 'Please call me', 'Could your team call me back?', '전화', '전화 주세요',
      '전화로 부탁드려요', '전화주세요.'],
  })) {
    for (const content of examples) {
      const yes = await run(choose(method, user(content)));
      assert.deepEqual(yes.body, { accepted: true, method });
      assert.deepEqual(yes.calls.map(c => c.url), [MAIL]);
      rejected(await run(choose(method === 'text' ? 'call' : 'text', user(content))));
    }
  }
});

test('a vague affirmative or both methods never contacts staff even with two tool invocations', async () => {
  for (const answer of ['Yes please', 'Yes, please!', 'both', 'either', 'text or call', 'call and text', '네', '둘 다']) {
    for (const method of ['call', 'text']) {
      const latest = user(answer);
      const result = await run(choose(method, user('hello'), { role: 'agent', content: 'Text or call?' }, latest));
      assert.deepEqual(result.body, { accepted: false, clarify: true });
      assert.deepEqual(result.calls, []);
    }
  }
});

test('refusals, withdrawn consent, booking and unrelated requests cannot authorize a review', async () => {
  for (const text of ['no', 'stop', 'do not call me', 'cancel', 'never mind', 'no texts please',
    'call my friend', 'text me the link', 'can you text me a booking link?', 'Please call me +15555550000',
    'Tell them I said "text"', 'do not text me', '아니요', '연락하지 마세요', '예약 링크 문자 주세요',
    '전화 말고 문자', 'STOP\nTEXT', '문자 보내지 마세요', 'I want to keep chatting', 'text me about the calendar',
    'don’t call', '전화나 문자 하지 마세요', 'I can’t breathe, please call me', '', null, 0]) {
    for (const method of ['call', 'text']) rejected(await run(choose(method, user(method), user(text))));
  }
  for (const stop of ['STOP', 'Please stop texting me', 'opt out', '문자 보내지 마세요']) {
    rejected(await run(choose('call', user(stop), user('CALL'))));
  }
});

test('require a fresh user turn, tolerating only the matching pending function', async () => {
  const time = Date.now();
  const valid = user('text', time);
  const pending = { role: 'tool_call_invocation', name: request.name, arguments: JSON.stringify(args),
    created_timestamp: time };
  for (const history of [
    [], [{ role: 'user', content: 'text' }], [user('text', time - 125000)], [user('text', time + 10000)],
    [user('STOP', time + 1), valid], [valid, { role: 'agent', content: 'text' }],
    [valid, { role: 'tool_call_result' }], [valid, { role: 'transfer_target' }],
    [valid, { ...pending, name: 'different' }], [valid, { ...pending, created_timestamp: time - 30 }],
    [valid, { ...pending, arguments: '{"method":"call","consent":true}' }],
    [valid, { ...pending, arguments: '{"method":"text","consent":false}' }], [valid, pending, pending],
  ]) rejected(await run(choose('text', ...history)));
  assert.equal((await run(choose('text', valid, pending))).body.accepted, true);
  assert.equal((await run(choose('text', valid, { role: 'node_transition' }, pending))).body.accepted, true);
});

test('verify missing signed history against Get Chat and never replace conflicting signed turns', async () => {
  const msg = user('text');
  const partial = { ...request, chat: { ...live, message_with_tool_calls: undefined } };
  for (const history of [undefined, [], [user('call')], [msg, user('cancel')], [msg, { role: 'agent' }]]) {
    rejected(await run(partial, { provider: { ...live, message_with_tool_calls: history } }), [LOOKUP]);
  }
  assert.equal((await run(partial)).body.accepted, true);
  const signed = { ...minimal, chat: { chat_id: CHAT, message_with_tool_calls: [msg] } };
  for (const changed of [user('call'), user('text', msg.created_timestamp - 500), { ...msg, message_id: 'later' }]) {
    rejected(await run(signed, { provider: { ...live, message_with_tool_calls: [changed] } }), [LOOKUP]);
  }
});

test('same request has a stable opaque Resend key across retries, including concurrent invocation', async () => {
  const key = result => result.calls.at(-1).init.headers['Idempotency-Key'];
  const [a, b] = await Promise.all([run(), run()]);
  assert.match(key(a), /^retell-review-v3-[0-9a-f]{64}$/);
  assert.equal(key(a), key(b));
  assert.equal(key(a), key(await run(minimal)));
  assert.notEqual(key(a), key(await run({ ...request, chat: { ...live, chat_id: 'chat_another' } })));
  assert.notEqual(key(a), key(await run(choose('call', user('call me back')))));
});

test('a later request in the same thread gets its own notice even when the method is unchanged', async () => {
  const now = Date.now();
  const delivered = new Set();
  async function send(...messages) {
    const result = await run(choose('call', ...messages));
    assert.deepEqual(result.body, {accepted: true, method: 'call'});
    const key = result.calls[0].init.headers['Idempotency-Key'];
    assert.match(key, /^retell-review-v3-[0-9a-f]{64}$/);
    delivered.add(key);
    return key;
  }
  const first = { ...user('call me', now - 60000), message_id: 'private_message_a' };
  const second = { ...user('call me', now), message_id: 'private_message_b' };
  const key = await send(first);
  assert.equal(await send(first), key);
  const next = await send(first, second);
  assert.notEqual(next, key);
  assert.equal(await send(first, second), next);
  assert.equal(delivered.size, 2);
  assert.notEqual(await send({ ...second, message_id: 'private_message_c' }), next);
  assert.notEqual(await send(user('call', now - 5000)), await send(user('call', now)));
});

test('missing SMS evidence in either wrapper requires a private, authenticated, uncached lookup', async () => {
  for (const context of [{ chat: { chat_id: CHAT } }, { call: { chat_id: CHAT } }, { call: { call_id: CHAT } }]) {
    const r = await run({ name: request.name, args, ...context });
    assert.equal(r.body.accepted, true);
    assert.deepEqual(r.calls.map(c => c.url), [LOOKUP, MAIL]);
    const { init } = r.calls[0];
    assert.equal(init.method, 'GET');
    assert.deepEqual(init.headers, { Authorization: 'Bearer ' + READ_KEY });
    assert.equal(init.cache, 'no-store');
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal instanceof AbortSignal);
    assert.equal(init.body, undefined);
  }
});

test('no URL construction from unsafe, conflicting or empty session identifiers', async () => {
  for (const id of [null, '', 3, ['chat'], '../path', 'x#fragment', 'x?q', 'x/y', 'a'.repeat(161)]) {
    rejected(await run({ ...request, chat: { chat_id: id } }));
  }
  rejected(await run({ ...request, chat: { ...live, call_id: 'different' } }));
});

test('rejects non-live, non-SMS or mismatched agent sources in either signed or fetched context', async () => {
  for (const patch of [
    { agent_id: 'other' }, { chat_type: 'api_chat' }, { chat_type: 'web_chat' }, { call_type: 'phone_call' },
    { direction: 'outbound' }, { direction: 'unknown' }, { chat_status: 'ended' }, { chat_status: 'error' },
    { end_timestamp: 1 }, { is_escalated: true }, { is_test_chat: true }, { agent_tag: 'draft' },
    { metadata: { is_test: 'true' } }, { custom_attributes: { source: 'sandbox' } }, { simulation_id: 's' },
    { retell_llm_dynamic_variables: { test_run_id: 'r' } }, { metadata: { mode: 'simulation' } },
  ]) {
    const row = { ...live, ...patch };
    rejected(await run({ ...request, chat: row }));
    rejected(await run(minimal, { provider: row }), [LOOKUP]);
  }
  rejected(await run({ ...request, is_simulation: true }));
  for (const patch of [{ chat_id: 'wrong' }, { agent_id: null }, { chat_type: null }, { chat_status: null }]) {
    rejected(await run(minimal, { provider: { ...live, ...patch } }), [LOOKUP]);
  }
});

test('when direction is omitted, only a user-initiated SMS qualifies', async () => {
  const row = { ...live, direction: undefined };
  const provider = { ...row, message_with_tool_calls: [{ role: 'node_transition' }, user('TEXT')] };
  assert.equal((await run(minimal, { provider })).body.accepted, true);
  assert.equal((await run({ ...request, chat: provider })).body.accepted, true);
  for (const messages of [undefined, [], {}, [{ role: 'agent' }, { role: 'user' }], [{ role: 'transfer_target' }]]) {
    rejected(await run(minimal, { provider: { ...row, message_with_tool_calls: messages } }), [LOOKUP]);
  }
});

test('fails closed on lookup failures and never logs raw provider errors or chat content', async t => {
  const logs = t.mock.method(console, 'error', () => {});
  for (const options of [{ lookupStatus: 403 }, { lookupStatus: 404 }, { lookupStatus: 500 },
    { lookupError: true }, { invalidJson: true }]) rejected(await run(minimal, options), [LOOKUP]);
  for (const options of [{ mailError: true }, { mailStatus: 429 }, { mailStatus: 503 }]) {
    const r = await run(request, options);
    assert.equal(r.status, 502);
    rejected(r, [MAIL]);
  }
  assert.doesNotMatch(JSON.stringify(logs.mock.calls.map(c => c.arguments)), /private|TestName|medical|1555555|secret/);
  assert.equal((await run()).body.accepted, true);
});

test('missing configuration or unusable routes never fall back to another channel', async t => {
  t.mock.method(console, 'error', () => {});
  for (const key of ['RETELL_WEBHOOK_API_KEY', 'PORTAL_SMS_ID', 'PORTAL_VOICE_IDS', 'ALERT_ROUTES',
    'RESEND_API_KEY', 'ALERT_EMAIL_FROM']) rejected(await run(request, { env: { [key]: '' } }));
  for (const route of ['bad json', '{}', '{"voice_en":{"email_to":"bad"}}',
    '{"default":{"email_to":"other@example.test"}}',
    '{"voice_en":{"sms_to":"+15555550101"}}', '{"voice_en":{"email_to":[]}}']) {
    rejected(await run(request, { env: { ALERT_ROUTES: route } }));
  }
  rejected(await run(minimal, { env: { SECRET_API_KEY_RETELL: '' } }));
});
