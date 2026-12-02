import Retell from 'retell-sdk';
import { guardWebCall, clientIp } from '../lib/webCallGuard.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.SECRET_API_KEY_RETELL;
  if (!apiKey) {
    console.error('SECRET_API_KEY_RETELL is not set');
    return res.status(500).json({ error: 'Server configuration error' });
  }

  const { agent_id, turnstile_token } = req.body || {};
  const ip = clientIp(req.headers);
  const verdict = await guardWebCall({ agentId: agent_id, origin: req.headers.origin, ip, turnstileToken: turnstile_token });
  if (!verdict.ok) {
    return res.status(verdict.status).json({ error: verdict.error });
  }

  try {
    const retellClient = new Retell({ apiKey });
    const webCallResponse = await retellClient.call.createWebCall({ agent_id });
    res.status(200).json({ access_token: webCallResponse.access_token });
  } catch (err) {
    console.error('Retell API error:', err.message);
    res.status(500).json({ error: 'Failed to create web call' });
  }
}
