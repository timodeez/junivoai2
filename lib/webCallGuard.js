// Shared protection for the public "start a demo call" endpoint.
// Every web call is billed to the Retell account, so each request must pass:
//   1. agent allow-list (always enforced)
//   2. origin check (stops other websites from embedding the demo)
//   3. per-IP rate limit + global daily cap
//   4. Cloudflare Turnstile check when TURNSTILE_SECRET_KEY is set
// The origin check alone is bypassable by scripts; 3 and 4 are the real guard.

export const ALLOWED_AGENTS = [
  'agent_b102f121a6b37b2e6a4b4a1f79', // EN
  'agent_05f11e21300b9eed83d7b4a89e', // KR
];

const DEFAULT_ORIGINS = [
  'https://www.junivoai.com',
  'https://junivoai.com',
  'https://junivoai2.vercel.app',
  'http://localhost:5173',
  'http://localhost:3001',
];

const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);

export function allowedOrigins(env = process.env) {
  return env.ALLOWED_ORIGINS ? env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean) : DEFAULT_ORIGINS;
}

// Vercel preview deployments of this project only (team-scoped hostnames).
const PREVIEW_ORIGIN = /^https:\/\/junivoai2-[a-z0-9-]+-daotimothychaegmailcoms-projects\.vercel\.app$/;

export function isAllowedOrigin(origin, env = process.env) {
  if (!origin) return false;
  if (allowedOrigins(env).includes(origin)) return true;
  return env.ALLOW_VERCEL_PREVIEWS !== 'false' && PREVIEW_ORIGIN.test(origin);
}

export function clientIp(headers = {}, fallback = 'unknown') {
  const fwd = headers['x-forwarded-for'];
  if (fwd) return String(fwd).split(',')[0].trim();
  return headers['x-real-ip'] || fallback;
}

// ---- rate limiting ----
const memory = new Map(); // best effort, per server instance

function memoryIncr(key, windowSec, now = Date.now()) {
  const e = memory.get(key);
  if (!e || e.reset <= now) {
    memory.set(key, { count: 1, reset: now + windowSec * 1000 });
    return 1;
  }
  e.count += 1;
  return e.count;
}

async function upstashIncr(key, windowSec, env) {
  const res = await fetch(`${env.UPSTASH_REDIS_REST_URL}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.UPSTASH_REDIS_REST_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify([['INCR', key], ['EXPIRE', key, String(windowSec), 'NX']]),
  });
  if (!res.ok) throw new Error(`upstash ${res.status}`);
  const [incr] = await res.json();
  return Number(incr.result);
}

async function incr(key, windowSec, env) {
  if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
    try { return await upstashIncr(key, windowSec, env); } catch (err) { console.error('rate limit store error, using memory:', err.message); }
  }
  return memoryIncr(key, windowSec);
}

export async function checkRateLimit(ip, env = process.env) {
  const perIp = num(env.WEB_CALL_LIMIT_PER_IP, 3);
  const windowSec = num(env.WEB_CALL_WINDOW_SECONDS, 600);
  const dailyCap = num(env.WEB_CALL_DAILY_CAP, 200);
  const day = new Date().toISOString().slice(0, 10);
  const ipCount = await incr(`webcall:ip:${ip}`, windowSec, env);
  if (ipCount > perIp) return { ok: false, reason: 'ip' };
  const dayCount = await incr(`webcall:day:${day}`, 86400, env);
  if (dayCount > dailyCap) return { ok: false, reason: 'daily_cap' };
  return { ok: true };
}

// ---- Turnstile ----
export async function verifyTurnstile(token, ip, env = process.env) {
  if (!env.TURNSTILE_SECRET_KEY) return { ok: true, skipped: true };
  if (!token) return { ok: false };
  const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token, remoteip: ip });
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    const data = await res.json();
    return { ok: data.success === true };
  } catch (err) {
    console.error('turnstile verify error:', err.message);
    return { ok: false };
  }
}

/** Returns { ok: true } or { ok: false, status, error }. */
export async function guardWebCall({ agentId, origin, ip, turnstileToken }, env = process.env) {
  if (!agentId) return { ok: false, status: 400, error: 'agent_id is required' };
  if (!ALLOWED_AGENTS.includes(agentId)) return { ok: false, status: 403, error: 'Agent not allowed' };
  if (!isAllowedOrigin(origin, env)) return { ok: false, status: 403, error: 'Origin not allowed' };
  const human = await verifyTurnstile(turnstileToken, ip, env);
  if (!human.ok) return { ok: false, status: 403, error: 'Verification failed' };
  const rl = await checkRateLimit(ip, env);
  if (!rl.ok) return { ok: false, status: 429, error: 'Too many demo calls. Please try again later.' };
  return { ok: true };
}
