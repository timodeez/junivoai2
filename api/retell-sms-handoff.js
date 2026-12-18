import { handleSmsHandoff } from './_lib/smsHandoff.js';

export const config = { api: { bodyParser: false } };

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of (req.rawBody == null ? req : [req.rawBody])) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > 1024 * 1024) throw new Error();
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const rejected = { accepted: false };
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json(rejected);
  }
  let rawBody;
  try {
    rawBody = await readBody(req);
  } catch {
    return res.status(400).json(rejected);
  }
  try {
    const { status, body } = await handleSmsHandoff({
      rawBody, signature: req.headers['x-retell-signature'],
    });
    return res.status(status).json(body);
  } catch {
    return res.status(503).json(rejected);
  }
}
