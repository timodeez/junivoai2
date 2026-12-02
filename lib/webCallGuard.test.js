import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guardWebCall, clientIp, ALLOWED_AGENTS } from './webCallGuard.js';

const EN = ALLOWED_AGENTS[0];
const ORIGIN = 'https://www.junivoai.com';
const env = (extra = {}) => ({ WEB_CALL_LIMIT_PER_IP: '2', WEB_CALL_DAILY_CAP: '1000', ...extra });

test('rejects missing / unknown agents and foreign origins', async () => {
  assert.equal((await guardWebCall({ origin: ORIGIN, ip: 'a' }, env())).status, 400);
  assert.equal((await guardWebCall({ agentId: 'agent_x', origin: ORIGIN, ip: 'a' }, env())).status, 403);
  assert.equal((await guardWebCall({ agentId: EN, origin: 'https://evil.example', ip: 'a' }, env())).status, 403);
  assert.equal((await guardWebCall({ agentId: EN, origin: undefined, ip: 'a' }, env())).status, 403);
});

test('per-IP rate limit returns 429 after the limit', async () => {
  const e = env();
  assert.equal((await guardWebCall({ agentId: EN, origin: ORIGIN, ip: '10.0.0.1' }, e)).ok, true);
  assert.equal((await guardWebCall({ agentId: EN, origin: ORIGIN, ip: '10.0.0.1' }, e)).ok, true);
  assert.equal((await guardWebCall({ agentId: EN, origin: ORIGIN, ip: '10.0.0.1' }, e)).status, 429);
  assert.equal((await guardWebCall({ agentId: EN, origin: ORIGIN, ip: '10.0.0.2' }, e)).ok, true);
});

test('Turnstile required when a secret is configured', async () => {
  const r = await guardWebCall({ agentId: EN, origin: ORIGIN, ip: '10.0.0.9' }, env({ TURNSTILE_SECRET_KEY: 'x' }));
  assert.equal(r.status, 403);
});

test('client IP from forwarding headers', () => {
  assert.equal(clientIp({ 'x-forwarded-for': '1.2.3.4, 10.0.0.1' }), '1.2.3.4');
  assert.equal(clientIp({ 'x-real-ip': '5.6.7.8' }), '5.6.7.8');
});

test('this project\'s Vercel previews are allowed, other vercel.app sites are not', async () => {
  const { isAllowedOrigin } = await import('./webCallGuard.js');
  assert.equal(isAllowedOrigin('https://junivoai2-git-fix-x-daotimothychaegmailcoms-projects.vercel.app', {}), true);
  assert.equal(isAllowedOrigin('https://junivoai2-evil.vercel.app', {}), false);
  assert.equal(isAllowedOrigin('https://junivoai2-git-fix-x-daotimothychaegmailcoms-projects.vercel.app', { ALLOW_VERCEL_PREVIEWS: 'false' }), false);
});
