import { startDemo } from './_lib/demoCall.js';

export function demoKey(env) {
  const dedicated = env.DEMO_RETELL_API_KEY?.trim();
  const shared = env.SECRET_API_KEY_RETELL?.trim();
  const optIn = env.DEMO_USE_SHARED_KEY === '1';
  if (Object.hasOwn(env, 'DEMO_RETELL_API_KEY')) {
    if (!optIn && (dedicated === shared || dedicated === env.RETELL_WEBHOOK_API_KEY?.trim())) return null;
    return dedicated;
  }
  return optIn ? shared : null;
}

// The installed Node SDK still targets the retired /v2/create-web-call.
// Make one bounded v3 request. A retry could create a second paid call.
async function createWebCall(fetchImpl, apiKey, options) {
  const response = await fetchImpl('https://api.retellai.com/v3/create-web-call', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(options),
  });
  if (!response.ok) throw Error('Web call failed');
  return response.json();
}

export function webCallHandler({ env = process.env, store, fetchImpl = fetch } = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Method not allowed' });
    }
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
      return res.status(415).json({ error: 'JSON required' });
    }
    const apiKey = demoKey(env);
    if (!apiKey || /\s/.test(apiKey)) return res.status(503).json({ error: 'Demo paused' });

    // Express never trusts incoming proxy headers. On Vercel use only the
    // platform-defined address, never a caller-supplied forwarded chain.
    const ip = env.VERCEL ? req.headers['x-vercel-forwarded-for'] : req.socket?.remoteAddress;
    const result = await startDemo({
      body: req.body, headers: req.headers, ip, env, store,
      createCall: options => createWebCall(fetchImpl, apiKey, options),
    });
    return res.status(result.status).json(result.body);
  };
}

export default webCallHandler();
