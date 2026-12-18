// SkinPress Manychat milestones. Never send conversation content to this route.
// See docs/skinpress-events.md for the exact automation and environment contract.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const config = { api: { bodyParser: false } };

const CHANNELS = ['instagram', 'messenger'];
const CAMPAIGNS = ['direct', 'sp01', 'sp02', 'sp03'];
const KINDS = ['inquiry', 'link', 'handoff'];
const LANGUAGES = ['en', 'ko', 'unknown'];
const MAX_BYTES = 1024;
const PAGE_SIZE = 200;
const RETENTION_SEC = 30 * 86400;
const PREFIX = '{skinpress:mc:v1}';

// Use one Redis operation per authenticated request so parallel invocations and
// cold starts share limits, event ordering and replay protection. All keys use
// one Redis hash tag. No Manychat contact ID reaches the storage provider.
const LIMIT_AND_PRUNE = `
  local count = redis.call('INCR', KEYS[1])
  if count == 1 then redis.call('EXPIRE', KEYS[1], 120) end
  if count > tonumber(ARGV[1]) then return 'limited' end
  redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', ARGV[2])
`;
const WRITE = LIMIT_AND_PRUNE + `
  if redis.call('EXISTS', KEYS[3]) == 1 then return 'duplicate' end
  local previous = redis.call('ZREVRANGE', KEYS[2], 0, 0, 'WITHSCORES')
  local score = math.max(tonumber(ARGV[3]), (tonumber(previous[2]) or 0) + 1)
  redis.call('ZADD', KEYS[2], score, ARGV[4])
  redis.call('EXPIRE', KEYS[2], ARGV[5])
  redis.call('SET', KEYS[3], '1', 'EX', ARGV[5])
  return 'created'
`;
const READ = LIMIT_AND_PRUNE + `
  return redis.call('ZRANGEBYSCORE', KEYS[2], '(' .. ARGV[3], '+inf',
                    'WITHSCORES', 'LIMIT', 0, ARGV[4])
`;

function settings(env) {
  const read = env.SKINPRESS_EVENTS_READ_TOKEN;
  const ingest = env.SKINPRESS_EVENTS_INGEST_TOKEN;
  const hash = env.SKINPRESS_EVENTS_HASH_KEY;
  const url = env.UPSTASH_REDIS_REST_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN;
  if (![read, ingest, hash].every(v => typeof v === 'string' && /^[A-Za-z0-9_-]{32,128}$/.test(v))
      || !token || new Set([read, ingest, hash, token]).size !== 4
      || !/^https:\/\/[a-z0-9-]+\.upstash\.io\/?$/i.test(url || '')) return null;
  return { read, ingest, hash, url, token };
}

function authorized(header, token) {
  if (typeof header !== 'string' || !/^Bearer [A-Za-z0-9_-]{32,128}$/.test(header)) return false;
  const supplied = Buffer.from(header.slice(7));
  return supplied.length === token.length && timingSafeEqual(supplied, Buffer.from(token));
}

async function parseBody(req) {
  if (Number(req.headers['content-length']) > MAX_BYTES) return { status: 413 };
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return { status: 415 };
  }
  try {
    // Node/Vercel, Express raw-body and already parsed JSON adapters.
    let raw = req.rawBody ?? req.body;
    if (raw == null) {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += Buffer.byteLength(chunk);
        if (size > MAX_BYTES) return { status: 413 };
        chunks.push(Buffer.from(chunk));
      }
      raw = Buffer.concat(chunks);
    }
    if (typeof raw !== 'string' && !Buffer.isBuffer(raw)) raw = JSON.stringify(raw);
    if (Buffer.byteLength(raw) > MAX_BYTES) return { status: 413 };
    return { data: JSON.parse(raw.toString('utf8')) };
  } catch {
    return { status: 400 };
  }
}

function fieldsOk(obj, n) {
  return obj != null && Object.getPrototypeOf(obj) === Object.prototype
    && Object.keys(obj).length === n
    && CHANNELS.includes(obj.channel) && CAMPAIGNS.includes(obj.campaign)
    && KINDS.includes(obj.kind) && LANGUAGES.includes(obj.language);
}

function toEvent(data, key, now) {
  if (!fieldsOk(data, 5) || !Object.hasOwn(data, 'contact_id')) return null;
  const { channel, campaign, kind, language, contact_id: contact } = data;
  if (typeof contact !== 'string' || !/^[1-9][0-9]{0,23}$/.test(contact)) return null;
  // Stable across follow-up milestones and language switches for this campaign.
  const digest = createHmac('sha256', key)
    .update(`skinpress-events:v1/${channel}/${campaign}/${contact}`).digest('hex');
  return { id: 'mc_' + digest.slice(0, 24), channel, campaign, kind, language,
    timestamp: new Date(now).toISOString() };
}

function page(rows, after) {
  if (!Array.isArray(rows) || rows.length % 2 || rows.length > (PAGE_SIZE + 1) * 2) {
    throw new Error('invalid page');
  }
  const events = [];
  let score = after;
  let next = null;
  for (let i = 0; i < rows.length; i += 2) {
    if (events.length === PAGE_SIZE) {
      next = String(score);
      break;
    }
    const event = JSON.parse(rows[i]);
    const position = Number(rows[i + 1]);
    if (!fieldsOk(event, 6) || typeof event.id !== 'string' || !/^mc_[a-f0-9]{24}$/.test(event.id)
        || typeof event.timestamp !== 'string' || new Date(event.timestamp).toISOString() !== event.timestamp
        || !Number.isSafeInteger(position) || position <= score || position > 9999999999999) {
      throw new Error('invalid row');
    }
    events.push(event);
    score = position;
  }
  return { events, next };
}

async function redis(conf, fetchImpl, event, cursor, now) {
  const route = event ? 'write' : 'read';
  const keys = [`${PREFIX}:${route}:${Math.floor(now / 60000)}`, PREFIX + ':events'];
  const args = [event ? 120 : 60, now - RETENTION_SEC * 1000];
  if (event) {
    keys.push(`${PREFIX}:seen:${event.id}:${event.kind}`);
    args.push(now, JSON.stringify(event), RETENTION_SEC);
  } else {
    args.push(cursor, PAGE_SIZE + 1);
  }
  const response = await fetchImpl(conf.url, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(3500),
    headers: { Authorization: 'Bearer ' + conf.token, 'Content-Type': 'application/json' },
    body: JSON.stringify(['EVAL', event ? WRITE : READ, keys.length, ...keys, ...args.map(String)]),
  });
  if (!response.ok) throw new Error('store unavailable');
  const payload = await response.json();
  if (payload.error) throw new Error('store unavailable');
  return payload.result;
}

export function createHandler({ env = process.env, fetchImpl = globalThis.fetch, clock = Date.now } = {}) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const fail = status => res.status(status).json({ ok: false });
    if (!['GET', 'POST'].includes(req.method)) {
      res.setHeader('Allow', 'GET, POST');
      return fail(405);
    }
    const conf = settings(env);
    if (!conf) return fail(503);
    const write = req.method === 'POST';
    if (!authorized(req.headers.authorization, write ? conf.ingest : conf.read)) return fail(401);
    try {
      const now = clock();
      const params = new URL(req.url, 'https://localhost').searchParams;
      const cursor = params.get('cursor') ?? '0';
      if ([...params.keys()].some(k => write || k !== 'cursor')
          || params.getAll('cursor').length > 1 || !/^\d{1,13}$/.test(cursor)) return fail(400);
      let event = null;
      if (write) {
        const { data, status } = await parseBody(req);
        if (status) return fail(status);
        event = toEvent(data, conf.hash, now);
        if (!event) return fail(400);
      }
      const result = await redis(conf, fetchImpl, event, cursor, now);
      if (result === 'limited') {
        res.setHeader('Retry-After', '60');
        return fail(429);
      }
      if (!write) return res.status(200).json(page(result, Number(cursor)));
      if (!['created', 'duplicate'].includes(result)) return fail(503);
      return res.status(200).json({ ok: true, duplicate: result === 'duplicate', id: event.id });
    } catch {
      // Keep provider messages, request bodies and identifiers out of logs and responses.
      return fail(503);
    }
  };
}

export default createHandler();
