// Builds everything one client needs from an industry pack.
//
//   npm run client:new -- dental                      the industry's demo agent
//   npm run client:new -- --all                       every industry
//   npm run client:new -- businesses/bright-smile.json --agent agent_abc123
//                                                     a real client (see templates/README.md)
//   add --web for a website demo that can never dial or text anyone
//
// Writes templates/out/<id>/: agent.json (import in Retell), tests.json (import under
// Simulation), rulebook.md (to read), intake.md (questions for the client) and, for a
// real client, settings.md with the dashboard and alert entries. Nothing is sent anywhere.
import fs from 'node:fs';
import path from 'node:path';
import { buildAgent } from './core/engine.mjs';
import { buildTests } from './core/tests.mjs';
import { costPerMinute, PRICES } from './core/cost.mjs';
import { loadClients } from '../api/_lib/clients.js';
import { checkFlow } from '../scripts/retell-graph-check.mjs';

const root = new URL('./', import.meta.url);
const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args.splice(i, 2)[1]; };
const flag = (name) => { const i = args.indexOf(name); return i >= 0 && Boolean(args.splice(i, 1)); };
const agentId = option('--agent');
const web = flag('--web');
const industries = fs.readdirSync(new URL('industries/', root)).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4));
const targets = flag('--all') ? industries : args;
if (!targets.length) {
  console.log(`Industries: ${industries.join(', ')}\nUsage: npm run client:new -- <industry | businesses/name.json | --all> [--agent agent_id] [--web]`);
  process.exitCode = 2;
}

const COMMON = [
  ['name', 'Business name, exactly as callers should hear it'], ['address', 'Full address, and how you say the street number'],
  ['hours', 'Opening hours for every day, plus holidays'], ['timezone', 'Time zone'], ['phone', 'Main phone number and website'],
  ['services', 'Services with a one-line description, and any price the agent may say'], ['policies', 'Cancellation, deposit and payment rules'],
  ['alertEmail', 'Who gets the email when a caller wants a callback'], ['logins', 'Email address of each person who needs the dashboard'],
  ['transfer', 'On-call number for urgent calls, and when someone answers it (must not be a number that forwards back to the AI)'],
  ['approval', 'Name of the person who approved the emergency wording'],
];

function realClientProblems(b, pack) {
  const p = [];
  for (const k of ['id', 'name', 'city', 'timezone', 'hours', 'phone', 'website', 'websiteSpoken', 'services', 'policies', 'faqs', 'alertEmail', 'logins']) if (!b[k]?.length && typeof b[k] !== 'object') p.push(`missing ${k}`);
  if (/-555-01\d\d|\.example\b/.test(JSON.stringify(b))) p.push('still contains made-up demo details (555-01xx numbers or .example addresses)');
  if (!b.emergencyWordingApprovedBy) p.push('nobody has approved the emergency wording (emergencyWordingApprovedBy)');
  for (const q of pack.businessQuestions) if (q.required && !b.answers?.[q.key]) p.push(`unanswered: ${q.question}`);
  if (b.booking?.mode === 'link') for (const k of ['url', 'textingNumber']) if (!b.booking[k]) p.push(`booking texts need booking.${k}`);
  if (b.transfer) for (const k of ['number', 'label', 'hours']) if (!b.transfer[k]) p.push(`transfers need transfer.${k}`);
  return p;
}

for (const target of targets) {
  const real = target.endsWith('.json');
  const b0 = real ? JSON.parse(fs.readFileSync(path.resolve(new URL('.', root).pathname.replace(/^\/([A-Za-z]:)/, '$1'), target), 'utf8')) : null;
  const id = real ? b0.industry : target;
  if (!industries.includes(id)) { console.error(`Unknown industry "${id}"`); process.exitCode = 1; continue; }
  const pack = (await import(new URL(`industries/${id}.mjs`, root))).default;
  const b = real ? { booking: { mode: 'callback' }, transfer: null, ...b0, demo: false } : pack.demoBusiness;
  const agent = buildAgent(pack, b, { web });
  const errors = checkFlow(id, agent.conversationFlow, { agent }).errors;
  if (/undefined|\[object Object\]/.test(JSON.stringify(agent))) errors.push('a detail is missing, so the receptionist would say "undefined"');
  if (errors.length && !real) { console.error(`${target}: ${errors.join('; ')}`); process.exitCode = 1; continue; }

  const out = new URL(`out/${b.demo ? pack.id : b.id}${web ? '-web' : ''}/`, root);
  fs.mkdirSync(out, { recursive: true });
  const save = (name, text) => fs.writeFileSync(new URL(name, out), text);
  const cost = costPerMinute(agent);
  save('agent.json', JSON.stringify(agent, null, 2));
  save('tests.json', JSON.stringify(buildTests(pack, b), null, 2));
  save('rulebook.md', agent.conversationFlow.global_prompt);
  save('intake.md', [`# ${pack.name}: questions for a new client`, '', '## Every business', ...COMMON.map(([, q]) => `- [ ] ${q}`), '',
    `## ${pack.name}`, ...pack.businessQuestions.map((q) => `- [ ] ${q.question}${q.required ? ' **(required)**' : ''}  \n      Example: ${q.example}`), '',
    '## Emergency wording to approve', ...pack.emergencies.map((e) => `- When ${e.when}: "${e.say}"`), '',
    '## Rules this template follows', ...pack.compliance.map((c) => `- ${c.rule} ([source](${c.source}))`)].join('\n'));
  let note = '';
  if (real) {
    const aid = agentId ?? 'PASTE_AGENT_ID';
    const dashboard = { id: b.id, name: b.name, phone: b.phone, kind: pack.name.toLowerCase(), timezone: b.timezone, emails: b.logins, voice: [{ id: aid }], ...(b.booking.url ? { links: { book: b.booking.url } } : {}) };
    const accepted = loadClients({ PORTAL_CLIENTS: JSON.stringify([{ ...dashboard, voice: [{ id: agentId ?? 'agent_not_imported_yet' }] }]) }).length === 2;
    const problems = [...realClientProblems(b, pack), ...errors, ...(agentId ? [] : ['no Retell agent id yet; import agent.json, then run again with --agent']), ...(accepted ? [] : ['the dashboard would reject this entry'])];
    save('settings.md', [`# ${b.name}: settings`, '', problems.length ? '## Not ready to go live' : '## Ready', ...problems.map((p) => `- ${p}`), '',
      '## 1. Dashboard: add to the PORTAL_CLIENTS list in Vercel', '```json', JSON.stringify(dashboard, null, 2), '```', '',
      '## 2. Staff alerts: add to ALERT_ROUTES in Vercel', '```json', JSON.stringify({ [aid]: { business: b.name, email_to: [b.alertEmail] } }, null, 2), '```', '',
      'Redeploy after changing either one. Do both before the phone number is pointed at the agent.'].join('\n'));
    note = problems.length ? `  NOT READY: ${problems.length} open items in settings.md` : '  ready';
  }
  console.log(`${target.padEnd(24)} -> ${path.basename(out.pathname)}  $${cost.total}/min (prices checked ${PRICES.checked})${note}`);
}
