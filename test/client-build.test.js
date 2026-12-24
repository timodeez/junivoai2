import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from '../templates/build.mjs';
import { starter } from '../templates/core/clientInput.mjs';
import pack from '../templates/industries/dental.mjs';
import { DEMO_AGENTS } from '../api/_lib/demoCall.js';

const target = 'businesses/blue-harbor.json';
const agent = 'agent_local_dental_01';

function harness(t) {
  const tmp = fs.realpathSync(os.tmpdir());
  const base = fs.mkdtempSync(path.join(tmp,'junivo-client-'));
  t.after(()=>{
    const actual=fs.realpathSync(base);
    assert.equal(path.dirname(actual),tmp);
    assert.match(path.basename(actual),/^junivo-client-[a-zA-Z0-9]+$/);
    fs.rmSync(actual,{recursive:true});
  });
  fs.mkdirSync(path.join(base,'businesses'));
  const out=path.join(base,'out');
  const save=b=>fs.writeFileSync(path.join(base,target),JSON.stringify(b));
  const read=(id,name)=>fs.readFileSync(path.join(out,id,name),'utf8');
  const run=(args,env={})=>build(args,{base,env});
  return {base,out,save,read,run};
}

// Synthetic values only. The local builder never contacts these endpoints.
function fixture() {
  const blank=starter(pack);
  return {
    ...blank, id:'blue-harbor', name:'Blue Harbor Intake', city:'West Coast',
    timezone:'America/Los_Angeles',phone:'213-555-1234',website:'blue-harbor.training',
    websiteSpoken:'blue harbor dot training',services:[{name:'Intake'}],
    policies:['The desk reviews all inquiries.'],faqs:[{q:'Can I book?',a:'Request a callback.'}],
    hours:Object.fromEntries(Object.keys(blank.hours).map(day=>[day,'9 AM to 5 PM'])),
    logins:['desk@blue-harbor.training'],alertEmail:'review@blue-harbor.training',
    emergencyWordingApprovedBy:'Duty manager',
    answers:Object.fromEntries(Object.keys(blank.answers).map(k=>[k,'Staff review required.'])),
  };
}

test('all industries include a fresh blank starter, matching intake checklist and fictional tests',async t=>{
  const {out,read,run}=harness(t);
  const list=await run(['--all']);
  assert.equal(list.length,18);
  for (const {folder} of list) {
    const b=JSON.parse(read(folder,'starter.json'));
    assert.equal(b.industry,folder);
    assert.equal(b.name,'');
    assert.equal(b.id,'');
    const intake=read(folder,'intake.md');
    assert.ok(!intake.includes('undefined'));
    for (const [key,value] of Object.entries(b.answers)) {
      assert.equal(value,'');
      assert.ok(intake.includes('('+key+')'));
    }
    assert.equal(fs.existsSync(path.join(out,folder,'settings.md')),false);
    assert.ok(JSON.parse(read(folder,'tests.json')).every(c=>c.caller_instructions.user_prompt.includes('Fictional role-play')));
  }
});

test('unsafe input filenames and aliases cannot escape or overwrite industry and built-in folders',async t=>{
  const {out,save,run}=harness(t);
  for(const file of ['../secrets.json','businesses/../data.json','businesses/CON.json','businesses/nul.json',
    'businesses/prn.json','businesses/skinpress.json','businesses/_example.json','C:\\data\\client.json']) {
    await assert.rejects(run([file]));
  }
  for(const id of ['../../private','C:temp','%2e%2e','dental','skinpress','nul','real-estate-web','a'.repeat(41)]) {
    save({...fixture(),id});
    await assert.rejects(run([target]));
  }
  for (const args of [['--all',target],['dental','--agent',agent],[target,'--web','--agent',agent],['--agent'],['--web','--web','dental']]) {
    await assert.rejects(run(args));
  }
  assert.equal(fs.existsSync(out),false);
});

test('invalid or incomplete real client stops a whole batch before any output',async t=>{
  const {out,save,run}=harness(t);
  for(const bad of [
    {name:'  '},{name:pack.demoBusiness.name},{timezone:'Pacific/Mars'},{timezone:'+01:00'},
    {hours:{}},{services:[]},{policies:null},{faqs:[{}]},{answers:{}},{emergencyWordingApprovedBy:'TBD'},
    {phone:'(213) 555-0102'},{phone:'+12135550102'},{phone:'+442071112222'},{phone:'911'},
    {website:'http://blue-harbor.training'},{website:'https://staff:secret@blue-harbor.training'},
    {website:'https://127.0.0.1'},{website:'sample.example'},{alertEmail:'desk@example.com'},
    {logins:[]},{logins:['incomplete']},{logins:['a@business.training','A@business.training']},
    {booking:{mode:'link',url:'javascript:alert(1)',textingNumber:'2135551234'}},
    {booking:{mode:'link',url:'https://booking.training',textingNumber:'abc'}},
    {booking:{mode:'callback',url:'https://booking.training'}},
    {booking:{mode:'immediate'}},{transfer:{}},
    {transfer:{number:'+1 (213) 555-1234',label:'desk',hours:'any time'}},
    {transfer:{number:'2135551235',label:'desk',hours:'any time'},booking:{mode:'link',url:'https://booking.training',textingNumber:'+12135551235'}},
  ]) {
    save({...fixture(),...bad});
    await assert.rejects(run(['dental',target]),/Verify these fields/);
    assert.equal(fs.existsSync(out),false);
  }
});

test('web builds use only fictional business details and never output client settings or live tools',async t=>{
  const {out,save,run,read}=harness(t);
  const b=fixture();
  save({...b,timezone:'Europe/London',booking:{mode:'link',url:'https://booking.training',textingNumber:b.phone},
    transfer:{number:'2135554321',label:'staff',hours:'any time'}});
  await run([target,'--web']);
  const folder='dental-web';
  assert.deepEqual(fs.readdirSync(out),[folder]);
  for (const file of fs.readdirSync(path.join(out,folder))) {
    assert.doesNotMatch(read(folder,file),/blue-harbor|Blue Harbor Intake|booking\.training|Europe\/London/);
  }
  assert.ok(!fs.existsSync(path.join(out,folder,'settings.md')));
  const result=JSON.parse(read(folder,'agent.json'));
  assert.ok(!result.post_session_tools && !result.webhook_url);
  assert.ok(!result.conversationFlow.nodes.some(n=>n.type==='sms' || n.type==='transfer_call'));
  assert.ok(JSON.parse(read(folder,'tests.json')).every(c=>c.caller_instructions.user_prompt.includes('Fictional role-play')));
});

test('private settings require an agent ID, reject conflicting routes, and no stale settings survive regeneration',async t=>{
  const {out,save,run,read}=harness(t);
  const b=fixture();
  save(b);
  for (const id of ['demo','agent_test',DEMO_AGENTS[0]]) await assert.rejects(run([target,'--agent',id]));
  await assert.rejects(run([target,'--agent',agent],{ALERT_ROUTES:JSON.stringify({[agent]:{business:'Other desk'}})}));
  await assert.rejects(run([target,'--agent',agent],{PORTAL_VOICE_IDS:agent}));
  assert.equal(fs.existsSync(out),false);
  await run([target,'--agent',agent]);
  assert.ok(read(b.id,'settings.md').includes(b.alertEmail));
  assert.ok(read(b.id,'settings.md').includes(agent));
  fs.writeFileSync(path.join(out,b.id,'old.txt'),'outdated');
  await run([target]);
  assert.ok(!fs.existsSync(path.join(out,b.id,'old.txt')));
  assert.ok(!read(b.id,'settings.md').includes(agent));
  assert.ok(!read(b.id,'settings.md').includes(b.alertEmail));
  assert.ok(!read(b.id,'agent.json').includes(b.logins[0]));
});

test('a complete optional link and separate staffed transfer pass flow validation',async t=>{
  const {run,save,read}=harness(t);
  const b=fixture();
  save({...b,booking:{mode:'link',url:'https://booking.training/appointments',textingNumber:b.phone},
    transfer:{number:'2135554321',label:'staff',hours:'any time'}});
  await run([target,'--agent',agent]);
  const nodes=JSON.parse(read(b.id,'agent.json')).conversationFlow.nodes;
  assert.ok(nodes.some(n=>n.type==='sms'));
  assert.ok(nodes.some(n=>n.type==='transfer_call'));
});
