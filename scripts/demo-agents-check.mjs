#!/usr/bin/env node
// Read-only operator check. Never creates a call or logs provider details.
import { pathToFileURL } from 'node:url';
import { demoKey } from '../api/create-web-call.js';
import { DEMO_AGENTS, isProductionAgent } from '../api/_lib/demoCall.js';
import { AGENTS } from '../src/config.js';

export async function checkPublishedDemos({ env = process.env, fetchImpl = fetch } = {}) {
  const key = demoKey(env);
  return Promise.all(AGENTS.map(async ({ id, name }) => {
    const language = name === 'KR' ? 'Korean' : 'English';
    try {
      if (!key || /\s/.test(key) || !DEMO_AGENTS.includes(id) || isProductionAgent(id, env)) {
        return { language, published: false };
      }
      const response = await fetchImpl('https://api.retellai.com/get-agent/' + encodeURIComponent(id) + '?version=latest_published', {
        method: 'GET', redirect: 'error', signal: AbortSignal.timeout(10000),
        headers: { Authorization: 'Bearer ' + key },
      });
      if (!response.ok) throw Error('Unavailable');
      const agent = await response.json();
      const published = agent?.agent_id === id && agent.is_published === true &&
        Number.isSafeInteger(agent.version) && agent.version >= 0;
      return { language, published };
    } catch {
      return { language, published: false };
    }
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Run the provider check only for enabled production builds or a manual
  // operator request. A provider outage must not block a website rollback.
  const deployment = process.argv.includes('--deployment');
  if (deployment && (process.env.VERCEL_ENV !== 'production' ||
      !demoKey(process.env) || !(Number(process.env.DEMO_DAILY_LIMIT) > 0))) process.exit(0);
  const checks = await checkPublishedDemos();
  for (const { language, published } of checks) {
    console.log('Retell demo ' + language + (published ? ' published' : ' unavailable'));
  }
  if (!deployment && (!checks.length || checks.some(check => !check.published))) process.exitCode = 1;
}
