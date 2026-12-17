import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { sign } from 'retell-sdk';
import {
  handleRetellWebhook,
  extractAlertFields,
  formatAlert,
  shouldAlert,
  cleanPhone,
  _resetSeen,
} from '../api/_lib/retellAlert.js';
import handler from '../api/retell-webhook.js';

const KEY = 'test_webhook_key';
const AGENT = 'agent_test_skinpress';

function env(extra = {}) {
  return {
    RETELL_WEBHOOK_API_KEY: KEY,
    ALERT_ROUTES: JSON.stringify({
      [AGENT]: { business: 'SkinPress', slack_webhook_url: 'https://hooks.slack.test/x', sms_to: ['+15555550100'] },
    }),
    TWILIO_ACCOUNT_SID: 'AC_test',
    TWILIO_AUTH_TOKEN: 'tok',
    TWILIO_FROM_NUMBER: '+15555550199',
    ...extra,
  };
}

function analyzedCall(data, overrides = {}) {
  return {
    event: 'call_analyzed',
    call: {
      call_id: 'call_123',
      agent_id: AGENT,
      from_number: '+15625550123',
      transcript: 'Agent: hi\nUser: I am pregnant and on accutane, can I get botox?',
      recording_url: 'https://example.test/rec.wav',
      call_analysis: {
        call_summary: 'Caller is pregnant and asked about botox while on accutane.',
        custom_analysis_data: data,
      },
      ...overrides,
    },
  };
}

function fakeFetch(status = 200) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, init });
    return { ok: status >= 200 && status < 300, status };
  };
  return { impl, calls };
}

async function run(payload, { envOverrides = {}, fetchStatus = 200, badSig = false } = {}) {
  const rawBody = JSON.stringify(payload);
  const signature = badSig ? await sign(rawBody, 'wrong_key') : await sign(rawBody, KEY);
  const f = fakeFetch(fetchStatus);
  const result = await handleRetellWebhook({ rawBody, signature, env: env(envOverrides), fetchImpl: f.impl });
  return { ...result, fetchCalls: f.calls };
}

beforeEach(() => _resetSeen());

test('rejects a bad or missing signature', async () => {
  const r = await run(analyzedCall({ needs_staff_followup: true }), { badSig: true });
  assert.equal(r.status, 401);
  assert.equal(r.fetchCalls.length, 0);

  const none = await handleRetellWebhook({ rawBody: '{}', signature: undefined, env: env(), fetchImpl: fakeFetch().impl });
  assert.equal(none.status, 401);
});

test('fails closed when the webhook key is not configured', async () => {
  const r = await run(analyzedCall({}), { envOverrides: { RETELL_WEBHOOK_API_KEY: '' } });
  assert.equal(r.status, 500);
});

test('signature must match the raw body byte for byte', async () => {
  const payload = analyzedCall({ needs_staff_followup: true });
  const rawBody = JSON.stringify(payload);
  const signature = await sign(rawBody, KEY);
  const reformatted = JSON.stringify(payload, null, 2);
  const r = await handleRetellWebhook({ rawBody: reformatted, signature, env: env(), fetchImpl: fakeFetch().impl });
  assert.equal(r.status, 401);
});

test('ignores events other than call_analyzed', async () => {
  const r = await run({ event: 'call_ended', call: { call_id: 'c1', agent_id: AGENT } });
  assert.equal(r.status, 204);
  assert.equal(r.fetchCalls.length, 0);
});

test('alerts Slack and SMS with allow-listed fields only, never transcript or summary', async () => {
  const r = await run(
    analyzedCall({
      caller_name: 'Jane Kim',
      callback_number: '(562) 555-0123',
      language: 'ko',
      intent: 'reschedule',
      service: 'Botox',
      preferred_times: 'Tuesday afternoon',
      sms_sent: 'false',
      needs_staff_followup: true,
      urgency: 'high',
      symptoms: 'pregnant, on accutane',
    }),
  );
  assert.equal(r.status, 200);
  assert.equal(r.body.alerted, true);
  assert.equal(r.fetchCalls.length, 2);

  const slack = r.fetchCalls.find((c) => c.url.includes('slack'));
  const text = JSON.parse(slack.init.body).text;
  assert.match(text, /SkinPress — Urgent call review/);
  assert.doesNotMatch(text, /Jane|562555|Botox|Tuesday|Reschedule|Korean|call_123/i);
  assert.doesNotMatch(text, /pregnan|accutane|transcript|rec\.wav/i);

  const sms = r.fetchCalls.find((c) => c.url.includes('twilio'));
  assert.match(sms.url, /Accounts\/AC_test\/Messages\.json$/);
  const form = new URLSearchParams(sms.init.body);
  assert.equal(form.get('To'), '+15555550100');
  assert.equal(form.get('From'), '+15555550199');
  assert.equal(form.get('Body'), text);
});

test('no alert when the agent says no follow-up is needed', async () => {
  const r = await run(analyzedCall({ needs_staff_followup: false, sms_sent: true }));
  assert.equal(r.status, 200);
  assert.equal(r.body.alerted, false);
  assert.equal(r.fetchCalls.length, 0);
});

test('alerts when analysis is missing, without revealing caller ID', async () => {
  const r = await run(analyzedCall({}));
  assert.equal(r.body.alerted, true);
  const text = JSON.parse(r.fetchCalls.find((c) => c.url.includes('slack')).init.body).text;
  assert.doesNotMatch(text, /15625550123|callback needed/i);
  assert.match(text, /Call History/);
});

test('ALERT_ON_ALL_CALLS alerts even when no follow-up is flagged', async () => {
  const r = await run(analyzedCall({ needs_staff_followup: false }), { envOverrides: { ALERT_ON_ALL_CALLS: 'true' } });
  assert.equal(r.body.alerted, true);
});

test('missing agent route returns a retryable error without delivery', async () => {
  const r = await run(analyzedCall({ needs_staff_followup: true }, { agent_id: 'agent_other' }));
  assert.equal(r.status, 503);
  assert.equal(r.body.reason, 'no route');
  assert.equal(r.fetchCalls.length, 0);
});

test('a default route catches agents without their own entry', async () => {
  const r = await run(analyzedCall({ needs_staff_followup: true }, { agent_id: 'agent_other' }), {
    envOverrides: { ALERT_ROUTES: JSON.stringify({ default: { slack_webhook_url: 'https://hooks.slack.test/d' } }) },
  });
  assert.equal(r.body.alerted, true);
  assert.equal(r.fetchCalls[0].url, 'https://hooks.slack.test/d');
});

test('returns 502 when every channel fails, so Retell retries; then dedupes after success', async () => {
  const payload = analyzedCall({ needs_staff_followup: true });
  const failed = await run(payload, { fetchStatus: 500 });
  assert.equal(failed.status, 502);

  const ok = await run(payload);
  assert.equal(ok.body.alerted, true);

  const retry = await run(payload);
  assert.equal(retry.body.duplicate, true);
  assert.equal(retry.fetchCalls.length, 0);
});

test('free-text fields are trimmed and enum fields are constrained', () => {
  const f = extractAlertFields({
    call_id: 'c',
    agent_id: 'a',
    call_analysis: {
      custom_analysis_data: {
        caller_name: 'A\nvery\tlong name '.repeat(10),
        intent: 'wants to discuss her medication history',
        urgency: 'EXTREME',
        language: 'Spanish',
        callback_number: 'call me at home',
      },
    },
  });
  assert.ok(f.callerName.length <= 40);
  assert.doesNotMatch(f.callerName, /[\n\t]/);
  assert.equal(f.intent, 'other');
  assert.equal(f.urgency, '');
  assert.equal(f.language, 'Other');
  assert.equal(f.callbackNumber, '');
  assert.doesNotMatch(formatAlert(f), /medication/);
});

test('cleanPhone keeps digits and a leading plus only', () => {
  assert.equal(cleanPhone('+1 (562) 555-0123'), '+15625550123');
  assert.equal(cleanPhone('555'), '');
  assert.equal(shouldAlert({ hasAnalysis: true, needsFollowup: null }), true);
});

const EMAIL_ENV = {
  ALERT_ROUTES: JSON.stringify({ [AGENT]: { business: 'SkinPress', email_to: ['desk@skinpress.test', 'not an email'] } }),
  RESEND_API_KEY: 're_test',
  ALERT_EMAIL_FROM: 'Sarah <alerts@junivoai.test>',
};

test('emails the desk through Resend with the alert as subject and body', async () => {
  const r = await run(
    analyzedCall({ caller_name: 'Jane Kim', callback_number: '5625550123', service: 'Botox', needs_staff_followup: true }),
    { envOverrides: EMAIL_ENV },
  );
  assert.equal(r.status, 200);
  assert.equal(r.body.alerted, true);
  assert.equal(r.fetchCalls.length, 1);
  const call = r.fetchCalls[0];
  assert.equal(call.url, 'https://api.resend.com/emails');
  assert.equal(call.init.headers.Authorization, 'Bearer re_test');
  assert.match(call.init.headers['Idempotency-Key'], /^retell-review-v3-[a-f0-9]{64}$/);
  const body = JSON.parse(call.init.body);
  assert.deepEqual(body.to, ['desk@skinpress.test']);
  assert.equal(body.from, 'Sarah <alerts@junivoai.test>');
  assert.equal(body.subject, 'SkinPress — Call review');
  assert.doesNotMatch(body.text, /Jane|Botox|562555|call_123/);
  assert.doesNotMatch(body.text, /pregnan|accutane/i);
});

test('email without Resend settings fails, so Retell retries', async () => {
  const r = await run(analyzedCall({ needs_staff_followup: true }), {
    envOverrides: { ...EMAIL_ENV, RESEND_API_KEY: '' },
  });
  assert.equal(r.status, 502);
  assert.equal(r.fetchCalls.length, 0);
});

test('post-call custom function body { name, call, args } alerts from call_analysis', async () => {
  const { event, ...rest } = analyzedCall({ caller_name: 'Min Park', needs_staff_followup: true });
  assert.equal(event, 'call_analyzed');
  const r = await run({ name: 'staff_alert', ...rest, args: { caller_name: 'ignored when analysis has it' } }, {
    envOverrides: EMAIL_ENV,
  });
  assert.equal(r.body.alerted, true);
  assert.doesNotMatch(JSON.parse(r.fetchCalls[0].init.body).text, /Min Park|ignored when/);
});

test('post-call custom function falls back to args when the call has no analysis', async () => {
  const r = await run(
    {
      name: 'staff_alert',
      call: { call_id: 'call_9', agent_id: AGENT, from_number: '+15625550999', transcript: 'secret' },
      args: { caller_name: 'Lee', service: 'Hydrafacial', needs_staff_followup: 'true', urgency: '{{urgency}}' },
    },
    { envOverrides: EMAIL_ENV },
  );
  assert.equal(r.body.alerted, true);
  const text = JSON.parse(r.fetchCalls[0].init.body).text;
  assert.doesNotMatch(text, /Lee|Hydrafacial|15625550999/);
  assert.doesNotMatch(text, /\{\{|secret/);
});

test('args-only body alerts; unfilled template ids are dropped and the default route is used', async () => {
  const r = await run(
    { call_id: '{{call_id}}', agent_id: '{{agent_id}}', caller_name: 'Kim', callback_number: '562 555 0101', needs_staff_followup: true },
    { envOverrides: { ...EMAIL_ENV, ALERT_ROUTES: JSON.stringify({ default: { email_to: 'desk@skinpress.test' } }) } },
  );
  assert.equal(r.body.alerted, true);
  const call = r.fetchCalls[0];
  assert.equal(call.init.headers['Idempotency-Key'], undefined);
  assert.doesNotMatch(JSON.parse(call.init.body).text, /Call ID|Kim|555/);
});

test('a route with no usable channel reports a configuration failure', async () => {
  const r = await run(analyzedCall({ needs_staff_followup: true }), {
    envOverrides: { ...EMAIL_ENV, ALERT_ROUTES: JSON.stringify({ [AGENT]: { email_to: ['typo-at-example.com'] } }) },
  });
  assert.equal(r.status, 503);
  assert.equal(r.body.reason, 'no channel');
  assert.equal(r.fetchCalls.length, 0);
});

test('a body that is none of the three shapes is rejected', async () => {
  const r = await run({ hello: 'world' });
  assert.equal(r.status, 400);
  const arr = await run([1, 2]);
  assert.equal(arr.status, 400);
});

function mockRes() {
  return {
    statusCode: 0,
    headers: {},
    payload: undefined,
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.payload = b; return this; },
    end() { return this; },
  };
}

test('HTTP handler reads the raw stream and rejects non-POST', async () => {
  const getRes = mockRes();
  await handler({ method: 'GET', headers: {} }, getRes);
  assert.equal(getRes.statusCode, 405);

  process.env.RETELL_WEBHOOK_API_KEY = KEY;
  try {
    const rawBody = JSON.stringify({ event: 'call_started', call: { call_id: 'x' } });
    const req = Readable.from([Buffer.from(rawBody)]);
    req.method = 'POST';
    req.headers = { 'x-retell-signature': await sign(rawBody, KEY) };
    const res = mockRes();
    await handler(req, res);
    assert.equal(res.statusCode, 204);
  } finally {
    delete process.env.RETELL_WEBHOOK_API_KEY;
  }
});

test('caller ID never fills an empty, partial, conflicting or declined callback', () => {
  const call = { from_number: '+15625550123' };
  for (const number of ['', '5550123', '310555012', '31055501234', '3105550123 ext 4', 'wrong 3105550123']) {
    assert.equal(extractAlertFields(call, { needs_staff_followup: true, callback_number: number }).callbackNumber, '');
  }
  assert.equal(extractAlertFields(call, { needs_staff_followup: false, callback_number: '3105550123' }).callbackNumber, '');
});

test('a blank analysis and a corrected delivery share one generic review notice', async () => {
  const a = await run(analyzedCall({}), { envOverrides: EMAIL_ENV });
  assert.doesNotMatch(a.fetchCalls[0].init.body, /call_123|555|callback needed/i);
  const b = await run(analyzedCall({needs_staff_followup:true, callback_number:'3105550123'}), {envOverrides:EMAIL_ENV});
  assert.equal(b.body.duplicate,true);
  const c = await run(analyzedCall({needs_staff_followup:true, urgency:'high'}), {envOverrides:EMAIL_ENV});
  assert.match(JSON.parse(c.fetchCalls[0].init.body).subject,/Urgent/);
});

test('absent routing configuration is visible to the sender', async () => {
  const r = await run(analyzedCall({needs_staff_followup:true}), {envOverrides:{ ALERT_ROUTES:'{}' }});
  assert.equal(r.status,503);
  assert.equal(r.fetchCalls.length,0);
});


const inbound = { direction: 'inbound', call_type: 'phone_call' };
const failure = (extra = {}) => ({
  event: 'call_ended',
  call: { call_id: 'call_123', agent_id: AGENT, ...inbound, call_status: 'error', ...extra },
});

test('urgent requests get a private review even when callback was declined', async () => {
  const r = await run(analyzedCall({
    needs_staff_followup: false, urgency: 'high', callback_number: '5625550123', caller_name: 'Private Name',
  }, inbound), { envOverrides: EMAIL_ENV });
  assert.equal(r.body.alerted, true);
  assert.match(JSON.parse(r.fetchCalls[0].init.body).subject, /Urgent/);
  assert.doesNotMatch(JSON.stringify(r.fetchCalls), /call_123|562555|Private Name|Botox/i);
  assert.equal((await run(failure())).body.duplicate, true);
});

test('failed inbound end and analysis generate one regular notice with a stable private retry key', async () => {
  const first = await run(failure(), { envOverrides: EMAIL_ENV });
  assert.equal(first.body.alerted, true);
  assert.equal(first.fetchCalls.length, 1);
  const next = analyzedCall({ needs_staff_followup: false }, { ...inbound, call_status: 'error' });
  const second = await run(next, { envOverrides: EMAIL_ENV });
  assert.equal(second.body.duplicate, true);
  assert.equal(second.fetchCalls.length, 0);
  _resetSeen();
  const cold = await run(next, { envOverrides: EMAIL_ENV });
  assert.deepEqual(cold.fetchCalls[0].init.headers, first.fetchCalls[0].init.headers);
  assert.equal(cold.fetchCalls[0].init.body, first.fetchCalls[0].init.body);
});

test('call_ended handles failures only on identified inbound phone calls', async () => {
  for (const extra of [
    { call_status: 'not_connected' },
    { call_status: 'ended', disconnection_reason: 'no_valid_payment' },
    { call_status: 'ended', disconnection_reason: 'error_retell' },
    { call_status: 'ended', disconnection_reason: 'sip_routing_error' },
  ]) {
    _resetSeen();
    assert.equal((await run(failure(extra))).body.alerted, true);
  }
  for (const extra of [
    { call_status: 'ended', disconnection_reason: 'user_hangup' },
    { call_status: 'ended', disconnection_reason: 'call_transfer' },
    { direction: undefined }, { call_type: undefined },
  ]) {
    assert.equal((await run(failure(extra), { envOverrides: { ALERT_ON_ALL_CALLS: 'true' } })).status, 204);
  }
  assert.equal((await run(failure({call_id: ''}))).status, 400);
});

test('unsuccessful analyzed inbound call needs review, no implied callback', async () => {
  const payload = analyzedCall({ needs_staff_followup: false, callback_number: '5625550123' }, inbound);
  payload.call.call_analysis.call_successful = false;
  const r = await run(payload, { envOverrides: EMAIL_ENV });
  assert.equal(r.body.alerted, true);
  assert.doesNotMatch(JSON.stringify(r.fetchCalls), /562555|call_123/);
  assert.equal(extractAlertFields(payload.call).callbackNumber, '');
});

test('web and outbound calls are ignored for every payload type even with all-call alerts', async () => {
  for (const source of [{ call_type: 'web_call' }, { direction: 'outbound' }]) {
    const call = analyzedCall({ needs_staff_followup: true, urgency: 'high' }, source).call;
    for (const payload of [
      { event: 'call_analyzed', call }, failure(source), { name: 'review', call },
      { ...source, call_id: 'x', agent_id: AGENT, needs_staff_followup: true },
      { name: 'review', call: { agent_id: AGENT }, args: { ...source, needs_staff_followup: true } },
    ]) {
      const r = await run(payload, { envOverrides: { ALERT_ON_ALL_CALLS: 'true' } });
      assert.equal(r.status, 204);
      assert.equal(r.fetchCalls.length, 0);
    }
  }
});

test('simultaneous delivery shares success or failure and retries after a failed send', async () => {
  const rawBody = JSON.stringify(failure());
  const signature = await sign(rawBody, KEY);
  for (const ok of [false, true]) {
    let attempts = 0;
    const invoke = () => handleRetellWebhook({
      rawBody, signature, env: env(EMAIL_ENV),
      fetchImpl: async () => {
        attempts++;
        await new Promise(resolve => setTimeout(resolve, 25));
        return { ok, status: ok ? 200 : 500 };
      },
    });
    const both = await Promise.all([invoke(), invoke()]);
    assert.equal(attempts, 1);
    assert.ok(both.every(r => r.status === (ok ? 200 : 502)));
    assert.equal(both.filter(r => r.body.duplicate).length, ok ? 1 : 0);
  }
});

test('unrouted retries remain eligible once corrected and an urgency escalation gets through once', async () => {
  const missing = { ALERT_ROUTES: JSON.stringify({ other: { email_to: 'other@demo.test' } }) };
  assert.equal((await run(failure(), { envOverrides: missing })).status, 503);
  assert.equal((await run(failure())).body.alerted, true);
  const urgent = analyzedCall({ urgency: 'high', needs_staff_followup: false }, inbound);
  assert.equal((await run(urgent)).body.alerted, true);
  assert.equal((await run(urgent)).body.duplicate, true);
});
