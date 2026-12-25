// The paid public voice demo. Keep reservations separate from client records.
import { createHmac } from 'node:crypto';
import { isIP, SocketAddress } from 'node:net';
import { createStore } from './portalStore.js';

// Never include a client's phone agent here. It could text or alert real people.
export const DEMO_AGENTS = [
  'agent_b102f121a6b37b2e6a4b4a1f79',
  'agent_05f11e21300b9eed83d7b4a89e',
];
export const MAX_CALL_MS = 3 * 60 * 1000;
const PER_VISITOR = 4;
const AT_ONCE = 3; // starts within one call length
const pacific = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Los_Angeles' });
const limit = value => /^\d{1,4}$/.test(value ?? '') ? Number(value) : 0;
const paused = () => ({ status: 503, body: { error: 'Demo paused' } });

function sameSite(headers, env) {
  if (headers['sec-fetch-site'] && headers['sec-fetch-site'] !== 'same-origin') return false;
  const host = headers.host;
  if (!env.VERCEL && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return headers.origin === 'http://' + host;
  return ['junivoai.com', 'www.junivoai.com'].includes(host) && headers.origin === 'https://' + host;
}

// Include even disabled client entries. A typo in their login must not make
// an agent eligible for public web calls.
function isProductionAgent(agent, env) {
  const ids = (env.PORTAL_VOICE_IDS || '').split(',').map(v => v.trim());
  ids.push(env.PORTAL_SMS_ID?.trim());
  if (env.ALERT_ROUTES) ids.push(...Object.keys(JSON.parse(env.ALERT_ROUTES)));
  if (Object.hasOwn(env, 'PORTAL_CLIENTS')) {
    const entries = JSON.parse(env.PORTAL_CLIENTS);
    if (!Array.isArray(entries)) return true;
    for (const entry of entries) {
      if (!Array.isArray(entry.voice) || !entry.voice.length) return true;
      ids.push(...entry.voice.map(v => v.id.trim()), entry.sms?.trim());
    }
  }
  return ids.includes(agent);
}

// Collapse IPv4-mapped addresses and normalize compressed IPv6 before
// counting an IPv6 /64 as a single visitor. Only the daily hash is stored.
function network(ip) {
  const family = isIP(ip);
  if (family === 4) return ip;
  if (family !== 6) throw Error('Invalid address');
  const canonical = new SocketAddress({ family: 'ipv6', address: ip }).address;
  if (canonical.startsWith('::ffff:') && canonical.includes('.')) return canonical.slice(7);
  const [head, tail = ''] = canonical.split('::');
  const first = head ? head.split(':') : [];
  const last = tail ? tail.split(':') : [];
  return [...first, ...Array(8 - first.length - last.length).fill('0'), ...last].slice(0, 4).join(':');
}

function validRecord(data, day) {
  if (typeof data?.day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(data.day) || data.day > day ||
      !Number.isSafeInteger(data.total) || data.total < 0 ||
      !data.visitors || typeof data.visitors !== 'object' || Array.isArray(data.visitors) ||
      !Array.isArray(data.recent) || !data.recent.every(Number.isSafeInteger)) return false;
  let total = 0;
  for (const [visitor, count] of Object.entries(data.visitors)) {
    if (!/^[a-f0-9]{16}$/.test(visitor) || !Number.isSafeInteger(count) || count < 0) return false;
    total += count;
  }
  return total === data.total;
}

// Reserve all three allowances together. Only a conditional write conflict
// can be retried. A timed-out provider request might already have succeeded.
async function count(store, visitor, day, now, daily, personal) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data, etag } = await store.read('demo-quota');
    if (data === null ? etag !== null : !etag || !validRecord(data, day)) throw Error('Invalid demo counter');
    const today = data?.day === day ? data : { day, total: 0, visitors: {} };
    const mine = today.visitors[visitor] ?? 0;
    const recent = (data?.recent ?? []).filter(t => t > now - MAX_CALL_MS);
    if (recent.length >= AT_ONCE || today.total >= daily || mine >= personal) return false;
    try {
      await store.write('demo-quota', {
        day, total: today.total + 1, visitors: { ...today.visitors, [visitor]: mine + 1 }, recent: [...recent, now],
      }, etag);
      return true;
    } catch (error) {
      if (error?.code !== 'conflict') throw error;
    }
  }
  return false;
}

export async function startDemo({ body, headers = {}, ip = '', env = process.env, store, now = Date.now(), createCall }) {
  if (!sameSite(headers, env)) return { status: 403, body: { error: 'Not allowed' } };
  if (!DEMO_AGENTS.includes(body?.agent_id) || Object.keys(body).length !== 1) {
    return { status: 403, body: { error: 'Agent not allowed' } };
  }
  const daily = limit(env.DEMO_DAILY_LIMIT);
  const personal = limit(env.DEMO_VISITOR_LIMIT ?? PER_VISITOR);
  const secret = env.PORTAL_SECRET?.trim() || env.DEMO_RETELL_API_KEY?.trim() || env.SECRET_API_KEY_RETELL?.trim();
  if (!daily || !personal || !secret) return paused();
  try {
    if (isProductionAgent(body.agent_id, env)) return paused();
    const day = pacific.format(now);
    const visitor = createHmac('sha256', secret).update('demo/' + day + '/' + network(ip)).digest('hex').slice(0, 16);
    const allowed = await count(store ?? createStore(env), visitor, day, now, daily, personal);
    if (!allowed) return { status: 429, body: { error: 'Demo limit reached' } };
  } catch {
    // Never switch to a fresh, per-instance allowance on a storage outage.
    return paused();
  }
  try {
    const call = await createCall({
      agent_id: body.agent_id, agent_version: 'latest_published',
      agent_override: { agent: { max_call_duration_ms: MAX_CALL_MS, end_call_after_silence_ms: 20000 } },
    });
    if (typeof call?.access_token !== 'string' || !call.access_token.trim()) throw Error('Missing token');
    return { status: 200, body: { access_token: call.access_token } };
  } catch {
    return { status: 502, body: { error: 'Failed to create web call' } };
  }
}
