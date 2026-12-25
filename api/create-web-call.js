import Retell from 'retell-sdk';
import { startDemo } from './_lib/demoCall.js';

function demoKey(env) {
  const dedicated = env.DEMO_RETELL_API_KEY?.trim();
  const shared = env.SECRET_API_KEY_RETELL?.trim();
  const optIn = env.DEMO_USE_SHARED_KEY === '1';
  if (Object.hasOwn(env, 'DEMO_RETELL_API_KEY')) {
    if (!optIn && (dedicated === shared || dedicated === env.RETELL_WEBHOOK_API_KEY?.trim())) return null;
    return dedicated;
  }
  return optIn ? shared : null;
}

export function webCallHandler({ env = process.env, store, fetchImpl } = {}) {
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
      createCall: options => new Retell({
        apiKey, maxRetries: 0, timeout: 10000, fetch: fetchImpl, logLevel: 'off',
      }).call.createWebCall(options),
    });
    return res.status(result.status).json(result.body);
  };
}

export default webCallHandler();
