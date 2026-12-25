// Server-only. Only added businesses receive limited review fields. No
// transcript, caller ID, provider identifiers or costs cross this boundary.
// https://docs.retellai.com/api-references/list-calls
// https://docs.retellai.com/api-references/list-chats
import { createHmac } from 'node:crypto';
import { loadClients } from './clients.js';
import { confirmedNumber } from './callback.js';
import { handoffTurn } from './smsConsent.js';

const WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_PAGES = 6;
const PAGE_SIZE = 50;
const VALID_ID = /^[A-Za-z0-9_-]{1,160}$/;
const FAILED_REASONS = new Set([
  'concurrency_limit_reached', 'no_concurrency_fallback', 'no_valid_payment',
  'credit_exhausted', 'budget_reached', 'dial_busy', 'dial_failed', 'dial_no_answer',
  'invalid_destination', 'telephony_provider_permission_denied',
  'telephony_provider_unavailable', 'sip_routing_error', 'network_blocked',
  'registered_call_timeout', 'transfer_cancelled',
]);

function text(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function flag(value) {
  if (value === true || ['true', 'yes', 'y', '1'].includes(text(value))) return true;
  if (value === false || ['false', 'no', 'n', '0'].includes(text(value))) return false;
  return undefined;
}

export function isTest(row) {
  const nonLive = /(?:^|[^a-z])(test(?:ing)?|demo|simulat(?:ion|ed)|sandbox|preview|staging|dev|development|qa|draft)(?:$|[^a-z])/;
  for (const entry of [row, row.metadata, row.custom_attributes, row.retell_llm_dynamic_variables]) {
    if (!entry || typeof entry !== 'object') continue;
    if (['test', 'is_test', 'test_call', 'test_chat', 'is_test_call', 'is_test_chat',
      'is_simulation', 'simulation', 'is_sandbox', 'is_demo'].some(k => flag(entry[k]) === true || entry[k] === 1)) return true;
    if (['agent_tag', 'source', 'environment', 'mode', 'type', 'origin'].some(k => nonLive.test(text(entry[k])))) return true;
    if (entry.simulation_id || entry.test_case_id || entry.test_run_id) return true;
  }
  return false;
}

function language(raw, fallback) {
  const lang = text(raw);
  if (['en', 'en-us', 'english', '영어'].includes(lang)) return 'EN';
  if (['ko', 'ko-kr', 'kr', 'korean', '한국어'].includes(lang)) return 'KO';
  return fallback;
}

// Only use a matched tool result. Client messages and generated prose cannot
// declare that an alert succeeded. An unfinished request still needs review.
function handoffReason(messages) {
  if (!Array.isArray(messages)) return null;
  const index = messages.findLastIndex(m =>
    m?.role === 'tool_call_invocation' && m.name === 'request_staff_followup');
  if (index < 0) return null;
  const id = messages[index].tool_call_id;
  const turn = handoffTurn(messages.slice(0, index + 1), messages[index].created_timestamp);
  if (!turn || turn.method === 'clarify') return null;
  if (messages.slice(index + 1).some(m => m?.role === 'user')) return 'Review';
  if (typeof id !== 'string' || !id) return 'Review';
  const result = messages.slice(index + 1).find(m =>
    m?.role === 'tool_call_result' && m.tool_call_id === id);
  if (result?.successful === false) return 'Review';
  try {
    const data = JSON.parse(result?.content);
    if (data?.method !== turn.method) return 'Review';
    if (data?.accepted === true && data.method === 'call') return 'Call requested';
    if (data?.accepted === true && data.method === 'text') return 'Text requested';
  } catch { /* Missing, timed out or malformed. */ }
  return 'Review';
}

// Keep signed staff notices and the private desk aligned. A review signal
// alone never establishes permission to call or expose a contact number.
export function reviewSignals(row, voice, data) {
  const analysis = voice ? row.call_analysis : row.chat_analysis;
  const fields = data ?? analysis?.custom_analysis_data ?? {};
  const status = voice ? row.call_status : row.chat_status;
  const disconnect = text(row.disconnection_reason);
  const failed = ['error', 'not_connected'].includes(status)
    || disconnect.startsWith('error_') || FAILED_REASONS.has(disconnect)
    || flag(voice ? analysis?.call_successful : analysis?.chat_successful) === false;
  const staff = flag(fields.staff_requested) === true || flag(fields.callback_requested) === true
    || disconnect === 'user_requested_callback' || row.is_escalated === true;
  const urgent = ['high', 'urgent'].includes(text(fields.urgency));
  return { failed, staff, urgent };
}

function outcome(row, voice, fallback) {
  const analysis = voice ? row.call_analysis : row.chat_analysis;
  const fields = analysis?.custom_analysis_data || {};
  const followUp = flag(fields.needs_staff_followup);
  const status = voice ? row.call_status : row.chat_status;
  const { failed, staff, urgent } = reviewSignals(row, voice, fields);
  // On these phone agents the sole allowed SMS action is a booking link.
  // Do not infer a booking, completed visit or even a click from a sent link.
  const link = flag(fields.booking_link_sent) === true
    || (voice && fields.booking_link_sent == null && flag(fields.sms_sent) === true);
  let reason = link ? 'Booking link' : 'Inquiry';
  if (followUp === true || (voice && followUp == null && !['registered', 'ongoing'].includes(status))) reason = 'Review';
  if (staff) reason = 'Staff requested';
  if (!voice) reason = handoffReason(row.message_with_tool_calls) ?? reason;
  if (failed) reason = 'Failed';
  if (urgent) reason = 'Urgent';
  return {
    lang: language(fields.language, fallback), reason,
    review: !['Inquiry', 'Booking link'].includes(reason), link,
  };
}

// Who to call back, for signed-in staff of a client without a Retell login. Taken from the
// call record each time and never saved here. A number that isn't ten digits is left out.
function contact(fields = {}) {
  const short = (value, max) => {
    if (typeof value !== 'string') return '';
    const limited = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max);
    // Phone numbers belong in the confirmed field only.
    return limited.replace(/\D/g, '').length >= 7 ? '' : limited;
  };
  const digits = confirmedNumber(fields).replace(/^\+?1(?=\d{10}$)/, '');
  return {
    name: short(fields.caller_name, 60), service: short(fields.service, 80), times: short(fields.preferred_times, 80),
    number: /^\d{10}$/.test(digits) ? digits.replace(/(\d{3})(\d{3})(\d{4})/, '($1) $2-$3') : '',
  };
}

function classify(row, channel, ids, start, now, secret, languages, contacts) {
  const voice = channel === 'Call';
  if (!row || typeof row !== 'object') return { incomplete: true };
  if (!ids.includes(row.agent_id) || isTest(row)) return null;
  if (voice) {
    if (row.call_type !== 'phone_call' || row.direction !== 'inbound') return null;
  } else {
    if (row.chat_type !== 'sms_chat' || (row.direction != null && row.direction !== 'inbound')) return null;
    // v3 permits inbound filtering but ChatResponse can omit direction.
    // Require an initiating user role as independent evidence in that case.
    if (row.direction == null) {
      const messages = row.message_with_tool_calls;
      if (!Array.isArray(messages)) return { incomplete: true };
      const first = messages.find(m => ['user', 'agent', 'transfer_target', 'sms'].includes(m?.role));
      if (!first) return { incomplete: true };
      if (first.role !== 'user') return null;
    }
  }
  const at = row.start_timestamp;
  const raw = voice ? row.call_id : row.chat_id;
  if (!Number.isSafeInteger(at) || typeof raw !== 'string' || !VALID_ID.test(raw)) return { incomplete: true };
  if (at < start || at > now) return null;
  const id = 'r_' + createHmac('sha256', secret)
    .update('portal-feed/v1/' + channel + '/' + row.agent_id + '/' + raw).digest('hex').slice(0, 24);
  // Match the dashboard's Unknown option and manually logged inquiries.
  const fallback = voice ? (languages[row.agent_id] ?? '-') : '-';
  const item = { id, at, channel, ...outcome(row, voice, fallback) };
  if (contacts && voice && item.review) item.contact = contact(row.call_analysis?.custom_analysis_data ?? {});
  if (!voice && item.review && Array.isArray(row.message_with_tool_calls)) {
    const event = row.message_with_tool_calls.findLast(m =>
      m?.role === 'tool_call_invocation' && m.name === 'request_staff_followup');
    const when = event?.created_timestamp;
    if (Number.isSafeInteger(when) && when >= at && when <= now) item.requestedAt = when;
  }
  return item;
}

const inList = value => ({ type: 'enum', op: 'in', value: [value] });

async function readChannel({ channel, ids, languages = {}, contacts = false, expected, now, token, secret, fetchImpl }) {
  const items = new Map();
  let ok = false;
  let partial = false;
  const result = () => ({ items: [...items.values()], status: { ok, partial } });
  if (!Number.isSafeInteger(now) || now <= 0 || !token || /\s/.test(token)
      || typeof secret !== 'string' || secret.trim().length < 32 || secret === token
      || !ids.length || ids.some(id => !VALID_ID.test(id)) || new Set(ids).size !== ids.length) return result();

  const voice = channel === 'Call';
  if (voice && ids.length > (expected ?? 10)) return result();
  const start = now - WINDOW_MS;
  const endpoint = voice ? 'https://api.retellai.com/v3/list-calls' : 'https://api.retellai.com/v3/list-chats';
  const filter_criteria = {
    agent: ids.map(agent_id => ({ agent_id })),
    direction: inList('inbound'),
    [voice ? 'call_type' : 'chat_type']: inList(voice ? 'phone_call' : 'sms_chat'),
    start_timestamp: { type: 'range', op: 'bt', value: [start, now] },
  };
  const cursors = new Set();
  let cursor;
  try {
    const signal = AbortSignal.timeout(7000);
    for (let page = 0; page < MAX_PAGES; page++) {
      const response = await fetchImpl(endpoint, {
        method: 'POST', cache: 'no-store', redirect: 'error', signal,
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ filter_criteria, sort_order: 'descending', limit: PAGE_SIZE,
          ...(cursor ? { pagination_key: cursor } : {}) }),
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!Array.isArray(data?.items) || typeof data.has_more !== 'boolean') throw new Error();
      ok = true;
      if (voice && expected && ids.length !== expected) partial = true;
      for (const row of data.items) {
        const item = classify(row, channel, ids, start, now, secret, languages, contacts);
        if (item?.incomplete) partial = true;
        else if (item && !items.has(item.id)) items.set(item.id, item);
      }
      if (!data.has_more) return result();
      cursor = data.pagination_key;
      if (typeof cursor !== 'string' || !cursor || cursor.length > 4096 || cursors.has(cursor)) break;
      cursors.add(cursor);
    }
    partial = true;
  } catch {
    // Do not log, return, or rethrow provider responses or credential errors.
    partial = ok;
  }
  return result();
}

/** Only the given client's own agents are ever asked for, and rows from any other agent are dropped. */
export async function loadFeed({ env = process.env, client = loadClients(env)[0], fetchImpl = fetch, now = Date.now() } = {}) {
  const shared = {
    now, fetchImpl, secret: env.PORTAL_SECRET,
    token: typeof env.SECRET_API_KEY_RETELL === 'string' ? env.SECRET_API_KEY_RETELL.trim() : '',
  };
  const [calls, chats] = await Promise.all([
    readChannel({ ...shared, channel: 'Call', ids: client.voice.map(v => v.id), expected: client.voiceCount, contacts: client.contacts === true,
      languages: Object.fromEntries(client.voice.map(v => [v.id, v.language])) }),
    client.sms == null ? { items: [] } : readChannel({ ...shared, channel: 'SMS', ids: [client.sms] }),
  ]);
  return {
    items: [...calls.items, ...chats.items].sort((a, b) => b.at - a.at || a.id.localeCompare(b.id)),
    sources: { Call: calls.status, ...(chats.status ? { SMS: chats.status } : {}) },
  };
}
