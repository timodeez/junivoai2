// Build a minimal review task. No patient contact, delivery, or free text.
import {verify} from 'retell-sdk'
import {createHmac} from 'node:crypto'
const flag = x=>x===true||x==='true'?true:x===false||x==='false'?false:null
const valid=(x,re)=>typeof x==='string' && re.test(x)
export async function handleRetellWebhook({rawBody,signature,env=process.env,inbox}){
  const reply=(status,result)=>({status,body:result?{result}:null})
  const key=env.RETELL_WEBHOOK_API_KEY
  if(!key||!env.DESK_HASH_KEY||!inbox)return reply(503,'unconfigured')
  if(typeof rawBody!=='string'||Buffer.byteLength(rawBody)>2097152)return reply(413,'size')
  try{if(!signature||!await verify(rawBody,key,signature))return reply(401,'signature')}
  catch{return reply(401,'signature')}
  let p
  try{p=JSON.parse(rawBody)}catch{return reply(400,'json')}
  if(!p||typeof p!=='object'||Array.isArray(p))return reply(400,'shape')
  if('event' in p && p.event!=='call_analyzed')return reply(204)
  const call=p.call??p
  if(!valid(call.call_id,/^call_[A-Za-z0-9_-]{1,100}$/)||!valid(call.agent_id,/^agent_[A-Za-z0-9_-]{1,100}$/))return reply(422,'missing identifiers')
  if(!env.DESK_AGENTS?.split(',').map(x=>x.trim()).includes(call.agent_id))return reply(503,'unrouted')
  const analysis=call.call_analysis||{}
  const d=analysis.custom_analysis_data||p.args||(!p.call?p:{})
  const requested=flag(d.needs_staff_followup)
  const reason=requested===true?'check_request':requested===null||analysis.call_successful===false||['urgent','high','emergency'].includes(d.urgency)?'review':null
  if(!reason)return reply(204)
  const id=createHmac('sha256',env.DESK_HASH_KEY).update(call.call_id).digest('hex')
  try{
    const created=await inbox.insertOnce(id,reason)
    if(typeof created!=='boolean')throw Error()
    return reply(200,created?'queued':'duplicate')
  }catch{return reply(503,'storage failure')}
}
// For a persistent single host running Node 22.13+. Never use ephemeral function storage.
export function sqliteInbox(db){
  db.exec('CREATE TABLE IF NOT EXISTS staff_review (id TEXT PRIMARY KEY,reason TEXT NOT NULL,created INTEGER NOT NULL,status TEXT DEFAULT \'New\')')
  const stmt=db.prepare('INSERT INTO staff_review (id,reason,created) VALUES (?,?,?) ON CONFLICT(id) DO NOTHING')
  return {insertOnce:(id,reason)=>stmt.run(id,reason,Date.now()).changes===1}
}