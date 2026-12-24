import 'dotenv/config';
import express from 'express';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import retellWebhook from './api/retell-webhook.js';
import smsHandoff from './api/retell-sms-handoff.js';
import portal from './api/portal.js';
import createWebCall from './api/create-web-call.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
app.all('/api/portal', express.json({limit:'48kb'}), portal);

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

app.post('/api/create-web-call', createWebCall);

app.use(express.static(join(__dirname, 'dist')));
app.get('/{*splat}', (_req, res) => {
  res.sendFile(join(__dirname, 'dist', 'index.html'));
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
