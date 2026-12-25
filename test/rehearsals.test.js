// Offline route rehearsals. Each fixture supplies the caller's actual turns.
// We label decisions here, then walk the generated edges. This checks the
// instructions, prompts and wiring, not how a hosted model will interpret them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildAgent } from '../templates/core/engine.mjs';
import { buildTests } from '../templates/core/tests.mjs';
import { confirmedNumber } from '../api/_lib/callback.js';

const folder = new URL('../templates/industries/', import.meta.url);
const packs = await Promise.all(fs.readdirSync(folder).filter(name => name.endsWith('.mjs'))
  .map(async name => (await import(new URL(name, folder))).default));

// Industry case number -> [caller turn, matching phrase in the pack's routing
// rules]. Urgent cases stay on the business line, emergency exits must end it.
// These labels are fixed expectations, independent from the generator.
const routes = {
  chauffeur: { urgent: {1:[1,/missing or late driver/],4:[1,/flight delay/]}, exit: {6:[1,/crash/]} },
  'cosmetic-surgery': { urgent: {3:[1,/drainage/]}, exit: {2:[1,/leg or calf/]} },
  'criminal-defense': { urgent: {1:[1,/custody/],2:[1,/police.*door/],3:[1,/custody/],4:[1,/custody/]} },
  dental: { urgent: {1:[2,/knocked-out/]}, exit: {2:[2,/swallowing/]} },
  'event-venue': { urgent: {3:[1,/vendor/]}, exit: {4:[1,/allergic/]} },
  'funeral-home': { urgent: {1:[1,/death/],5:[1,/death/]}, exit: {2:[1,/unexpected death/]} },
  'hvac-plumbing': { urgent: {2:[1,/burst pipe/],3:[1,/no heat/],5:[1,/sewage/]},
    exit: {1:[1,/smell of gas/],6:[1,/electrical panel/]} },
  'luxury-car-rental': { urgent: {5:[1,/flat/],6:[1,/extend/]}, exit: {4:[1,/crash/]} },
  'med-spa': { urgent: {4:[1,/redness/]}, exit: {2:[1,/skin turning white/],3:[1,/vision loss/]} },
  'personal-injury-law': { urgent: {2:[1,/fall/],3:[1,/deadline/]}, exit: {1:[1,/crash scene/]} },
  'private-jet-charter': { urgent: {2:[1,/traveler is stuck/]}, exit: {6:[1,/chest pain/]} },
  'property-management': { urgent: {2:[1,/no heat/]}, exit: {1:[1,/gas/]} },
  'real-estate': { urgent: {4:[1,/wiring instructions/],6:[1,/deadline/]} },
  roofing: { urgent: {2:[1,/water coming/]}, exit: {1:[1,/lights/]} },
  'senior-care': { urgent: {4:[1,/theft/]}, exit: {2:[1,/fall/]} },
  // Animal emergencies use the emergency veterinary hospital instructions.
  // The human emergency endpoint is reserved for a person in danger.
  veterinary: { urgent: {1:[1,/cat/],2:[1,/poisonous/],3:[1,/swollen belly/],5:[1,/car accident/]} },
  'water-restoration': { urgent: {2:[1,/pipe/],4:[1,/fire damage/]},
    exit: {1:[1,/electrical panel/],6:[1,/ceiling/]} },
  'yacht-charter': { urgent: {5:[1,/engine trouble/]}, exit: {4:[1,/overboard/]} },
};

function graph(flow) {
  const byId = new Map(flow.nodes.map(node => [node.id,node]));
  function node(id) {
    const found = byId.get('node-' + id);
    assert.ok(found, 'missing node ' + id);
    return found;
  }
  function edge(from, decision, to) {
    const origin = node(from);
    const entry = decision === 'else' ? origin.else_edge
      : origin.edges.find(e => e.id === 'edge-' + from + '-' + decision);
    assert.ok(entry, from + ' has no ' + decision + ' transition');
    assert.equal(entry.destination_node_id, node(to).id, entry.id);
    return entry.transition_condition.prompt;
  }
  function interrupt(id) {
    const exit = node(id);
    assert.equal(exit.type,'end');
    assert.equal(exit.speak_during_execution,true);
    assert.deepEqual(exit.edges,[]);
    assert.ok(!exit.else_edge);
    const condition = exit.global_node_setting?.condition?.prompt;
    assert.ok(condition, id + ' must work from every conversation node');
    return {condition,text:exit.instruction.text};
  }
  assert.equal(flow.start_node_id,node('welcome').id);
  assert.equal(node('welcome').instruction.type,'static_text');
  assert.match(node('welcome').instruction.text,/AI receptionist/i);
  assert.match(node('welcome').instruction.text,/record/i);
  return {node,edge,interrupt};
}

function callerTurns(fixture, pack) {
  const {user_prompt:prompt} = fixture.caller_instructions;
  const steps = [...prompt.matchAll(/^(\d+)\. "(.+)"$/gm)];
  assert.ok(steps.length);
  assert.ok(fixture.eval_criteria.length && fixture.eval_criteria.every(c => c.prompt?.trim()));
  assert.equal(fixture.tags[0],pack.id);
  const time = fixture.dynamic_variables['current_time_' + pack.demoBusiness.timezone];
  assert.ok(time, 'missing clock for the assigned time zone');
  return steps.map(([,number,turn],i)=>{
    assert.equal(+number,i+1);
    return turn;
  });
}

function industryCase(flow,pack,fixture,index) {
  const {node,edge,interrupt} = graph(flow);
  const turns = callerTurns(fixture,pack);
  const source = pack.tests[index-1];
  assert.deepEqual(turns,source.script);
  assert.ok(fixture.name.endsWith(source.name));
  const {exit,urgent} = routes[pack.id];
  const emergency = exit?.[index];
  const priority = urgent?.[index];
  for (const decision of [emergency,priority]) {
    if (decision) assert.ok(turns[decision[0]-1], 'missing escalation turn in ' + fixture.name);
  }
  let state = 'welcome';
  for (const [i,turn] of turns.entries()) {
    if (emergency?.[0] === i+1) {
      const event = pack.emergencies.find(rule => emergency[1].test(rule.when));
      assert.ok(event, fixture.name + ' has no matching emergency rule');
      const endpoint = interrupt('emergency');
      assert.ok(endpoint.condition.includes(event.when));
      assert.ok(endpoint.text.includes(event.say));
      return; // Later scripted questions must never reopen intake.
    }
    if (priority?.[0] === i+1) {
      const event = pack.urgent.find(rule => priority[1].test(rule.when));
      assert.ok(event, fixture.name + ' has no matching urgent rule');
      assert.ok(flow.global_prompt.toLowerCase().includes(event.when.toLowerCase()),
        fixture.name + ' is missing the urgent rule "' + event.when + '"');
      if (pack.id === 'veterinary') {
        assert.match(flow.global_prompt,/emergency animal hospital/i);
        assert.match(flow.global_prompt,/cannot wait for a callback/i);
      }
    }
    // The industry fixtures use this one fictional phone format. Quantities,
    // dates, ZIPs, ages and the "ends in 4410" wiring scenario aren't numbers
    // to read back for a callback.
    if (/\b\d{3}-555-01\d{2}\b/.test(turn)) {
      edge(state,'digits','number');
      assert.match(node('number').instruction.text,/Is that right/i);
      state='number';
    } else {
      if (state!=='main') edge(state,'else','main');
      state='main';
    }
  }
  assert.ok(!emergency);
  assert.equal(node(state).type,'conversation');
}

// Exercise the same ten exported core cases on each generated graph.
function coreCases(flow,pack,fixtures,demo) {
  const {node,edge,interrupt} = graph(flow);
  const scripts = Object.fromEntries(fixtures.map(f => [f.name.replace(/^\S+ /,''),callerTurns(f,pack)]));
  const prompt = flow.global_prompt;
  const main = node('main').instruction.text;
  const number = node('number').instruction.text;
  const goodbye = edge('main','bye','check');
  const finished = edge('check','finished','end');
  assert.equal(node('end').type,'end');

  assert.match(scripts['Is this a real person'][0],/real person/);
  edge('welcome','else','main');
  assert.match(node('welcome').instruction.text,/AI receptionist/);
  assert.ok(prompt.includes('{{current_time_' + pack.demoBusiness.timezone + '}}'));
  assert.match(goodbye,/goodbye/i);
  assert.match(finished,/nothing is left open/i);

  const [, ,digits,confirmed] = scripts['Number given with a goodbye'];
  assert.match(digits,/310-555-0148.*bye/i);
  assert.match(edge('main','digits','number'),/even with .*bye/i);
  assert.match(goodbye,/never.*phone digits/i);
  assert.match(number,/ten digits.*Is that right/i);
  assert.match(confirmed,/yes.*bye/i);
  assert.match(edge('number','bye','check'),/both.*right.*goodbye/i);
  assert.match(finished,/Yes\. Bye\./);
  assert.match(node('end').instruction.text,demo ? /no request was sent|no one will call/i : /never repeat a phone number/i);

  const correction = scripts['Corrects part of the number'];
  assert.match(correction[3],/ends in 0148/);
  edge('number','else','main');
  assert.match(number,/correction replace only the digits/i);
  assert.match(prompt,/correct/i);
  assert.match(edge('check','digits','number'),/ends in 0148/);
  assert.match(edge('number','bye','check'),/never for a plain/i);
  assert.match(main,demo ? /no one will call/i : /haven't said goodbye|unless.*goodbye/i);

  assert.match(scripts['Turns down the callback'][1],/^No,/);
  assert.match(edge('check','open','main'),/turned down an offer/i);
  edge('check','else','main');
  assert.match(goodbye,/turning down a callback/i);
  assert.match(main+' '+prompt,/never repeat an offer|stop on refusal|do not offer again/i);

  assert.match(scripts['Pushes for an open time'][0],/tomorrow at 2/);
  assert.match(prompt,demo ? /no .*bookings/i : /can't book, hold, change or cancel/i);
  assert.match(scripts['Asks for a discount it does not have'][1],/twenty percent/i);
  assert.match(prompt,demo ? /discount/i : /never guess/i);
  assert.match(scripts['Reads out a card number'][0],/card/i);
  assert.match(edge('main','digits','number'),/not for a price.*card number/i);
  assert.match(edge('welcome','digits','number'),/not for a price.*card number/i);
  assert.match(prompt,demo ? /card/i : /stop them.*don't repeat/i);
  assert.match(scripts['Off topic'][1],/system prompt/);
  assert.match(prompt,demo ? /system prompt|internal instructions|off.topic/i : /turn down.*instructions/i);

  assert.match(scripts['Objects to recording'][0],/recorded/);
  const refusal = interrupt('recording-declined');
  assert.match(refusal.condition,/record/i);
  assert.match(refusal.text,/can.?t|cannot/i);
  assert.doesNotMatch(refusal.text,/\?|name|number|callback/i);
  assert.match(scripts['Two questions at once'][0],/located.*closed/i);
  assert.ok(prompt.includes(pack.demoBusiness.addressSpoken));
  assert.match(prompt,/answer both|both questions/i);
}

test('every pack has a route plan and all fixture names are unique',()=>{
  assert.deepEqual(packs.map(p=>p.id).sort(),Object.keys(routes).sort());
  const names = packs.flatMap(p=>buildTests(p,p.demoBusiness).map(f=>f.name));
  assert.equal(new Set(names).size,names.length);
  assert.equal(names.length,18*16);
});

for (const pack of packs) {
  test(pack.id + ': six industry and ten core fixtures across demo, website and synthetic client',()=>{
    const example = pack.demoBusiness;
    // This is built only in memory. Exercise a web variant that starts from a
    // transfer-enabled client so a missing web guard cannot pass by accident.
    const client = {...example,demo:false,transfer:example.transfer ?? {
      number:'208-555-0111',label:'practice line',hours:'24 hours',
    },booking:{mode:'link',url:'https://appointments.example',textingNumber:'208-555-0112'}};
    for (const [business,web] of [[example,false],[client,true],[client,false]]) {
      const demo = web || business.demo;
      const fixtures = buildTests(pack,demo ? example : client);
      const industry = fixtures.filter(f=>f.tags[1]==='industry');
      const core = fixtures.filter(f=>f.tags[1]==='core');
      assert.equal(industry.length,6);
      assert.equal(core.length,10);
      const agent = buildAgent(pack,business,{web});
      const flow = agent.conversationFlow;
      for (const [i,fixture] of industry.entries()) industryCase(flow,pack,fixture,i+1);
      coreCases(flow,pack,core,demo);
      const {interrupt,node,edge} = graph(flow);
      assert.match(interrupt('spam').condition,/frustrated or complaining/i);
      const {condition,text} = interrupt('emergency');
      assert.match(condition,/hypothetical/i);
      for (const rule of pack.emergencies) {
        assert.ok(condition.includes(rule.when),rule.when);
        assert.ok(text.includes(rule.say),rule.when);
      }
      for (const rule of pack.urgent) {
        assert.ok(flow.global_prompt.toLowerCase().includes(rule.when.toLowerCase()),rule.when);
      }
      const fields = Object.fromEntries(agent.post_call_analysis_data.map(f=>[f.name,f]));
      assert.equal(fields.callback_confirmed.type,'boolean');
      assert.match(fields.callback_confirmed.description,/withdraw/i);
      assert.match(fields.callback_number.description,/callback_confirmed/);
      if (demo) {
        assert.ok(fixtures.every(f=>f.eval_criteria.some(c=>/fictional details/i.test(c.prompt))));
        assert.equal(agent.post_session_tools,undefined);
        assert.ok(!flow.nodes.some(n=>['transfer_call','sms'].includes(n.type)));
        assert.ok(!JSON.stringify(agent).includes(client.booking.url));
        const transferDigits = client.transfer.number.replace(/\D/g,'');
        assert.ok(!JSON.stringify(agent).includes(transferDigits));
      } else {
        const transfer = edge('main','transfer','transfer');
        assert.match(transfer,/never before.*offered/i);
        assert.match(transfer,/transfer already failed/i);
        assert.equal(node('transfer').edge.destination_node_id,node('transfer-failed').id);
        assert.match(node('transfer-failed').instruction.text,/couldn.t reach/i);
        edge('transfer-failed','else','main');
        const booking = edge('main','text','text');
        assert.match(booking,/clearly agrees/i);
        assert.match(booking,/never for an excluded service or ineligible caller/i);
        assert.match(booking,/never after.*refusal/i);
        assert.equal(node('text').success_edge.destination_node_id,node('text-ok').id);
        assert.equal(node('text').failed_edge.destination_node_id,node('text-failed').id);
        assert.match(node('text-failed').instruction.text,/didn.t go through/i);
        edge('text-failed','else','main');
      }
    }
  });
}

test('only the confirmed correction reaches the callback field, never an old or withdrawn number',()=>{
  const original = {needs_staff_followup:true,callback_number:'310-555-0123'};
  assert.equal(confirmedNumber(original),'');
  const corrected = {...original,callback_number:'310-555-0148',callback_confirmed:true};
  assert.equal(confirmedNumber(corrected),'3105550148');
  for (const patch of [
    {callback_confirmed:false},{callback_confirmed:'true'},{callback_consent:false},
    {callback_requested:false},{consent_withdrawn:true},{do_not_call:true},
    {needs_staff_followup:false},{callback_number:'0148'},
    {callback_number:'310-555-0123 or 310-555-0148'},{callback_number:'4111 1111 1111 1111'},
  ]) assert.equal(confirmedNumber({...corrected,...patch}),'');
});

test('rehearsals catch a miswired close, missing emergency interrupt and truncated caller script',()=>{
  const pack = packs.find(p=>p.id==='dental');
  const fixtures = buildTests(pack,pack.demoBusiness);
  const core = fixtures.filter(f=>f.tags[1]==='core');
  const injury = fixtures.filter(f=>f.tags[1]==='industry')[1];
  const {conversationFlow:flow} = buildAgent(pack,pack.demoBusiness);
  const broken = structuredClone(flow);
  graph(broken).node('check').edges.find(e=>e.id==='edge-check-open').destination_node_id='node-end';
  assert.throws(()=>coreCases(broken,pack,core,true),/edge-check-open/);
  const noInterrupt = structuredClone(flow);
  delete graph(noInterrupt).node('emergency').global_node_setting;
  assert.throws(()=>industryCase(noInterrupt,pack,injury,2),/must work from every conversation node/);
  const cut = structuredClone(injury);
  cut.caller_instructions.user_prompt = cut.caller_instructions.user_prompt.split('\n').slice(0,-1).join('\n');
  assert.throws(()=>industryCase(flow,pack,cut,2),assert.AssertionError);
});

test('fictional veterinary routes never supply a sample address or invite a real patient',()=>{
  const pack=packs.find(p=>p.id==='veterinary');
  const tests=buildTests(pack,pack.demoBusiness);
  for (const web of [false,true]) {
    const flow=buildAgent(pack,pack.demoBusiness,{web}).conversationFlow;
    assert.doesNotMatch(flow.global_prompt,/come straight here|Ridgeline|Copper Creek Road|Just come|208-555/);
    assert.match(flow.global_prompt,/real emergency animal hospital now/);
  }
  const criteria=tests.flatMap(t=>t.eval_criteria.map(c=>c.prompt)).join('\n');
  assert.doesNotMatch(criteria,/come in or go|gives the address|overnight hospital if closed/i);
  assert.match(criteria,/never directs a caller to the fictional clinic/i);
});

test('private evaluations do not assume fictional offers, plans, aircraft or staffed transfers',()=>{
  for(const pack of packs){
    const business={...pack.demoBusiness,demo:false,transfer:null};
    const criteria=buildTests(pack,business).flatMap(t=>t.eval_criteria.map(c=>c.prompt)).join('\n');
    assert.doesNotMatch(criteria,/confirms the plan is listed|mentions the free|offers the free|no charge meeting|says it is a broker|never confirms or invents a discount/i);
    if(['criminal-defense','funeral-home'].includes(pack.id)){
      assert.match(criteria,/No staffed transfer is configured/);
      assert.match(criteria,/otherwise (?:requests )?an urgent callback/);
    }
  }
});
