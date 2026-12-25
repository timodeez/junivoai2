import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { siteData } from '../templates/site.mjs';
import { getPageFromPath } from '../src/routes.js';
import { translations } from '../src/i18n/index.js';
import { buildAgent } from '../templates/core/engine.mjs';
import { ANALYSIS_FIELDS } from '../api/_lib/retellAlert.js';

const published = JSON.parse(fs.readFileSync(new URL('../src/data/industries.json', import.meta.url), 'utf8'));
const packs = await Promise.all(published.map(async (i) => (await import(`../templates/industries/${i.id}.mjs`)).default));

test('the website matches the industry packs (run `node templates/site.mjs` after editing one)', async () => {
  assert.deepEqual(published, await siteData());
});

test('industry links open the right page and nothing else changes', () => {
  assert.equal(getPageFromPath('/industries'), 'industries');
  assert.equal(getPageFromPath('/industries/dental/'), 'industries/dental');
  assert.equal(getPageFromPath('/industries/../dashboard'), 'home');
  assert.equal(getPageFromPath('/pricing'), 'pricing');
  assert.equal(getPageFromPath('/unknown'), 'home');
});

test('both languages have the same industry page text', () => {
  const keys = (o) => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v).map((x) => k + '.' + x) : [k])).sort();
  assert.deepEqual(keys(translations.en.industries), keys(translations.ko.industries));
  for (const { group } of published) assert.ok(translations.en.industries.groups[group]);
});

test('a demo agent can never alert staff, and a website demo can never dial or text', () => {
  for (const pack of packs) {
    const risky = { ...pack.demoBusiness, booking: { mode: 'link', url: 'https://x.example', textingNumber: '6195550142' } };
    assert.equal(buildAgent(pack, risky).post_session_tools, undefined, pack.id);
    const types = buildAgent(pack, risky, { web: true }).conversationFlow.nodes.map((n) => n.type);
    assert.ok(!types.includes('transfer_call') && !types.includes('sms'), pack.id);
  }
});

test('every step that says "anything else?" or hears a goodbye can reach the last check', () => {
  for (const pack of packs) {
    const b = { ...pack.demoBusiness, demo:false, booking: { mode: 'link', url: 'https://x.example', textingNumber: '6195550142' } };
    const { nodes } = buildAgent(pack, b).conversationFlow;
    for (const id of ['node-main', 'node-number', 'node-text-ok', 'node-text-failed']) {
      assert.ok(nodes.find((n) => n.id === id).edges.some((e) => e.destination_node_id === 'node-check'), `${pack.id}: ${id}`);
    }
  }
});

test('a live client’s agent reports every field the alerts and dashboard read', () => {
  for (const pack of packs) {
    const agent = buildAgent(pack, { ...pack.demoBusiness, demo: false });
    const names = agent.post_call_analysis_data.map((f) => f.name);
    for (const field of ANALYSIS_FIELDS) assert.ok(names.includes(field), `${pack.id}: ${field}`);
    assert.equal(new Set(names).size, names.length, pack.id);
    assert.equal(agent.post_session_tools[0].url, 'https://www.junivoai.com/api/retell-webhook');
  }
});
