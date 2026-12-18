import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import Retell from 'retell-sdk';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import retellWebhook from './api/retell-webhook.js';
import smsHandoff from './api/retell-sms-handoff.js';
import portal from './api/portal.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
app.all('/api/portal', express.json({limit:'48kb'}), portal);
app.use(cors());

// Retell's webhook signature is computed over the raw body, so this route must
// be registered before express.json() and must receive the body unparsed.
app.post('/api/retell-webhook', express.raw({ type: '*/*', limit: '5mb' }), (req, res) => {
  req.rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  return retellWebhook(req, res);
});

app.all('/api/retell-sms-handoff', express.raw({ type: '*/*', limit: '1mb' }), (req, res) => {
  req.rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  return smsHandoff(req, res);
});

app.use(express.json());

if (!process.env.SECRET_API_KEY_RETELL) {
  console.error('ERROR: SECRET_API_KEY_RETELL environment variable is not set.');
  console.error('Add it to your Cursor Dashboard > Cloud Agents > Secrets, or set it locally in a .env file.');
  process.exit(1);
}

const retellClient = new Retell({ apiKey: process.env.SECRET_API_KEY_RETELL });

const ALLOWED_AGENTS = [
  'agent_b102f121a6b37b2e6a4b4a1f79',
  'agent_05f11e21300b9eed83d7b4a89e',
];

app.post('/api/create-web-call', async (req, res) => {
  const { agent_id } = req.body;

  if (!agent_id) {
    return res.status(400).json({ error: 'agent_id is required' });
  }

  if (ALLOWED_AGENTS.length > 0 && !ALLOWED_AGENTS.includes(agent_id)) {
    return res.status(403).json({ error: 'Agent not allowed' });
  }

  try {
    const webCallResponse = await retellClient.call.createWebCall({ agent_id });
    res.json({ access_token: webCallResponse.access_token });
  } catch (err) {
    console.error('Retell API error:', err.message);
    res.status(500).json({ error: 'Failed to create web call' });
  }
});

app.use(express.static(join(__dirname, 'dist')));
app.get('/{*splat}', (_req, res) => {
  res.sendFile(join(__dirname, 'dist', 'index.html'));
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
