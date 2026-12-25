import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPageFromPath, pathFor } from '../src/routes.js';
import { examplesFor, scenarios } from '../src/data/sampleCalls.js';
import { buildAgent } from '../templates/core/engine.mjs';
import { costPerMinute } from '../templates/core/cost.mjs';
import dental from '../templates/industries/dental.mjs';

const industries = JSON.parse(readFileSync(new URL('../src/data/industries.json',import.meta.url),'utf8'));

test('all 18 industry links round-trip with three distinct scenarios and staff actions', () => {
  assert.deepEqual(Object.keys(scenarios).sort(), industries.map(i=>i.id).sort());
  assert.equal(industries.length,18);
  for (const industry of industries) {
    const page='industries/'+industry.id;
    assert.equal(getPageFromPath(pathFor(page)+'/'),page);
    const calls=examplesFor(industry);
    assert.equal(calls.length,3);
    assert.equal(new Set(calls.map(c=>c.label)).size,3);
    assert.equal(new Set(calls.map(c=>c.lines[0].text)).size,3);
    for (const c of calls) {
      assert.ok(c.next.trim().length>10);
      assert.ok(c.lines.some(l=>l.who==='caller'));
      assert.ok(c.lines.some(l=>l.who==='agent'));
      assert.ok(c.lines.every(l=>l.text.trim() && ['caller','agent'].includes(l.who)));
    }
  }
});

test('web drafts discard private identity, custom voice and all delivery tools', () => {
  const b={...dental.demoBusiness,demo:false,name:'Private input',voice:'custom-voice',phone:'private-line',
    transfer:{number:'private-line'},booking:{mode:'link',url:'private-url'}};
  const draft=buildAgent(dental,b,{web:true});
  assert.doesNotMatch(JSON.stringify(draft),/Private input|custom-voice|private-line|private-url/);
  assert.equal(draft.post_session_tools,undefined);
  assert.equal(draft.opt_in_signed_url,true);
  assert.equal(draft.conversationFlow.nodes.some(n=>['sms','transfer_call'].includes(n.type)),false);
});

test('planning costs separate phone charges from web usage and include enabled protections', () => {
  const agent=buildAgent(dental,dental.demoBusiness);
  const cost=costPerMinute(agent);
  assert.equal(cost.web,0.142);
  assert.equal(cost.total,0.157);
  assert.equal(costPerMinute({...agent,voice_id:'retell-platform'}).total,0.132);
  assert.equal(costPerMinute({...agent,guardrail_config:undefined,data_storage_setting:'everything'}).total,0.142);
  agent.conversationFlow.model_config.primary.model='unpriced';
  assert.throws(()=>costPerMinute(agent),/Missing model rate/);
});
