// Local-only client onboarding. See templates/README.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAgent } from './core/engine.mjs';
import { buildTests } from './core/tests.mjs';
import { costPerMinute, PRICES } from './core/cost.mjs';
import { clientProblems, forCallers, safeId, starter } from './core/clientInput.mjs';
import { loadClients } from '../api/_lib/clients.js';
import { DEMO_AGENTS } from '../api/_lib/demoCall.js';
import { checkFlow } from '../scripts/retell-graph-check.mjs';

const root = fileURLToPath(new URL('./', import.meta.url));
const industries = fs.readdirSync(path.join(root,'industries')).filter(f=>f.endsWith('.mjs')).map(f=>f.slice(0,-4));
const json = data => JSON.stringify(data,null,2)+'\n';
const stat = p => fs.lstatSync(p,{throwIfNoEntry:false});

function need(ok,message) {
  if (!ok) throw Object.assign(new Error(message),{onboarding:true});
}

function options(args) {
  const targets = [];
  let web = false, all = false, agent;
  for (let i=0;i<args.length;i++) {
    const arg = args[i];
    if (arg==='--web' && !web) web=true;
    else if (arg==='--all' && !all) all=true;
    else if (arg==='--agent' && agent===undefined) {
      agent=args[++i];
      need(agent && !agent.startsWith('-'),'Provide an ID after --agent.');
    } else {
      need(!arg.startsWith('-'),'Unknown or duplicate option.');
      targets.push(arg);
    }
  }
  need(all ? !targets.length : targets.length,'Use an industry, businesses/<id>.json or --all.');
  if (agent!==undefined) need(!all && !web && targets.length===1 && targets[0].endsWith('.json'),
    'Use --agent with one private file and no --web.');
  return {targets:all?industries:targets,web,agent};
}

function readBusiness(base,target) {
  const match = /^businesses[\\/]([a-z0-9-]+)\.json$/.exec(target);
  need(match && safeId(match[1]),'Use businesses/<id>.json with a unique lowercase business ID.');
  const folder = path.join(base,'businesses');
  const input = path.join(folder,match[1]+'.json');
  need(stat(folder)?.isDirectory() && stat(input)?.isFile() && stat(input).size<256000,'Expected a small private business file, without symlinks.');
  let data;
  try { data=JSON.parse(fs.readFileSync(input,'utf8').replace(/^\uFEFF/,'')); }
  catch { need(false,'The business file could not be read as JSON.'); }
  need(data?.id===match[1],'The business ID must match the private filename.');
  return data;
}

function intake(pack) {
  return [
    '# '+pack.name+' intake checklist', '',
    '## Business facts',
    '- [ ] Permanent ID, approved spoken business name, service area and time zone',
    '- [ ] All seven days of hours, holiday exceptions and after-hours coverage',
    '- [ ] Address in written and spoken form, or both blank for a mobile business',
    '- [ ] Public number, website and how to say the website',
    '- [ ] Services, approved prices, restrictions, cancellation policy and FAQs',
    '- [ ] Verified alert email and individual dashboard logins',
    '- [ ] Callback consent and number confirmation procedure',
    '- [ ] If enabled, verify booking URL, texting line and opt-out handling',
    '- [ ] If enabled, check staffed transfer hours and verify no route loops back to the AI',
    '', '## Industry questions',
    'The receptionist can repeat caller facts. Use approved wording in 320 characters or fewer. Keep staff contacts and internal notes out of caller facts.',
    'Private review answers stay out of the agent. Configure verified routes separately.',
    '',
    ...pack.businessQuestions.map(q => '- [ ] **'+(forCallers(pack,q) ? 'Caller fact' : 'Private review')+'** '+q.question+
      (q.required ? ' **Required**' : '')+' ('+q.key+')\n  Example — '+q.example),
    '', '## Review with the business',
    ...pack.emergencies.map(e => '- [ ] When '+e.when+' — “'+e.say+'”'),
    '- [ ] Record who approved the emergency wording in emergencyWordingApprovedBy.',
    ...pack.compliance.map(c => '- [ ] '+c.rule+' ([source]('+c.source+'))'),
    '',
  ].join('\n');
}

function settings(pack,b,agentId,env) {
  const dashboard = { id:b.id, name:b.name, phone:b.phone, kind:pack.name.toLowerCase(), timezone:b.timezone,
    emails:b.logins, voice:[{id:agentId ?? 'agent_pending_import'}],
    ...(b.booking.mode==='link' ? {links:{book:b.booking.url}} : {}) };
  let existing = [], routes = {};
  try {
    if (env.PORTAL_CLIENTS) existing = JSON.parse(env.PORTAL_CLIENTS);
    if (env.ALERT_ROUTES) routes = JSON.parse(env.ALERT_ROUTES);
  } catch { need(false,'Invalid local routing JSON. Check PORTAL_CLIENTS and ALERT_ROUTES.'); }
  need(Array.isArray(existing) && routes && typeof routes==='object' && !Array.isArray(routes), 'Invalid local routing settings.');
  need(!DEMO_AGENTS.includes(agentId),'A public demo agent cannot be assigned to a client.');
  const same = existing.find(c=>c?.id===b.id);
  if (same && agentId) need(same.voice?.some(v=>v.id===agentId),'Existing business ID has another agent. Review the assignment.');
  const candidates = [...existing.filter(c=>c?.id!==b.id),dashboard];
  const checked = loadClients({...env,PORTAL_CLIENTS:JSON.stringify(candidates)});
  need(checked.length===candidates.length+1 && checked.at(-1).id===b.id,
    'Dashboard rejected the entry. Check unique logins, business IDs and agent assignments.');
  const note = [
    '# '+b.name+' • Private setup review', '',
    'No settings were applied. Verify ownership in the current deployment before enabling any routing.',
    'A review notice is never permission to call. Check the latest consent and confirmed number.', '',
  ];
  if (!agentId) return {markdown:[...note,'Import the approved agent as an unpublished draft, then rerun with --agent and its assigned ID.',''].join('\n')};
  if (Object.hasOwn(routes,agentId)) {
    const route = routes[agentId];
    need(same && route?.business===b.name && Array.isArray(route.email_to) && route.email_to.length===1 &&
      route.email_to[0]===b.alertEmail && !route.sms_to && !route.slack_webhook_url,
      'The agent already has a different or unverified staff route. Review the assignment.');
  }
  const route={business:b.name,email_to:[b.alertEmail]};
  const markdown=[...note,'## PORTAL_CLIENTS entry','~~~json',json(dashboard).trimEnd(),'~~~','',
    '## ALERT_ROUTES entry','~~~json',json({[agentId]:route}).trimEnd(),'~~~','',
    'Review both entries with docs/client-isolation.md. Preserve other clients in both lists.',''].join('\n');
  return {markdown,dashboard,route};
}

// Validate the entire batch in memory before creating output.
async function plan(base,target,web,agentId,env) {
  const input = target.endsWith('.json') ? readBusiness(base,target) : null;
  const id = input?.industry ?? target;
  need(industries.includes(id),'Unknown industry. Choose from '+industries.join(', ')+'.');
  const pack = (await import('./industries/'+id+'.mjs')).default;
  const real = Boolean(input && !web);
  const b = real ? {booking:{mode:'callback'},transfer:null,...input} : {...pack.demoBusiness,demo:true};
  if (real) {
    const problems=clientProblems(b,pack,industries,agentId);
    need(!problems.length,'Verify these fields before building — '+problems.join(', '));
  }
  const folder = real ? b.id : id+(web?'-web':'');
  need(safeId(folder),'Unsafe output folder.');
  const agent = buildAgent(pack,b,{web});
  const errors = checkFlow(id,agent.conversationFlow,{agent}).errors;
  need(!errors.length && !/undefined|\[object Object\]/.test(json(agent)),'Agent validation failed. Review the required facts and flow.');
  if (!real) need(!agent.post_session_tools?.length && !agent.webhook_url &&
    !agent.conversationFlow.nodes.some(n=>['sms','transfer_call'].includes(n.type)), 'Demo contains a live route.');
  const config=real ? settings(pack,b,agentId,env) : null;
  const files = {
    'agent.json':json(agent), 'tests.json':json(buildTests(pack,b)),
    'rulebook.md':agent.conversationFlow.global_prompt+'\n', 'intake.md':intake(pack),
    ...(real ? {'settings.md':config.markdown} : {'starter.json':json(starter(pack))}),
  };
  return {folder,files,cost:costPerMinute(agent),real,config};
}

// Share the exact intake, flow and routing checks with the offline connector.
export async function planConnection(target,agentId,{base=root,env=process.env}={}) {
  need(target?.endsWith('.json') && agentId && !/^agent_pending_import$/i.test(agentId),
    'Provide one private business file and the assigned Retell agent ID.');
  const {config}=await plan(base,target,false,agentId,env);
  return {dashboard:config.dashboard,route:config.route};
}

function writeLocal(base,plans) {
  const out=path.join(base,'out');
  const folders=new Set(plans.map(p=>p.folder));
  need(folders.size===plans.length,'The request would write the same output twice.');
  const directoryOrMissing = p => { const info=stat(p); return !info || info.isDirectory(); };
  need(directoryOrMissing(out) && [...folders].every(f=>directoryOrMissing(path.join(out,f))),
    'Output must contain only ordinary directories, without symlinks.');
  if (!stat(out)) fs.mkdirSync(out,{mode:0o700});
  for (const {folder,files} of plans) {
    const final=path.join(out,folder);
    const stage=fs.mkdtempSync(path.join(out,'.stage-'));
    for (const [file,content] of Object.entries(files)) fs.writeFileSync(path.join(stage,file),content,{flag:'wx',mode:0o600});
    // Isolate the previous set, including local notes, outside the active folder.
    const previous=stat(final) && path.join(fs.mkdtempSync(path.join(out,'.previous-')),folder);
    if (previous) fs.renameSync(final,previous);
    try { fs.renameSync(stage,final); }
    catch (error) {
      if (previous && !stat(final)) fs.renameSync(previous,final);
      throw error;
    }
  }
}

export async function build(args,{base=root,env=process.env}={}) {
  const {targets,web,agent}=options(args);
  const plans=[];
  for (const target of targets) plans.push(await plan(base,target,web,agent,env));
  writeLocal(base,plans);
  return plans.map(p=>({folder:p.folder,cost:p.cost,real:p.real}));
}

if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    for (const {folder,cost,real} of await build(process.argv.slice(2))) {
      console.log((real?'Private draft':'Practice '+folder)+' | estimated USD '+cost.web+'/min web or '+cost.total+'/min US phone (rates checked '+PRICES.checked+')');
    }
  } catch (error) {
    console.error(error.onboarding ? error.message : 'Could not build safely. Check input, storage and file permissions.');
    console.error('Disregard previous output until a new build succeeds.');
    process.exitCode=1;
  }
}
