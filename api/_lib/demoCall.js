// The public "talk to it now" demo. Every call is paid from the same Retell balance
// that answers clients' phones, so it is capped per visitor, per day and per call.
import { createHmac } from 'node:crypto';
import { createStore } from './portalStore.js';

// Demo-only agents. Never put a client's phone agent here: it could text or alert real people.
export const DEMO_AGENTS = [
  'agent_b102f121a6b37b2e6a4b4a1f79',
  'agent_05f11e21300b9eed83d7b4a89e',
];
export const MAX_CALL_MS = 3 * 60 * 1000;
const PER_VISITOR = 4;
const PER_DAY = 25;
const AT_ONCE = 3; // starts within one call length, so demos can't use up the phone lines

const memory = new Map();
const inMemory = {
  async read(key) { return memory.get(key) ?? { data: null, etag: null }; },
  async write(key, data) { memory.set(key, { data, etag: 'memory' }); },
};

const limit = (value, fallback) => (/^\d{1,4}$/.test(value ?? '') ? Number(value) : fallback);

function sameSite(headers) {
  if (headers['sec-fetch-site'] === 'cross-site') return false;
  try { return new URL(headers.origin).host === headers.host; } catch { return false; }
}

// step 1 takes a place, step -1 gives one back after a call that never started.
async function count(store, visitor, env, now, step = 1) {
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Los_Angeles' }).format(now);
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data, etag } = await store.read('demo-quota');
    const today = data?.day === day ? data : { day, total: 0, visitors: {} };
    const mine = today.visitors[visitor] ?? 0;
    const recent = (data?.recent ?? []).filter((t) => t > now - MAX_CALL_MS);
    if (step > 0 && (recent.length >= AT_ONCE || today.total >= limit(env.DEMO_DAILY_LIMIT, PER_DAY)
      || mine >= limit(env.DEMO_VISITOR_LIMIT, PER_VISITOR))) return false;
    try {
      await store.write('demo-quota', { day, total: Math.max(0, today.total + step),
        visitors: { ...today.visitors, [visitor]: Math.max(0, mine + step) }, recent: step > 0 ? [...recent, now] : recent }, etag);
      return true;
    } catch (error) {
      if (error?.code !== 'conflict') throw error; // another visitor started at the same moment
    }
  }
  return false;
}

/** Counts the attempt before the call exists, so parallel requests can't slip past. */
export async function startDemo({ body, headers = {}, ip = '', env = process.env, store, now = Date.now(), createCall }) {
  if (!sameSite(headers)) return { status: 403, body: { error: 'Not allowed' } };
  if (!DEMO_AGENTS.includes(body?.agent_id)) return { status: 403, body: { error: 'Agent not allowed' } };
  // The address is only ever kept as a keyed hash that changes daily with the record.
  const visitor = createHmac('sha256', env.PORTAL_SECRET || env.SECRET_API_KEY_RETELL || 'demo').update('demo/' + (ip.includes(':') && !ip.includes('.') ? ip.split(':').slice(0, 4).join(':') : ip)).digest('hex').slice(0, 16);
  let allowed;
  let used;
  try {
    used = store ?? (env.PORTAL_DATA_KEY && env.BLOB_READ_WRITE_TOKEN ? createStore(env) : inMemory);
    allowed = await count(used, visitor, env, now);
  } catch {
    // Storage trouble must not remove the cap: fall back to this server's own count.
    console.error('Demo counter storage is unavailable');
    used = inMemory;
    allowed = await count(used, visitor, env, now);
  }
  if (!allowed) return { status: 429, body: { error: 'Demo limit reached' } };
  try {
    const call = await createCall({ agent_id: body.agent_id, agent_override: { agent: { max_call_duration_ms: MAX_CALL_MS } } });
    return { status: 200, body: { access_token: call.access_token } };
  } catch {
    console.error('Demo call could not be created');
    await count(used, visitor, env, now, -1).catch(() => {});
    return { status: 500, body: { error: 'Failed to create web call' } };
  }
}

export const _resetDemoMemory = () => memory.clear();
