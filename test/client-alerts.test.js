import test from 'node:test';
import assert from 'node:assert/strict';
import { sign } from 'retell-sdk';
import { handleRetellWebhook, extractAlertFields, _resetSeen } from '../api/_lib/retellAlert.js';
import { handleSmsHandoff } from '../api/_lib/smsHandoff.js';
import { loadClients } from '../api/_lib/clients.js';
import { loadFeed } from '../api/_lib/portalFeed.js';

// A shared Retell workspace, signed synthetic events and simulated deliveries.
function fixture() {
  _resetSeen();
  const directory=['west','east'].map(id=>({
    id, name:'Example '+id, emails:[id+'@example.test'],
    voice:[{id:'agent_voice_'+id}], sms:'agent_sms_'+id,
  }));
  const env={
    PORTAL_CLIENTS:JSON.stringify(directory), PORTAL_SECRET:'a'.repeat(64),
    PORTAL_VOICE_IDS:'agent_primary', PORTAL_SMS_ID:'agent_primary_sms',
    RETELL_WEBHOOK_API_KEY:'sign-test', SECRET_API_KEY_RETELL:'read-test',
    RESEND_API_KEY:'mail-test', ALERT_EMAIL_FROM:'alerts@example.test',
    ALERT_ROUTES:JSON.stringify({
      default:{email_to:['default@example.test']}, agent_primary:{email_to:['primary@example.test']},
      agent_voice_west:{email_to:['west@example.test']}, agent_voice_east:{email_to:['east@example.test']},
      agent_retired:{email_to:['retired@example.test']},
    }),
  };
  const mail=[];
  async function deliver(payload,handler=handleRetellWebhook,key=env.RETELL_WEBHOOK_API_KEY,fetchImpl) {
    const rawBody=JSON.stringify(payload);
    return handler({rawBody,signature:await sign(rawBody,key),env,fetchImpl:fetchImpl ?? (async(url,init)=>{
      assert.equal(url,'https://api.resend.com/emails');
      mail.push({...JSON.parse(init.body),key:init.headers['Idempotency-Key']});
      return {ok:true,status:200};
    })});
  }
  return {env,deliver,mail};
}

const voice = id=>({event:'call_analyzed',call:{
  call_id:'same-call-id',agent_id:'agent_voice_'+id,call_type:'phone_call',direction:'inbound',
  transcript:'Private conversation',from_number:'+15555550120',
  call_analysis:{custom_analysis_data:{needs_staff_followup:true,urgency:'normal'}},
}});
const sms = id=>({name:'request_staff_followup',args:{consent:true,method:'text'},chat:{
  chat_id:'same-chat-id',agent_id:'agent_sms_'+id,chat_type:'sms_chat',chat_status:'ongoing',direction:'inbound',
  message_with_tool_calls:[{role:'user',content:'TEXT',created_timestamp:Date.now()}],
}});

test('shared call IDs generate independent private notices, including concurrent post-call tool deliveries', async()=>{
  const {deliver,mail}=fixture();
  const post={name:'email_staff_alert',call:voice('east').call,args:{needs_staff_followup:true}};
  const results=await Promise.all([deliver(voice('west')),deliver(post)]);
  assert.ok(results.every(r=>r.body.alerted));
  assert.deepEqual(mail.flatMap(r=>r.to).sort(),['east@example.test','west@example.test']);
  assert.equal(new Set(mail.map(m=>m.key)).size,2);
  assert.doesNotMatch(JSON.stringify(mail),/Private conversation|15555550120|same-call-id/);
  assert.equal((await deliver(voice('east'))).body.duplicate,true);
  const urgent=voice('east');
  urgent.call.call_analysis.custom_analysis_data.urgency='high';
  assert.equal((await deliver(urgent)).body.alerted,true);
  assert.equal((await deliver(urgent)).body.duplicate,true);
  assert.equal(mail.length,3);
  assert.deepEqual(mail.at(-1).to,['east@example.test']);
});

test('voice notices reject inactive, conflicting, missing or incorrectly signed agent identities',async()=>{
  const {deliver,mail}=fixture();
  const missing=voice('west');
  delete missing.call.agent_id;
  missing.args={agent_id:'agent_voice_west'};
  assert.equal((await deliver(voice('west'),handleRetellWebhook,'incorrect')).status,401);
  for (const payload of [
    missing,voice('unknown'),{...voice('west'),agent_id:'agent_voice_east'},
    {...voice('west'),chat:sms('east').chat},
    {call_id:'flat',agent_id:'agent_voice_west',needs_staff_followup:true},
    ...[{agent_id:'agent_sms_west'},{agent_id:'agent_retired'},{direction:undefined},
      {call_id:undefined},{agent_id:'agent_voice_west '}].map(p=>({...voice('west'),call:{...voice('west').call,...p}})),
  ]) assert.equal((await deliver(payload)).status,400);
  for (const patch of [{metadata:{is_demo:true}},{call_type:'web_call'},{direction:'outbound'}]) {
    assert.equal((await deliver({...voice('west'),call:{...voice('west').call,...patch}})).status,204);
  }
  assert.equal(mail.length,0);
});

test('SMS events route only to the matched business, never the primary or default route',async()=>{
  const {deliver,mail}=fixture();
  assert.equal((await deliver(sms('east'),handleSmsHandoff,'incorrect')).status,401);
  const missing=sms('west');
  delete missing.chat.agent_id;
  missing.args.agent_id='agent_sms_west';
  assert.equal((await deliver(missing,handleSmsHandoff)).body.accepted,false);
  for (const id of ['west','east']) {
    const res=await deliver(sms(id),handleSmsHandoff);
    assert.equal(res.body.accepted,true);
    assert.deepEqual(mail.at(-1).to,[id+'@example.test']);
  }
  assert.equal(mail.length,2);
  assert.equal(new Set(mail.map(m=>m.key)).size,2);
});

test('an incomplete SMS rejects another client’s agent in the provider response',async()=>{
  const {deliver}=fixture();
  const lookups=[];
  const minimal={...sms('east'),chat:{agent_id:'agent_sms_east',chat_id:'same-chat-id'}};
  const res=await deliver(minimal,handleSmsHandoff,undefined,async(url)=>{
    lookups.push(url);
    return {ok:true,json:async()=>sms('west').chat};
  });
  assert.deepEqual(lookups,['https://api.retellai.com/get-chat/same-chat-id']);
  assert.equal(res.body.accepted,false);
});

test('callback numbers require current consent, explicit confirmation and one complete US number',async()=>{
  const {env}=fixture();
  const client=loadClients(env)[1];
  const now=Date.now();
  const allowed={needs_staff_followup:true,callback_confirmed:true,callback_number:'6195550123',urgency:'high'};
  for (const patch of [
    {callback_confirmed:undefined},{callback_confirmed:false},{callback_confirmed:'true'},
    {needs_staff_followup:false},{consent_withdrawn:true},{do_not_call:true},{callback_consent:false},
    {callback_number:'no 6195550123'},{callback_number:'6195550123 ext 9'},{callback_number:''},
    {callback_number:['6195550123']},{callback_number:'619555012'},
  ]) {
    const row={...voice('west').call,start_timestamp:now-50,call_analysis:{custom_analysis_data:{
      ...allowed,...patch,caller_name:'Name 6195550123',service:'Call 619 555 0123',preferred_times:'(619) 555-0123',
    }}};
    const result=await loadFeed({client,env,now,fetchImpl:async url=>({
      ok:true,json:async()=>({items:url.endsWith('/list-calls')?[row]:[],has_more:false}),
    })});
    assert.equal(result.items[0].contact.number,'');
    assert.doesNotMatch(JSON.stringify(result),/619|15555550120/);
    assert.equal(extractAlertFields(row).callbackNumber,'');
  }
  assert.equal(extractAlertFields(voice('west').call,allowed).callbackNumber,'6195550123');
});
