// Mid-chat staff review only. This function never messages the customer.
import { parseRoutes, sendAlert, verifySignature } from './retellAlert.js';
import { isTest } from './portalFeed.js';
import { handoffMethod, handoffTurn } from './smsConsent.js';
import { loadClients } from './clients.js';

const ID = /^[A-Za-z0-9_-]{1,160}$/;
const validId = id => typeof id === 'string' && ID.test(id);
const record = value => value != null && typeof value === 'object' && !Array.isArray(value);
const decline = (status = 200) => ({ status, body: { accepted: false } });
const notice = method => [
  method === 'text' ? 'SMS inquiry requesting a text reply' : 'SMS inquiry requesting a callback',
  'Open Retell Chat History and review the inbound SMS thread with the request_staff_followup tool call.',
  'Check the latest messages for consent, the requested method and the correct number before contacting anyone.',
  'Do not contact the sender if consent is unclear or withdrawn. Respect all opt-outs.',
].join('\n');

function excluded(row, agent) {
  return isTest(row) || row.is_escalated === true || row.end_timestamp != null
    || (row.agent_id != null && row.agent_id !== agent)
    || (row.direction != null && row.direction !== 'inbound')
    || (row.chat_status != null && row.chat_status !== 'ongoing')
    || (row.chat_type != null && row.chat_type !== 'sms_chat')
    || (row.call_type != null && row.call_type !== 'sms_chat');
}

function liveInbound(row, agent) {
  if (row.agent_id !== agent || row.chat_type !== 'sms_chat' || row.chat_status !== 'ongoing') return false;
  if (row.direction === 'inbound') return true;
  // Get Chat may omit direction. Require independent evidence of who initiated it.
  const messages = row.message_with_tool_calls;
  return Array.isArray(messages) && messages.find(m =>
    ['user', 'agent', 'transfer_target', 'sms'].includes(m?.role))?.role === 'user';
}

export async function handleSmsHandoff({ rawBody, signature, env = process.env, fetchImpl = globalThis.fetch }) {
  const key = env.RETELL_WEBHOOK_API_KEY;
  if (!key) return decline(500);
  if (!(await verifySignature(rawBody, key, signature))) return decline(401);
  let payload;
  try { payload = JSON.parse(rawBody); } catch { return decline(400); }
  if (!record(payload) || payload.name !== 'request_staff_followup' || payload.event != null
      || payload.event_type != null || (payload.chat != null && payload.call != null)) return decline(400);
  const method = handoffMethod(payload.args);
  if (!method) return decline();

  // Only use identifiers in Retell's signed context. Never take an ID, destination,
  // number, or free text from the model's arguments.
  const row = payload.chat ?? payload.call;
  const id = row?.chat_id ?? payload.call?.call_id;
  if (!record(row) || !validId(id) || (row.call_id != null && row.call_id !== id)) return decline();
  // An SMS request must carry the registered SMS agent in the signed
  // envelope. A missing agent must never pick the first business by default.
  const multi = !!String(env.PORTAL_CLIENTS ?? '').trim();
  const clients = loadClients(env);
  const client = multi ? clients.find(c=>validId(row.agent_id) && c.sms===row.agent_id) : clients[0];
  if (!client) return decline();
  const agent = client.sms;
  const voice = client.voice[0]?.id;
  if (!validId(agent) || !validId(voice)) return decline(503);
  if (excluded(payload, agent) || excluded(row, agent)) return decline();
  const routes = parseRoutes(env.ALERT_ROUTES);
  const route = Object.hasOwn(routes, voice) ? routes[voice] : null;
  if (!route?.email_to || !env.RESEND_API_KEY || !env.ALERT_EMAIL_FROM) return decline(503);

  const signed = row.message_with_tool_calls;
  const original = handoffTurn(signed, Date.now());
  if (signed != null && !original) return decline();
  let turn = original;
  if (!liveInbound(row, agent) || !turn) {
    const token = env.SECRET_API_KEY_RETELL?.trim();
    if (!token || /\s/.test(token)) return decline(503);
    try {
      const response = await fetchImpl('https://api.retellai.com/get-chat/' + id, {
        method: 'GET', headers: { Authorization: 'Bearer ' + token },
        cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(3000),
      });
      if (!response.ok) return decline(response.status === 404 ? 200 : 502);
      const chat = await response.json();
      if (!record(chat) || chat.chat_id !== id || excluded(chat, agent) || !liveInbound(chat, agent)) return decline();
      turn = handoffTurn(chat.message_with_tool_calls, Date.now());
      if (!turn || (original && (original.method !== turn.method || original.time !== turn.time
          || original.id !== turn.id))) return decline();
    } catch {
      return decline(502); // Never log a provider response, URL or payload.
    }
  }

  if (turn.method === 'clarify') return { status: 200, body: { accepted: false, clarify: true } };
  if (turn.method !== method) return decline();

  // Deduplicate the signed user turn, not the entire chat. A later request
  // using the same method must reach staff too. Old messages may lack an ID.
  // sendAlert exposes only a fixed-length keyed digest to the mail provider.
  const turnKey = JSON.stringify([agent, id, method, turn.time, validId(turn.id) ? turn.id : null]);
  const { sent, failed } = await sendAlert({ email_to: route.email_to }, notice(method), {
    env, fetchImpl, callId: 'sms-followup/v2/' + turnKey,
  });
  if (!sent) return decline(failed ? 502 : 503);
  return { status: 200, body: { accepted: true, method } };
}
