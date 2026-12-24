// node templates/check-all.mjs [industry-id ...]
// Checks every industry pack, builds its agent and prints size and cost per minute.
import fs from 'node:fs';
import { buildAgent } from './core/engine.mjs';
import { costPerMinute, PRICES } from './core/cost.mjs';
import { checkFlow } from '../scripts/retell-graph-check.mjs';

const dir = new URL('./industries/', import.meta.url);
const only = process.argv.slice(2);
const ids = fs.readdirSync(dir).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4)).filter((id) => !only.length || only.includes(id));
const names = new Map();
let bad = 0;

function packErrors(id, p) {
  const e = [];
  const need = (ok, msg) => { if (!ok) e.push(msg); };
  const between = (v, lo, hi, what) => need(Array.isArray(v) && v.length >= lo && v.length <= hi, `${what}: need ${lo} to ${hi}, found ${v?.length ?? 'none'}`);
  const b = p.demoBusiness ?? {};
  need(p.id === id, `id "${p.id}" does not match the file name`);
  between(p.callerWords, 10, 25, 'callerWords');
  between(p.intents, 5, 8, 'intents');
  between(p.examples, 6, 8, 'examples');
  between(p.tests, 6, 6, 'tests');
  between(p.businessQuestions, 10, 16, 'businessQuestions');
  between(p.analysis, 0, 5, 'analysis');
  need(p.rules?.length <= 2000, `rules: ${p.rules?.length} characters, max 2000`);
  need(JSON.stringify(p.examples).length <= 1500, 'examples are too long');
  for (const i of p.intents ?? []) {
    need(i.ask?.length <= 4, `intent ${i.id}: more than 4 questions`);
    need(['callback', 'answer', 'urgent', 'emergency'].includes(i.outcome), `intent ${i.id}: unknown outcome ${i.outcome}`);
    need(['new_booking', 'reschedule', 'cancel', 'question', 'complaint', 'other'].includes(i.standard), `intent ${i.id}: standard "${i.standard}" is not one the dashboard knows`);
  }
  for (const x of p.examples ?? []) {
    need(x.agent.split(/\s+/).length <= 30, `example reply over 30 words: "${x.agent.slice(0, 50)}"`);
    need(!/!|great question|certainly|absolutely/i.test(x.agent), `example uses a banned phrase: "${x.agent.slice(0, 50)}"`);
  }
  for (const a of p.analysis ?? []) need(/^[a-z][a-z0-9_]*$/.test(a.name) && (a.type !== 'enum' || a.choices?.length), `analysis field ${a.name}`);
  need(b.demo === true, 'demoBusiness.demo must be true');
  for (const n of JSON.stringify(b).match(/\d{3}-\d{3}-\d{4}/g) ?? []) need(/-555-01\d\d$/.test(n), `phone ${n} is not a fictional number`);
  need(/\.example$/.test(b.website ?? '') && /\.example$/.test(b.alertEmail ?? ''), 'demo website and email must end in .example');
  const links = [...(p.sources ?? []).map((s) => s.url), ...(p.compliance ?? []).map((c) => c.source)];
  need(links.every((u) => /^https:\/\//.test(u ?? '')), 'every source needs an https link');
  need(p.site?.headline?.length <= 70 && p.site?.body?.length <= 260, 'site headline or body too long');
  return e;
}

for (const id of ids) {
  const p = (await import(new URL(`${id}.mjs`, dir))).default;
  const errors = packErrors(id, p);
  if (names.has(p.agentName)) errors.push(`agent name ${p.agentName} is also used by ${names.get(p.agentName)}`);
  names.set(p.agentName, id);
  const agent = buildAgent(p, p.demoBusiness);
  const fields = agent.post_call_analysis_data.map((f) => f.name);
  for (const name of new Set(fields.filter((n, i) => fields.indexOf(n) !== i))) errors.push(`analysis: "${name}" is already reported by every agent, remove it`);
  const graph = checkFlow(id, agent.conversationFlow, { agent });
  errors.push(...graph.errors);
  const c = costPerMinute(agent);
  if (c.tokens > PRICES.tokensIncluded) errors.push(`prompt is about ${c.tokens} tokens, over ${PRICES.tokensIncluded}`);
  bad += errors.length;
  console.log(`${errors.length ? 'FIX ' : 'ok  '} ${id.padEnd(20)} ${p.agentName.padEnd(8)} ~${c.tokens} tokens  USD ${c.web}/min web, ${c.total}/min US phone`);
  for (const m of [...errors, ...graph.warnings.map((w) => `(warning) ${w}`)]) console.log(`       - ${m.slice(0, 220)}`);
}
process.exitCode = bad ? 1 : 0;
