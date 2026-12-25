import { parseRoutes, routeFor } from './retellAlert.js';

const present = value => typeof value === 'string' && Boolean(value.trim());
const list = value => Array.isArray(value) ? value : value ? [value] : [];
const validAgent = id => present(id) && /^[A-Za-z0-9_-]{1,160}$/.test(id);
const number = value => present(value) && /^\+[1-9]\d{6,14}$/.test(value);

function email(value) {
  if (!present(value)) return false;
  const address = value.trim();
  return address.length <= 254 && !/\.\.|\.@/.test(address) &&
    /^[a-z0-9][a-z0-9._%+-]{0,63}@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(address);
}

function sender(value) {
  if (!present(value) || /[\r\n]/.test(value)) return false;
  return email(value.match(/^[^<>]*<([^<>]+)>\s*$/)?.[1] ?? value);
}

function feedStatus(source, ids, env) {
  if (!ids.length || !ids.every(validAgent) || new Set(ids).size !== ids.length ||
      !present(env.SECRET_API_KEY_RETELL) || /\s/.test(env.SECRET_API_KEY_RETELL.trim())) return 'missing';
  if (!source) return 'unverified';
  if (!source.ok) return 'unavailable';
  return source.partial ? 'partial' : 'connected';
}

// Check every intended destination. A single usable address must not conceal a broken one.
function destinations(route, env, emailOnly = false) {
  if (!route) return [false];
  const checks = list(route.email_to).map(to =>
    email(to) && present(env.RESEND_API_KEY) && sender(env.ALERT_EMAIL_FROM));
  if (!emailOnly) {
    if (route.slack_webhook_url) checks.push(present(route.slack_webhook_url) &&
      /^https:\/\/hooks\.slack(?:-gov)?\.com\/services\/[^\s]+$/i.test(route.slack_webhook_url));
    for (const to of list(route.sms_to)) {
      checks.push(number(to) && number(env.TWILIO_FROM_NUMBER) &&
        present(env.TWILIO_ACCOUNT_SID) && present(env.TWILIO_AUTH_TOKEN));
    }
  }
  return checks.length ? checks : [false];
}

function noticeStatus(checks, env) {
  if (!present(env.RETELL_WEBHOOK_API_KEY) || !checks.some(Boolean)) return 'missing';
  return checks.every(Boolean) ? 'configured' : 'partial';
}

// Use only the login's registered client and its existing feed read. Return fixed
// labels, never route contents, agent IDs, credentials or provider responses.
export function portalConnections(client, sources, env) {
  const routes = parseRoutes(env.ALERT_ROUTES);
  const ids = client.voice.map(v => v.id);
  const checks = ids.flatMap(id => validAgent(id) ? destinations(routeFor(routes, id, env), env) : [false]);
  if (client.voiceCount && ids.length !== client.voiceCount) checks.push(false);
  const result = {
    calls: feedStatus(sources?.Call, ids, env),
    callAlerts: noticeStatus(checks, env),
    booking: client.links.book ? 'configured' : 'manual',
  };
  if (client.sms != null) {
    result.texts = feedStatus(sources?.SMS, [client.sms], env);
    // Match smsHandoff. Text callbacks require an explicit email on the first
    // voice agent. The default voice route cannot receive these requests.
    const route = validAgent(client.sms) && validAgent(ids[0]) && Object.hasOwn(routes, ids[0]) && routes[ids[0]];
    result.textAlerts = noticeStatus(destinations(route, env, true), env);
  }
  return result;
}
