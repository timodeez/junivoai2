import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { sign } from 'retell-sdk';
import { loadFeed } from '../api/_lib/portalFeed.js';
import handler from '../api/retell-sms-handoff.js';

test('SMS route rejects unsupported methods, oversized and unsigned input without echoing data', async () => {
  for (const [method, chunks, status] of [
    ['GET', [], 405], ['POST', [Buffer.alloc(1024 * 1024), 'x'], 400], ['POST', ['{"private":', '"sample"}'], null],
  ]) {
    const req = Object.assign(Readable.from(chunks), { method, headers: {} });
    const res = { setHeader(k, v) { this[k] = v; }, status(n) { this.code = n; return this; },
      json(body) { this.body = body; } };
    await handler(req, res);
    if (status) assert.equal(res.code, status);
    else assert.ok(res.code >= 400);
    assert.equal(res['Cache-Control'], 'no-store');
    assert.deepEqual(res.body, { accepted: false });
  }
});

test('signed bilingual SMS goes through the HTTP handler and into review without client details', async t => {
  const env = {
    RETELL_WEBHOOK_API_KEY: 'test-only', PORTAL_VOICE_IDS: 'first,second', PORTAL_SMS_ID: 'messages',
    PORTAL_SECRET: 'x'.repeat(40), SECRET_API_KEY_RETELL: 'fake-read', RESEND_API_KEY: 'fake-mail',
    ALERT_EMAIL_FROM: 'alerts@example.test', ALERT_ROUTES: '{"first":{"email_to":"desk@example.test"}}',
  };
  const previous = Object.keys(env).map(k => [k, process.env[k]]);
  t.after(() => {
    for (const [key, value] of previous) {
      if (value == null) delete process.env[key];
      else process.env[key] = value;
    }
  });
  Object.assign(process.env, env);
  const mail = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://api.resend.com/emails');
    mail.push(JSON.parse(init.body));
    return { ok: true, status: 200 };
  });
  const now = Date.now();
  for (const method of ['text', 'call']) {
    const content = method === 'text' ? '문자로 답변 부탁드려요' : 'Please call me back';
    const chat = { chat_type: 'sms_chat', chat_status: 'ongoing', agent_id: 'messages',
      start_timestamp: now - 5000, chat_id: 'internal_' + method,
      message_with_tool_calls: [{ role: 'user', content, created_timestamp: now - 2000 }] };
    const tool = { name: 'request_staff_followup', args: { reply_method: method, consent: true } };
    const raw = JSON.stringify({ chat, ...tool });
    const bytes = Buffer.from(raw);
    const split = bytes.indexOf(Buffer.from(content)) + 1;
    const req = Object.assign(Readable.from([bytes.subarray(0, split), bytes.subarray(split)]),
      { method: 'POST', headers: { 'x-retell-signature': await sign(raw, env.RETELL_WEBHOOK_API_KEY) } });
    const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
    await handler(req, res);
    assert.equal(res.code, 200);
    assert.deepEqual(res.body, { accepted: true, method });
    chat.message_with_tool_calls.push(
      { role: 'tool_call_invocation', tool_call_id: 't1', name: tool.name, created_timestamp: now - 1000,
        arguments: JSON.stringify(tool.args) },
      { role: 'tool_call_result', tool_call_id: 't1', content: JSON.stringify(res.body), successful: true });
    const feed = await loadFeed({ env, now, fetchImpl: async url => ({ ok: true,
      json: async () => ({ items: url.endsWith('list-chats') ? [chat] : [], has_more: false }) }) });
    assert.equal(feed.items[0].reason, method === 'text' ? 'Text requested' : 'Call requested');
    assert.ok(feed.items[0].review);
    assert.ok(!JSON.stringify([feed, mail]).includes(content));
    assert.doesNotMatch(JSON.stringify([feed, mail]), /internal_/);
  }
  assert.equal(mail.length, 2);
});
