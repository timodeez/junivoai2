// Offline only. Never load provider credentials or send the synthetic call.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parse } from 'dotenv';
import { sign } from 'retell-sdk';
import { clientFor, loadClients } from '../api/_lib/clients.js';
import { loadFeed } from '../api/_lib/portalFeed.js';
import { handleRetellWebhook } from '../api/_lib/retellAlert.js';
import { planConnection } from './build.mjs';

const root = fileURLToPath(new URL('./', import.meta.url));
const keys = ['PORTAL_EMAILS','PORTAL_VOICE_IDS','PORTAL_SMS_ID','PORTAL_CLIENTS','ALERT_ROUTES'];
const stat = p => fs.lstatSync(p,{throwIfNoEntry:false});
const object = v => v && typeof v==='object' && !Array.isArray(v);
const email = value => value.trim().toLowerCase();
const mailbox = value => typeof value==='string' && /^[^\s@<>,;'"]+@[^\s@<>,;'"]+\.[^\s@<>,;'"]+$/.test(value.trim());
const agentId = value => /^agent_[A-Za-z0-9_-]{2,154}$/.test(value.trim());
const usage = 'Use businesses/<id>.json --agent <agent_id> [--snapshot] [--write].';
function need(ok,message) {
  if (!ok) throw Object.assign(new Error(message),{onboarding:true});
}

// Read one complete source. Never mix settings from different environments.
function snapshot(base) {
  const file=path.join(base,'registry.env.local');
  const info=stat(file);
  need(info?.isFile() && info.nlink===1 && info.size<1024*1024,
    'Expected templates/registry.env.local as a small private file without links.');
  const env={};
  for (const line of fs.readFileSync(file,'utf8').split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const match=/^([A-Z_]+)=(.*)$/.exec(line.trim());
    need(match && keys.includes(match[1]) && !Object.hasOwn(env,match[1]),
      'Use only the five routing settings, once each, one per line.');
    const value=match[2].trim();
    env[match[1]]=value.startsWith("'") && value.endsWith("'") ? value.slice(1,-1) : value;
  }
  return env;
}

function registry(source) {
  for (const key of keys) need(typeof source[key]==='string',
    'Supply '+key+' explicitly. Check the five settings in templates/README.md.');
  const env=Object.fromEntries(keys.map(key=>[key,source[key]]));
  need((!env.PORTAL_EMAILS || env.PORTAL_EMAILS.split(',').every(mailbox)) &&
    (!env.PORTAL_VOICE_IDS || env.PORTAL_VOICE_IDS.split(',').every(agentId)) &&
    (!env.PORTAL_SMS_ID || agentId(env.PORTAL_SMS_ID)),
    'Check the original account emails and agent IDs. Remove stray quotes and empty list items.');
  let entries,routes;
  try {
    entries=JSON.parse(env.PORTAL_CLIENTS);
    routes=JSON.parse(env.ALERT_ROUTES);
  } catch { need(false,'Invalid registry JSON. Use [] and {} only for verified empty registries.'); }
  need(Array.isArray(entries) && object(routes),'Expected a dashboard list and an alert route object.');
  const clients=loadClients(env);
  need(clients.length===entries.length+1,'Resolve disabled dashboard entries before adding a client.');
  // An empty list can stand for an unset production variable. On first
  // cutover the webhook stops accepting agents outside the voice registry.
  // Check the original routes before adding anything to that registry.
  if (!entries.length) {
    const original=new Set(clients[0].voice.map(v=>v.id).filter(Boolean));
    for (const key of Object.keys(routes)) {
      need(key==='default' ? original.size>0 : original.has(key),
        'Review the original alert routes. Each must belong to a registered phone agent before the first cutover.');
    }
  }
  return {env,entries,routes,clients};
}

function merge({entries,routes,clients},{dashboard,route}) {
  const agent=dashboard.voice[0].id;
  const same=clients.find(c=>c.id===dashboard.id);
  // Keep entire original objects, including offers, extra languages and links.
  // The connector cannot authorize a change to an existing assignment.
  if (same) {
    need(same.name===dashboard.name && same.phone===dashboard.phone && same.kind===dashboard.kind &&
      same.timeZone===dashboard.timezone && dashboard.emails.every(e=>same.emails.includes(email(e))) &&
      (!dashboard.links?.book || same.links.book===new URL(dashboard.links.book).href),
      'Existing dashboard details differ. Review the client record before proceeding.');
  }
  const staff=new Set([...(same?.emails ?? dashboard.emails), ...route.email_to].map(email));
  for (const client of clients) {
    if (client!==same) need(!client.emails.some(e=>staff.has(e)),
      'A login or alert recipient belongs to another dashboard.');
  }
  for (const [id,current] of Object.entries(routes)) {
    need(object(current),'Review malformed alert routes before proceeding.');
    const to=current.email_to ?? [];
    const recipients=Array.isArray(to) ? to : [to];
    need(recipients.every(mailbox),
      'Review invalid alert recipients before proceeding.');
    if (!same?.voice.some(v=>v.id===id)) need(!recipients.some(e=>staff.has(email(e))),
      'A login or alert recipient is used by a different staff route.');
  }
  if (!same) entries.push(dashboard);
  if (Object.hasOwn(routes,agent)) return 'unchanged'; // Exact assignment checked by planConnection.
  routes[agent]=route;
  return same ? 'add alert route' : 'add dashboard and alert route';
}

// Escape apostrophes and expansion characters inside the single-quoted env value.
const encode = value => JSON.stringify(value).replace(/['$\u2028\u2029]/g,
  ch=>'\\u'+ch.charCodeAt(0).toString(16).padStart(4,'0'));

async function rehearse(env,{dashboard,route}) {
  const clients=loadClients(env);
  const client=clientFor(clients,email(dashboard.emails[0]));
  need(client?.id===dashboard.id && dashboard.emails.every(e=>clientFor(clients,email(e))===client),
    'Dashboard login check failed.');
  const now=Date.now();
  const call={agent_id:dashboard.voice[0].id,call_id:randomUUID(),start_timestamp:now-1000,
    call_type:'phone_call',direction:'inbound',call_status:'ended',
    call_analysis:{custom_analysis_data:{needs_staff_followup:true,callback_confirmed:true,
      caller_name:'Connector check',callback_number:'3105550123'}}};
  const fixture={...env,PORTAL_SECRET:randomUUID(),SECRET_API_KEY_RETELL:'offline',
    RETELL_WEBHOOK_API_KEY:randomUUID(),RESEND_API_KEY:'offline',ALERT_EMAIL_FROM:'offline@example.test'};
  const rawBody=JSON.stringify({name:'email_staff_alert',call,args:{}});
  const signature=await sign(rawBody,fixture.RETELL_WEBHOOK_API_KEY);
  const notices=[];
  const result=await handleRetellWebhook({rawBody,signature,env:fixture,fetchImpl:async (url,init)=>{
    notices.push(JSON.parse(init.body).to);
    return {ok:true};
  }});
  need(result.body?.alerted && notices.length===1 && notices[0]?.length===1 && notices[0][0]===route.email_to[0],
    'Offline staff notification check failed.');
  const foreign={...call,agent_id:'agent_'+randomUUID(),call_id:randomUUID(),
    call_analysis:{custom_analysis_data:{...call.call_analysis.custom_analysis_data,callback_number:'3105550199'}}};
  const feed=await loadFeed({env:fixture,client,now,fetchImpl:async url=>({
    ok:true,json:async()=>({items:url.endsWith('/list-calls') ? [call,foreign] : [],has_more:false}),
  })});
  need(feed.items.length===1 && feed.items[0].contact?.number?.replace(/\D/g,'')==='3105550123',
    'Offline dashboard callback check failed.');
}

function save(base,id,content) {
  const out=path.join(base,'out');
  if (!stat(out)) fs.mkdirSync(out,{mode:0o700});
  need(stat(out)?.isDirectory(),'Expected an ordinary output folder without links.');
  const file=path.join(out,id+'.env.local');
  const previous=stat(file);
  if (previous) {
    need(previous.isFile() && previous.nlink===1 && previous.size===Buffer.byteLength(content) &&
      fs.readFileSync(file,'utf8')===content,
      'Different or unsafe output exists. Review and retire it privately before exporting a fresh snapshot.');
    return 'identical file retained';
  }
  fs.writeFileSync(file,content,{flag:'wx',mode:0o600});
  return 'saved templates/out/<id>.env.local';
}

export async function connect(args,{base=root,env=process.env}={}) {
  const [target,flag,agent,...flags]=args;
  need(target?.endsWith('.json') && flag==='--agent' && agent && !agent.startsWith('-') &&
    new Set(flags).size===flags.length && flags.every(f=>['--snapshot','--write','--dry-run'].includes(f)) &&
    !(flags.includes('--write') && flags.includes('--dry-run')),usage);
  const current=registry(flags.includes('--snapshot') ? snapshot(base) : env);
  const plan=await planConnection(target,agent,{base,env:current.env});
  const action=merge(current,plan);
  const contents="PORTAL_CLIENTS='"+encode(current.entries)+"'\nALERT_ROUTES='"+encode(current.routes)+"'\n";
  const merged=registry({...current.env,...parse(contents)});
  need(JSON.stringify(merged.entries)===JSON.stringify(current.entries) &&
    JSON.stringify(merged.routes)===JSON.stringify(current.routes),'Export failed the round-trip check.');
  await rehearse(merged.env,plan);
  const output=flags.includes('--write') ? save(base,plan.dashboard.id,contents) : 'dry run, no files written';
  return {action,output};
}

if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const {action,output}=await connect(process.argv.slice(2));
    console.log('Offline signed alert and dashboard checks passed | '+action+' | '+output);
    console.log('No live changes. Review both settings together and verify delivery before cutover. See templates/README.md.');
  } catch (error) {
    console.error(error.onboarding ? error.message : 'Could not connect safely. Check inputs and file permissions.');
    console.error('Disregard previous output until the checks pass.');
    process.exitCode=1;
  }
}
