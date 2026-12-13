// POST /api/retell-webhook — Retell post-call webhook → front-desk alert.
//
// Point a Retell Workflow post-call custom function (or the agent's webhook) at
// this URL. The signature is checked against the raw body, so body parsing is
// off for this route.
// Env: RETELL_WEBHOOK_API_KEY (the Retell API key with the webhook badge),
// ALERT_ROUTES, RESEND_API_KEY + ALERT_EMAIL_FROM for email, and TWILIO_* for
// SMS. See docs/retell-config-checklist.md.

import { handleRetellWebhook } from './_lib/retellAlert.js';

export const config = { api: { bodyParser: false } };

async function readRawBody(req) {
  // server.js (local Express) hands the raw buffer over as req.rawBody.
  if (typeof req.rawBody === 'string') return req.rawBody;
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody.toString('utf8');
  const chunks = [];
  for await (const chunk of req) chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  return Buffer.concat(chunks).toString('utf8');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  let rawBody;
  try {
    rawBody = await readRawBody(req);
  } catch {
    return res.status(400).json({ error: 'Could not read body' });
  }

  const { status, body } = await handleRetellWebhook({
    rawBody,
    signature: req.headers['x-retell-signature'],
  });
  if (body === null) return res.status(status).end();
  return res.status(status).json(body);
}
