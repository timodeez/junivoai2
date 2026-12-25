import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { portalConnections } from '../api/_lib/portalConnections.js';
import { loadClients, publicConfig } from '../api/_lib/clients.js';

const env = {
  PORTAL_VOICE_IDS: 'agent_en,agent_ko', PORTAL_SMS_ID: 'agent_sms',
  PORTAL_MANYCHAT_ID: 'assigned',
  SECRET_API_KEY_RETELL: 'read-key', RETELL_WEBHOOK_API_KEY: 'webhook-key',
  RESEND_API_KEY: 'resend-key', ALERT_EMAIL_FROM: 'desk@example.test',
  ALERT_ROUTES: JSON.stringify({ default: { email_to: 'staff@example.test' } }),
};
const client = loadClients(env)[0];
const sources = { Call: { ok: true, partial: false }, SMS: { ok: false } };
const check = override => portalConnections(client, sources, { ...env, ...override });
const route = data => ({ ALERT_ROUTES: JSON.stringify({ default: data, agent_en: data }) });

test('history availability, notification readiness and booking are independent checks', () => {
  assert.deepEqual(check({}), {
    calls: 'connected', texts: 'unavailable', callAlerts: 'configured', textAlerts: 'missing', booking: 'configured',
  });
  assert.equal(portalConnections(client, { Call: { ok: true, partial: true } }, env).calls, 'partial');
  assert.equal(portalConnections(client, {}, env).calls, 'unverified');
  assert.equal(check({ SECRET_API_KEY_RETELL: '' }).calls, 'missing');
  assert.equal(check({ RETELL_WEBHOOK_API_KEY: ' ' }).callAlerts, 'missing');
  assert.equal(check({ ALERT_ROUTES: '' }).callAlerts, 'missing');
});

test('staff routing rejects unusable recipients and reports partially working routes', () => {
  const email = route({ email_to: 'review@example.test' });
  assert.equal(check(email).textAlerts, 'configured');
  assert.equal(check({ ...email, RESEND_API_KEY: '' }).textAlerts, 'missing');
  assert.equal(check({ ...email, ALERT_EMAIL_FROM: '' }).callAlerts, 'missing');
  assert.equal(check({ ...email, ALERT_EMAIL_FROM: 'bad' }).callAlerts, 'missing');
  assert.equal(check({ ...email, ALERT_EMAIL_FROM: 'JuniVo <desk@example.test>' }).callAlerts, 'configured');
  assert.equal(check(route({ email_to: 'broken..email@example.test' })).callAlerts, 'missing');
  assert.equal(check(route({ email_to: 'valid@-example.test' })).callAlerts, 'missing');
  const invalid = check(route({ email_to: ['broken', 'wrong@example.test,other@example.test'] }));
  assert.equal(invalid.callAlerts, 'missing');
  assert.equal(invalid.textAlerts, 'missing');
  const partial = check(route({ email_to: ['broken', 'review@example.test'] }));
  assert.equal(partial.callAlerts, 'partial');
  assert.equal(partial.textAlerts, 'partial');
  const missingVoice = check({ ALERT_ROUTES: JSON.stringify({ agent_en: { email_to: 'review@example.test' } }) });
  assert.equal(missingVoice.callAlerts, 'partial');
  assert.equal(missingVoice.textAlerts, 'configured');
});

test('only voice notices accept Slack and Twilio as destinations', () => {
  const slack = check(route({ slack_webhook_url: 'https://hooks.slack.com/services/a/b/c' }));
  assert.equal(slack.callAlerts, 'configured');
  assert.equal(slack.textAlerts, 'missing');
  assert.equal(check(route({ slack_webhook_url: 'bad' })).callAlerts, 'missing');
  const sms = route({ sms_to: '+15555550100' });
  assert.equal(check(sms).callAlerts, 'missing');
  const ready = check({ ...sms, TWILIO_FROM_NUMBER: '+15555550101', TWILIO_ACCOUNT_SID: 'sid', TWILIO_AUTH_TOKEN: 'token' });
  assert.equal(ready.callAlerts, 'configured');
  assert.equal(ready.textAlerts, 'missing');
});

test('Connections hides absent SMS and stale results and keeps assigned tools accessible', async () => {
  const server = await createServer({
    configFile: false, appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    const { default: Desk } = await server.ssrLoadModule('/src/pages/Desk.jsx');
    assert.equal(typeof Desk, 'function');
    const { default: Connections } = await server.ssrLoadModule('/src/pages/DeskConnections.jsx');
    const render = props => renderToStaticMarkup(createElement(Connections, {
      config: publicConfig(client, env), checks: check({}), checkedAt: '11 AM', ...props,
    }));
    const complete = render({});
    assert.match(complete, /SMS feed/);
    assert.match(complete, /Text follow-ups/);
    assert.match(complete, />Connected</);
    assert.match(complete, />Configured</);
    assert.match(complete, />Setup needed</);
    assert.match(complete, />Unavailable</);
    assert.match(complete, /Manychat/);
    assert.doesNotMatch(complete, /undefined|Meta Ads Manager|Open call history/);
    assert.match(complete, /Open booking page/);
    assert.match(complete, /Last checked 11 AM/);
    const stale = render({ stale: true });
    assert.doesNotMatch(stale, />(Connected|Configured|Setup needed|Unavailable)</);
    assert.match(stale, /Refresh failed/);
    assert.match(stale, />Unverified</);
    const minimal = render({ config: { channels: ['Call'] }, checks: { calls: 'partial', booking: 'manual' } });
    assert.match(minimal, />Partial</);
    assert.match(minimal, /No booking link/);
    assert.doesNotMatch(minimal, /SMS|Text follow-ups|Manychat|Open booking page|href=/);
  } finally {
    await server.close();
  }
});
