import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse } from 'dotenv';
import { connect } from '../templates/connect.mjs';
import { starter } from '../templates/core/clientInput.mjs';
import pack from '../templates/industries/dental.mjs';
import { DEMO_AGENTS } from '../api/_lib/demoCall.js';
import { clientFor, loadClients } from '../api/_lib/clients.js';
import { parseRoutes, routeFor } from '../api/_lib/retellAlert.js';

const target='businesses/coast-office.json';
const agent='agent_coast_office';
const args=[target,'--agent',agent];
const prior={id:'east',name:"East's #1 $Office",voice:[{id:'agent_east'}],
  emails:['desk@east.training'],sms:'agent_east_sms',drafts:true,
  offers:[{code:'RX',name:'Visit',n:1,price:42,word:'VISIT'}],links:{book:'https://east.training/book#office'}};
const routes={default:{email_to:'first@office.training'},agent_east:{email_to:['staff@east.training'],
  business:prior.name,slack_webhook_url:'https://hooks.invalid/fixture',sms_to:['+13105550121']}};
const initial={PORTAL_CLIENTS:JSON.stringify([prior]),ALERT_ROUTES:JSON.stringify(routes),
  PORTAL_EMAILS:'desk@first.training',PORTAL_VOICE_IDS:'agent_first,agent_first_ko',PORTAL_SMS_ID:'agent_first_sms'};

function setup(t) {
  const tmp=fs.realpathSync(os.tmpdir());
  const base=fs.mkdtempSync(path.join(tmp,'junivo-connector-'));
  t.after(()=>{
    const actual=fs.realpathSync(base);
    assert.equal(path.dirname(actual),tmp);
    assert.match(path.basename(actual),/^junivo-connector-[a-zA-Z0-9]+$/);
    fs.rmSync(actual,{recursive:true});
  });
  const blank=starter(pack);
  const input={...blank,id:'coast-office',name:"Coast's #1 $Clinic",city:'North Harbor',
    timezone:'America/Los_Angeles',phone:'213-555-1234',website:'coast.training',
    websiteSpoken:'coast dot training',services:[{name:'Intake'}],policies:['All requests reviewed.'],
    faqs:[{q:'Can I book?',a:'Ask for a callback.'}],emergencyWordingApprovedBy:'Supervisor',
    hours:Object.fromEntries(Object.keys(blank.hours).map(day=>[day,'9 AM to 5 PM'])),
    answers:Object.fromEntries(Object.keys(blank.answers).map(key=>[key,'Ask the desk for confirmation.'])),
    logins:['Desk@coast.training','owner@coast.training'],alertEmail:'reviews@coast.training'};
  fs.mkdirSync(path.join(base,'businesses'));
  const writeInput=patch=>fs.writeFileSync(path.join(base,target),JSON.stringify({...input,...patch}));
  writeInput({});
  const out=path.join(base,'out');
  const file=path.join(out,input.id+'.env.local');
  const snapshot=path.join(base,'registry.env.local');
  const run=(flags=[],env=initial)=>connect([...args,...flags],{base,env});
  const read=()=>parse(fs.readFileSync(file,'utf8'));
  return {base,input,out,file,snapshot,writeInput,run,read};
}

test('dry run verifies a signed staff notice and dashboard callback offline with no output',async t=>{
  const {run,out}=setup(t);
  const external=t.mock.method(globalThis,'fetch',()=>{throw new Error('Unexpected network request');});
  const result=await run();
  assert.deepEqual(result,{action:'add dashboard and alert route',output:'dry run, no files written'});
  assert.equal(external.mock.calls.length,0);
  assert.equal(fs.existsSync(out),false);
});

test('export preserves other offices, first account, routes and quotes without copying unrelated secrets',async t=>{
  const {run,read,input,file,out}=setup(t);
  const result=await run(['--write'],{...initial,SECRET_API_KEY_RETELL:'never-export'});
  assert.doesNotMatch(JSON.stringify(result),/coast|@|agent_|never-export/);
  assert.deepEqual(fs.readdirSync(out),[input.id+'.env.local']);
  const exported=read();
  assert.deepEqual(Object.keys(exported),['PORTAL_CLIENTS','ALERT_ROUTES']);
  assert.doesNotMatch(fs.readFileSync(file,'utf8'),/never-export|\$Office|desk@first.training/);
  if (process.platform!=='win32') assert.equal(fs.statSync(file).mode&0o077,0);
  const env={...initial,...exported};
  const clients=loadClients(env);
  assert.equal(clients.length,3);
  assert.deepEqual(JSON.parse(env.PORTAL_CLIENTS)[0],prior);
  for (const login of input.logins) {
    const client=clientFor(clients,login.toLowerCase());
    assert.equal(client.name,input.name);
    assert.equal(client.voice[0].id,agent);
  }
  const all=parseRoutes(env.ALERT_ROUTES);
  assert.deepEqual(routeFor(all,'agent_first',env),routes.default);
  assert.deepEqual(routeFor(all,'agent_east',env),routes.agent_east);
  assert.deepEqual(routeFor(all,agent,env),{business:input.name,email_to:[input.alertEmail]});
  assert.equal(routeFor(all,'agent_other',env),null);
  const before=fs.statSync(file).mtimeMs;
  assert.equal((await run(['--write'])).output,'identical file retained');
  assert.equal((await run(['--write'],env)).action,'unchanged');
  assert.equal(fs.statSync(file).mtimeMs,before);
  await assert.rejects(run(['--write'],{...initial,ALERT_ROUTES:'{}'}),/Different or unsafe output/);
  assert.deepEqual(read(),exported);
});

test('snapshot mode isolates process settings and requires each routing input exactly once',async t=>{
  const {run,snapshot,out}=setup(t);
  const lines=Object.entries(initial).map(([k,v])=>k+"='"+v+"'").join('\n');
  const check=()=>run(['--snapshot','--dry-run'],{PORTAL_VOICE_IDS:agent});
  await assert.rejects(check(),/registry.env.local/);
  fs.writeFileSync(snapshot,lines);
  await check();
  for (const invalid of [lines+'\nPORTAL_EMAILS=',lines+'\nEXTRA_KEY=ignored',lines.split('\n').slice(1).join('\n')]) {
    fs.writeFileSync(snapshot,invalid);
    await assert.rejects(check(),/settings|PORTAL_CLIENTS/);
  }
  assert.equal(fs.existsSync(out),false);
});

test('rejects missing, invalid and overlapping registries, including original login, voice and SMS',async t=>{
  const {run,input,out}=setup(t);
  for (const key of Object.keys(initial)) await assert.rejects(run([],{...initial,[key]:undefined}),/explicitly/);
  for (const patch of [
    {PORTAL_CLIENTS:'{}'},{PORTAL_CLIENTS:'[null]'},{ALERT_ROUTES:'['},{ALERT_ROUTES:'[]'},
    {ALERT_ROUTES:'{"default":false}'},{ALERT_ROUTES:'{"default":{"email_to":"invalid"}}'},
    {PORTAL_VOICE_IDS:'"'+agent+'"'},{PORTAL_EMAILS:'"'+input.logins[0]+'"'},
    {PORTAL_VOICE_IDS:agent},{PORTAL_SMS_ID:agent},{PORTAL_EMAILS:input.logins[0].toLowerCase()},
    {PORTAL_EMAILS:input.alertEmail.toUpperCase()},
    {ALERT_ROUTES:JSON.stringify({default:{email_to:input.alertEmail.toUpperCase()}})},
    {ALERT_ROUTES:JSON.stringify({agent_other:{email_to:input.logins}})},
    {ALERT_ROUTES:JSON.stringify({[agent]:{business:input.name,email_to:[input.alertEmail]}})},
    {PORTAL_CLIENTS:JSON.stringify([{...prior,sms:agent}])},
    {PORTAL_CLIENTS:JSON.stringify([{...prior,voice:[{id:agent}]}])},
    {PORTAL_CLIENTS:JSON.stringify([{...prior,emails:[input.alertEmail]}])},
    {PORTAL_CLIENTS:JSON.stringify([{...prior,id:input.id}])},
  ]) await assert.rejects(run(['--write'],{...initial,...patch}));
  assert.equal(fs.existsSync(out),false);
});

test('first cutover protects original phone routes before switching to a shared registry',async t=>{
  const {run,read,out}=setup(t);
  const env={...initial,PORTAL_CLIENTS:'[]'};
  const route={email_to:['staff@first.training']};
  for (const key of ['agent_unlisted','agent_first_sms',agent]) {
    await assert.rejects(run(['--write'],{...env,ALERT_ROUTES:JSON.stringify({[key]:route})}),/original alert routes/);
  }
  await assert.rejects(run(['--write'],{...env,PORTAL_VOICE_IDS:'',ALERT_ROUTES:JSON.stringify({default:route})}),/original alert routes/);
  assert.equal(fs.existsSync(out),false);
  const original={default:routes.default,agent_first:route};
  await run(['--write'],{...env,ALERT_ROUTES:JSON.stringify(original)});
  const merged={...env,...read()};
  const all=parseRoutes(merged.ALERT_ROUTES);
  assert.deepEqual(routeFor(all,'agent_first',merged),route);
  assert.deepEqual(routeFor(all,'agent_first_ko',merged),routes.default);
  assert.equal(routeFor(all,'agent_unlisted',merged),null);
});

test('an existing desk can add its missing route without losing other logins, languages or links',async t=>{
  const {run,input,read,writeInput}=setup(t);
  const existing={...prior,id:input.id,name:input.name,phone:input.phone,timezone:input.timezone,
    kind:pack.name.toLowerCase(),emails:[...input.logins,'extra@coast.training'],
    voice:[{id:agent},{id:'agent_korean',language:'KO'}]};
  const env={...initial,PORTAL_CLIENTS:JSON.stringify([existing])};
  assert.equal((await run(['--write'],env)).action,'add alert route');
  assert.deepEqual(JSON.parse(read().PORTAL_CLIENTS),[existing]);
  const merged={...initial,...read()};
  for (const patch of [{name:'Other'},{logins:['new@coast.training']},{alertEmail:'other@coast.training'},
    {phone:'2135554433'},{timezone:'Europe/London'}]) {
    writeInput(patch);
    await assert.rejects(run([],merged));
  }
});

test('bad inputs, public agents and ambiguous commands never produce a registry',async t=>{
  const {base,run,out,writeInput}=setup(t);
  for (const invalid of [['dental','--agent',agent],[target],[target,'--agent','agent_pending_import'],
    [target,'--agent',DEMO_AGENTS[0]],[...args,'--write','--dry-run'],[...args,'--write','--write'],
    [...args,'--force'],[...args,'--web']]) await assert.rejects(connect(invalid,{base,env:initial}));
  writeInput({alertEmail:'bad'});
  await assert.rejects(run(['--write']),/alertEmail/);
  assert.equal(fs.existsSync(out),false);
});

test('all industry intakes can join one registry successively without overwriting earlier desks',async t=>{
  const {base,out,input}=setup(t);
  const packs=fs.readdirSync(new URL('../templates/industries/',import.meta.url)).filter(f=>f.endsWith('.mjs'));
  const env={PORTAL_CLIENTS:'[]',ALERT_ROUTES:'{}',PORTAL_EMAILS:'',PORTAL_VOICE_IDS:'',PORTAL_SMS_ID:''};
  const desks=[];
  for (const [index,file] of packs.entries()) {
    const industry=(await import('../templates/industries/'+file)).default;
    const id='practice-'+index;
    const voice='agent_practice_'+index;
    const business={...input,id,industry:industry.id,name:'Practice '+index,phone:'21355512'+String(index).padStart(2,'0'),
      answers:Object.fromEntries(Object.keys(starter(industry).answers).map(key=>[key,'Please check with staff.'])),
      logins:['desk'+index+'@coast.training'],alertEmail:'review'+index+'@coast.training'};
    const target='businesses/'+id+'.json';
    fs.writeFileSync(path.join(base,target),JSON.stringify(business));
    await connect([target,'--agent',voice,'--write'],{base,env});
    Object.assign(env,parse(fs.readFileSync(path.join(out,id+'.env.local'),'utf8')));
    desks.push({id,voice,login:business.logins[0],recipient:business.alertEmail});
  }
  const clients=loadClients(env);
  const routes=parseRoutes(env.ALERT_ROUTES);
  assert.equal(clients.length,desks.length+1);
  assert.equal(Object.keys(routes).length,desks.length);
  for (const {id,voice,login,recipient} of desks) {
    assert.equal(clientFor(clients,login).id,id);
    assert.equal(clientFor(clients,login).voice[0].id,voice);
    assert.deepEqual(routeFor(routes,voice,env).email_to,[recipient]);
  }
});
