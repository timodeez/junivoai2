// Staff-alert logic for Retell's post-call webhook (plan step 18).
//
// Rules this file enforces:
// - Only review notices leave the webhook. Verify the latest call in Retell.
// - Alerts are routed by agent_id (ALERT_ROUTES env var), so one deployment can
//   serve several businesses without business ids or numbers in code.
// - Logs and review notices exclude caller details and raw call IDs.

import { createHmac } from 'node:crypto';
import { verify } from 'retell-sdk';
import { loadClients, mayUseDefaultRoute, seesContacts } from './clients.js';
import { isTest } from './portalFeed.js';
import { confirmedNumber } from './callback.js';
export { cleanPhone } from './callback.js';

// Post-call analysis fields the Retell agents must define (see docs/retell-config-checklist.md).
export const ANALYSIS_FIELDS = [
  'caller_name',
  'callback_number',
  'callback_confirmed',
  'language',
  'intent',
  'service',
  'preferred_times',
  'sms_sent',
  'needs_staff_followup',
  'urgency',
];

const INTENTS = ['new_booking', 'reschedule', 'cancel', 'question', 'complaint', 'other'];
const URGENCIES = ['low', 'normal', 'high'];
const LANGUAGES = { en: 'English', english: 'English', ko: 'Korean', korean: 'Korean' };

const MAX_FIELD = 60;

// Technical failures can arrive before analysis, or without a follow-up flag.
// A failed call authorizes a private review only, never contact with the caller.
const FAILED_REASONS = new Set([
  'concurrency_limit_reached', 'no_valid_payment', 'dial_busy', 'dial_failed',
  'dial_no_answer', 'invalid_destination', 'telephony_provider_permission_denied',
  'telephony_provider_unavailable', 'sip_routing_error', 'registered_call_timeout',
]);

function failedCall(call) {
  const reason = clean(call.disconnection_reason).toLowerCase();
  return ['error', 'not_connected'].includes(call.call_status)
    || reason.startsWith('error_') || FAILED_REASONS.has(reason)
    || toBool(call.call_analysis?.call_successful) === false;
}

function excludedSource(source) {
  const { call_type: type, direction } = source ?? {};
  return (type != null && !isUnfilledTemplate(type) && type !== 'phone_call')
    || (direction != null && !isUnfilledTemplate(direction) && direction !== 'inbound');
}

/** Collapse whitespace, drop control characters and cap the length. */
export function clean(value, max = MAX_FIELD) {
  if (value === null || value === undefined) return '';
  const s = String(value).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** Retell may deliver booleans as true/false or as strings. Unknown stays null. */
export function toBool(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase();
    if (['true', 'yes', 'y', '1'].includes(v)) return true;
    if (['false', 'no', 'n', '0'].includes(v)) return false;
  }
  return null;
}

function oneOf(value, allowed, fallback) {
  const v = clean(value, 30).toLowerCase().replace(/[\s-]+/g, '_');
  return allowed.includes(v) ? v : fallback;
}

/** A `{{variable}}` Retell didn't fill in counts as empty, not as a value. */
function isUnfilledTemplate(value) {
  return typeof value === 'string' && /^\s*\{\{[^}]*\}\}\s*$/.test(value);
}

// Some installations return additional consent signals. They may veto a
// callback, but are not required fields on every industry template.
const OPTIONAL_CONSENT = ['callback_requested','callback_consent','do_not_call','consent_withdrawn'];

/** Keep only known fields from an object, dropping empty and unfilled values. */
export function pickAnalysisFields(obj) {
  const out = {};
  if (!obj || typeof obj !== 'object') return out;
  for (const key of [...ANALYSIS_FIELDS,...OPTIONAL_CONSENT]) {
    const v = obj[key];
    if (v === null || v === undefined || v === '' || isUnfilledTemplate(v)) continue;
    out[key] = v;
  }
  return out;
}

/**
 * Reduce a Retell `call` object to the alert fields. Anything not listed in
 * ANALYSIS_FIELDS is ignored, whatever the agent puts there. `data` defaults
 * to the call's post-call analysis; a post-call function may pass its own.
 */
export function extractAlertFields(call = {}, data = pickAnalysisFields(call.call_analysis?.custom_analysis_data)) {
  const lang = clean(data.language, 20).toLowerCase();
  return {
    callId: clean(call.call_id, 160),
    agentId: clean(call.agent_id, 160),
    callerName: clean(data.caller_name, 40),
    callbackNumber: confirmedNumber(data),
    language: LANGUAGES[lang] || (lang ? 'Other' : ''),
    intent: oneOf(data.intent, INTENTS, data.intent ? 'other' : ''),
    service: clean(data.service, 40),
    preferredTimes: clean(data.preferred_times, 60),
    smsSent: toBool(data.sms_sent),
    needsFollowup: toBool(data.needs_staff_followup),
    urgency: oneOf(data.urgency, URGENCIES, ''),
    hasAnalysis: Object.keys(data).length > 0,
    failed: failedCall(call),
  };
}

/**
 * Should the desk hear about this call? Yes when the agent flagged a follow-up,
 * and also when analysis is missing or unclear: a missed callback costs more
 * than an extra alert. ALERT_ON_ALL_CALLS=true alerts on every analyzed call.
 */
export function shouldAlert(fields, { alertOnAll = false } = {}) {
  if (alertOnAll || fields.failed || fields.urgency === 'high') return true;
  if (!fields.hasAnalysis) return true;
  if (fields.needsFollowup === true) return true;
  if (fields.needsFollowup === null) return true;
  return false;
}

// A follow-up flag can be true even if the caller hung up during readback.
// Never put contact details or treatment information in an external notice.
export function formatAlert(fields, businessName = '', { dashboard = false } = {}) {
  const business = clean(businessName, 40);
  const title = [business, fields.urgency === 'high' ? 'Urgent call review' : 'Call review'].filter(Boolean).join(' — ');
  return [
    title,
    dashboard ? 'Sign in at https://www.junivoai.com/login to review this call. A callback may not be authorized.' : 'Open Call History in Retell to review this call.',
    'Only return a call after checking consent and the final number confirmed by the caller. Never use caller ID as a substitute.',
  ].join('\n');
}

/**
 * ALERT_ROUTES is JSON keyed by agent_id, with an optional "default" entry:
 * {"agent_abc": {"business": "SkinPress", "email_to": ["desk@example.com"], "slack_webhook_url": "https://hooks.slack.com/...", "sms_to": ["+15555550100"]}}
 * Every channel is optional. email_to needs RESEND_API_KEY and ALERT_EMAIL_FROM.
 */
export function parseRoutes(raw) {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    console.error('ALERT_ROUTES is not valid JSON');
    return {};
  }
}

// The default route belongs to the first client. Any other agent needs its own entry,
// so a missing one fails loudly instead of alerting the wrong business.
export function routeFor(routes, agentId, env = {}) {
  if (agentId && Object.hasOwn(routes,agentId)) return routes[agentId] || null;
  return mayUseDefaultRoute(env, agentId) ? routes.default || null : null;
}

async function fetchWithTimeout(fetchImpl, url, init, ms = 5000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function sendSlack(fetchImpl, url, text) {
  const res = await fetchWithTimeout(fetchImpl, url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error(`Slack returned ${res.status}`);
}

async function sendSms(fetchImpl, env, to, text) {
  const sid = env.TWILIO_ACCOUNT_SID;
  const token = env.TWILIO_AUTH_TOKEN;
  const from = env.TWILIO_FROM_NUMBER;
  if (!sid || !token || !from) throw new Error('Twilio is not configured');
  const auth = Buffer.from(`${sid}:${token}`).toString('base64');
  const res = await fetchWithTimeout(
    fetchImpl,
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
    {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ To: to, From: from, Body: text }).toString(),
    },
  );
  if (!res.ok) throw new Error(`Twilio returned ${res.status}`);
}

const EMAIL_RE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

function asList(value) {
  return Array.isArray(value) ? value : value ? [value] : [];
}

/**
 * Email through Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email).
 * One message goes to every address on the route. The idempotency key makes
 * Resend drop a resend of the same call's alert, even across instances.
 */
async function sendEmail(fetchImpl, env, to, text, idempotencyKey) {
  const key = env.RESEND_API_KEY;
  const from = env.ALERT_EMAIL_FROM;
  if (!key || !from) throw new Error('Email is not configured');
  const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  const res = await fetchWithTimeout(fetchImpl, 'https://api.resend.com/emails', {
    method: 'POST',
    headers,
    body: JSON.stringify({ from, to, subject: text.split('\n')[0], text }),
  });
  if (!res.ok) throw new Error(`Resend returned ${res.status}`);
}

/** Send to every channel the route names. Returns { sent, failed } counts. */
export async function sendAlert(route, text, { env = process.env, fetchImpl = globalThis.fetch, callId = '' } = {}) {
  const jobs = [];
  if (route.slack_webhook_url) jobs.push(() => sendSlack(fetchImpl, route.slack_webhook_url, text));
  for (const to of asList(route.sms_to)) jobs.push(() => sendSms(fetchImpl, env, to, text));
  const emailTo = asList(route.email_to).map((e) => String(e).trim()).filter((e) => EMAIL_RE.test(e));
  if (asList(route.email_to).length !== emailTo.length) console.error('ALERT_ROUTES has an invalid email_to address');
  if (emailTo.length) {
    const idem = callId && env.RESEND_API_KEY
      ? 'retell-review-v3-' + createHmac('sha256', env.RESEND_API_KEY).update(callId).digest('hex')
      : '';
    jobs.push(() => sendEmail(fetchImpl, env, emailTo, text, idem));
  }
  const results = await Promise.allSettled(jobs.map((job) => job()));
  const failed = results.filter((r) => r.status === 'rejected');
  if (failed.length) console.error('Alert channel failures:', failed.length);
  return { sent: results.length - failed.length, failed: failed.length };
}

/** Verify Retell's x-retell-signature against the raw request body. */
export async function verifySignature(rawBody, apiKey, signature) {
  if (!rawBody || !apiKey || !signature) return false;
  try {
    // retell-sdk 5.x returns a Promise here; it must be awaited.
    return (await verify(rawBody, apiKey, String(signature))) === true;
  } catch {
    return false;
  }
}

// Retell retries a webhook that doesn't get a 2xx. Remember recent call ids so
// a retry after a partial success doesn't alert twice from the same instance.
const recent = new Map();
const pending = new Map();
const RECENT_MS = 15 * 60 * 1000;

export function seenRecently(callId, now = Date.now()) {
  for (const [id, at] of recent) if (now - at > RECENT_MS) recent.delete(id);
  if (!callId) return false;
  if (recent.has(callId)) return true;
  return false;
}

export function markSeen(callId, now = Date.now()) {
  if (callId) recent.set(callId, now);
}

export function _resetSeen() {
  recent.clear();
  pending.clear();
}

/**
 * Retell reaches this route three ways; all are signed the same way:
 * - Agent webhook: `{ event, call }`. Only `call_analyzed` carries the analysis.
 * - Workflow post-call custom function: `{ name, call, args }` (no `event`).
 *   It runs after Post Call Extraction; analysis is read from
 *   `call.call_analysis` and, where missing, from `args`.
 * - The same function with "Payload: args only": the fields at the top level.
 */
export function parsePayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return { invalid: true };
  // Keep legacy post-call functions with no direction/type. Explicit web or
  // outbound metadata always wins, including on args-only functions.
  if ([payload, payload.call, payload.args].some(excludedSource)) return { ignore: true };
  if (typeof payload.event === 'string') {
    const call = payload.call && typeof payload.call === 'object' ? payload.call : {};
    if (payload.event === 'call_ended') {
      if (call.call_type !== 'phone_call' || call.direction !== 'inbound' || !failedCall(call)) {
        return { ignore: true };
      }
      if (!clean(call.call_id, 80)) return { invalid: true };
    } else if (payload.event !== 'call_analyzed') return { ignore: true };
    return { call, data: pickAnalysisFields(call.call_analysis?.custom_analysis_data) };
  }
  if (payload.call && typeof payload.call === 'object') {
    const call = payload.call;
    const data = {
      ...pickAnalysisFields(payload.args),
      ...pickAnalysisFields(call.call_analysis?.custom_analysis_data),
    };
    return { call, data };
  }
  const filled = (v) => (isUnfilledTemplate(v) ? undefined : v);
  const data = pickAnalysisFields(payload);
  const callId = filled(payload.call_id);
  if (Object.keys(data).length === 0 && !callId) return { invalid: true };
  const call = {
    call_id: callId, agent_id: filled(payload.agent_id),
    call_status: filled(payload.call_status), disconnection_reason: filled(payload.disconnection_reason),
  };
  return { call, data };
}

/**
 * Framework-neutral handler: give it the raw body, the signature header and
 * the environment; it returns { status, body } for the caller to send.
 */
export async function handleRetellWebhook({ rawBody, signature, env = process.env, fetchImpl = globalThis.fetch }) {
  const apiKey = env.RETELL_WEBHOOK_API_KEY;
  if (!apiKey) {
    console.error('RETELL_WEBHOOK_API_KEY is not set');
    return { status: 500, body: { error: 'Server configuration error' } };
  }
  if (!(await verifySignature(rawBody, apiKey, signature))) {
    return { status: 401, body: { error: 'Invalid signature' } };
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return { status: 400, body: { error: 'Invalid JSON' } };
  }

  const parsed = parsePayload(payload);
  // Normal completions wait for analysis. Failed inbound calls can alert sooner.
  if (parsed.ignore) return { status: 204, body: null };
  if (parsed.invalid) return { status: 400, body: { error: 'Unrecognized payload' } };

  if (isTest(payload) || isTest(parsed.call)) return { status: 204, body: null };
  let scope = '';
  if (String(env.PORTAL_CLIENTS ?? '').trim()) {
    // Only configured, signed voice contexts may create staff work. In a
    // shared workspace, a tool's free-form arguments cannot select a client.
    const agent = parsed.call.agent_id;
    const client = typeof agent === 'string' && agent && loadClients(env).find(c=>c.voice.some(v=>v.id===agent));
    if (!client || payload.chat != null || (payload.agent_id != null && payload.agent_id !== agent)) {
      return { status: 400, body: { error: 'Unrecognized agent' } };
    }
    const postCall = payload.event == null && payload.name === 'email_staff_alert' && payload.call != null;
    if (client.contacts && ((!postCall && !['call_analyzed','call_ended'].includes(payload.event)) ||
        parsed.call.call_type !== 'phone_call' || parsed.call.direction !== 'inbound' ||
        typeof parsed.call.call_id !== 'string' || !/^[A-Za-z0-9_-]{1,160}$/.test(parsed.call.call_id))) {
      return { status: 400, body: { error: 'Inbound call event required' } };
    }
    if (client.contacts) scope = client.id + '/' + agent + '/';
  }

  const fields = extractAlertFields(parsed.call, parsed.data);
  const alertOnAll = toBool(env.ALERT_ON_ALL_CALLS) === true;
  if (!shouldAlert(fields, { alertOnAll })) return { status: 200, body: { alerted: false } };
  // The private call record is authoritative. Allow urgent escalations through.
  const regular = fields.callId && 'review:' + scope + fields.callId;
  const urgent = fields.callId && 'urgent:' + scope + fields.callId;
  const alertKey = fields.urgency === 'high' ? urgent : regular;
  const duplicate = { status: 200, body: { alerted: false, duplicate: true } };
  if (seenRecently(alertKey)) return duplicate;
  // Concurrent end + analysis deliveries on a warm instance share the result.
  // A failed send must remain retryable for both requests.
  const active = pending.get(alertKey) || pending.get(urgent);
  if (active) {
    const result = await active;
    return result.body.alerted ? duplicate : result;
  }

  const routes = parseRoutes(env.ALERT_ROUTES);
  if (Object.keys(routes).length === 0) return { status: 503, body: { alerted: false, reason: 'missing configuration' } };
  const route = routeFor(routes, fields.agentId, env);
  if (!route) {
    console.error('No alert route for this agent');
    return { status: 503, body: { alerted: false, reason: 'no route' } };
  }

  const delivery = deliverReview(route, fields, env, fetchImpl, alertKey);
  if (alertKey) pending.set(alertKey, delivery);
  try {
    const result = await delivery;
    if (result.body.alerted) {
      markSeen(alertKey);
      markSeen(regular); // A delayed failure event cannot downgrade an urgent alert.
    }
    return result;
  } finally {
    if (alertKey) pending.delete(alertKey);
  }
}

async function deliverReview(route, fields, env, fetchImpl, alertKey) {
  const text = formatAlert(fields, route.business, { dashboard: seesContacts(env, fields.agentId) });
  const { sent, failed } = await sendAlert(route, text, { env, fetchImpl, callId: alertKey });
  if (sent === 0 && failed === 0) {
    // A config problem a retry can't fix (e.g. every email_to address is invalid).
    console.error('Alert route has no usable channel');
    return { status: 503, body: { alerted: false, reason: 'no channel' } };
  }
  if (sent === 0) {
    // Nothing reached the desk: let Retell retry.
    console.error('Alert not delivered');
    return { status: 502, body: { error: 'Alert delivery failed' } };
  }
  return { status: 200, body: { alerted: true, sent, failed } };
}
