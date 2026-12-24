import Retell from 'retell-sdk';
import { startDemo } from './_lib/demoCall.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.SECRET_API_KEY_RETELL;
  if (!apiKey) {
    console.error('SECRET_API_KEY_RETELL is not set');
    return res.status(500).json({ error: 'Server configuration error' });
  }

  // Vercel sets x-real-ip itself; a visitor can't choose it.
  const ip = req.headers['x-real-ip'] || req.socket?.remoteAddress || '';
  const result = await startDemo({
    body: req.body, headers: req.headers, ip,
    createCall: (options) => new Retell({ apiKey }).call.createWebCall(options),
  });
  return res.status(result.status).json(result.body);
}
