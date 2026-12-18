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
const live = {
  chat_id: CHAT, agent_id: SMS, chat_type: 'sms_chat', chat_status: 'ongoing', direction: 'inbound',
  transcript: 'TestName, private medical details, +15555550129', metadata: { email: 'sender@example.test' },
};
const args = { consent: true, method: 'text' };
const request = { name: 'request_staff_followup', chat: live, args };
const minimal = { ...request, chat: { chat_id: CHAT } };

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

test('signed live SMS accepts text or call and only emails the configured first voice desk', async () => {
  for (const method of ['call', 'text']) {
    const { body, status, calls } = await run({ ...request, args: { ...args, method } });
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

test('same request has a stable opaque Resend key across retries, including concurrent invocation', async () => {
  const key = result => result.calls.at(-1).init.headers['Idempotency-Key'];
  const [a, b] = await Promise.all([run(), run()]);
  assert.match(key(a), /^retell-review-v3-[0-9a-f]{64}$/);
  assert.equal(key(a), key(b));
  assert.equal(key(a), key(await run(minimal)));
  assert.notEqual(key(a), key(await run({ ...request, chat: { ...live, chat_id: 'chat_another' } })));
  assert.notEqual(key(a), key(await run({ ...request, args: { ...args, method: 'call' } })));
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
  const provider = { ...row, message_with_tool_calls: [{ role: 'node_transition' }, { role: 'user' }, { role: 'agent' }] };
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
