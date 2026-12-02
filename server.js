import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import Retell from 'retell-sdk';
import { guardWebCall, isAllowedOrigin } from './lib/webCallGuard.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
app.set('trust proxy', true);
app.use(cors({ origin: (origin, cb) => cb(null, !origin || isAllowedOrigin(origin)) }));
app.use(express.json());

if (!process.env.SECRET_API_KEY_RETELL) {
  console.error('ERROR: SECRET_API_KEY_RETELL environment variable is not set.');
  console.error('Add it to your Cursor Dashboard > Cloud Agents > Secrets, or set it locally in a .env file.');
  process.exit(1);
}

const retellClient = new Retell({ apiKey: process.env.SECRET_API_KEY_RETELL });

app.post('/api/create-web-call', async (req, res) => {
  const { agent_id, turnstile_token } = req.body || {};
  const verdict = await guardWebCall({ agentId: agent_id, origin: req.get('origin'), ip: req.ip, turnstileToken: turnstile_token });
  if (!verdict.ok) {
    return res.status(verdict.status).json({ error: verdict.error });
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
