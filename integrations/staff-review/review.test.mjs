import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {sign} from 'retell-sdk'
import {handleRetellWebhook,sqliteInbox} from './retellAlert.mjs'
const env={RETELL_WEBHOOK_API_KEY:'fake_key',DESK_HASH_KEY:'test',DESK_AGENTS:'agent_a'}
const fields={needs_staff_followup:true,caller_name:'PRIVATE',service:'PRIVATE',callback_number:'PRIVATE'}
const call={call_id:'call_one',agent_id:'agent_a',transcript:'PRIVATE',call_analysis:{custom_analysis_data:fields}}
const db=new DatabaseSync(':memory:')
const inbox=sqliteInbox(db)
async function run(p,opts={}){
 const rawBody=JSON.stringify(p)
 return handleRetellWebhook({rawBody,signature:await sign(rawBody,env.RETELL_WEBHOOK_API_KEY),env,inbox,...opts})
}
test('three shapes converge on one atomic record, no free text',async()=>{
 const results=await Promise.all([run({event:'call_analyzed',call}),run({call,args:fields}),run({...fields,agent_id:'agent_a',call_id:'call_one'})])
 assert.equal(results.filter(x=>x.body.result==='queued').length,1)
 const rows=db.prepare('select * from staff_review').all()
 assert.equal(rows.length,1)
 assert.doesNotMatch(JSON.stringify(rows),/PRIVATE|call_one|agent_a/)
})
test('missing identifier cannot trigger an alert',async()=>assert.equal((await run({...fields,agent_id:'agent_a'})).status,422))
test('wrong route never acknowledged as success',async()=>assert.equal((await run({call:{...call,agent_id:'agent_b'}})).status,503))
test('invalid signature',async()=>assert.equal((await run({call},{signature:'no'})).status,401))
test('storage failure',async()=>assert.equal((await run({call},{inbox:{insertOnce:()=>{throw Error()}}})).status,503))
test('refusal does not request callback',async()=>assert.equal((await run({call_id:'call_two',agent_id:'agent_a',needs_staff_followup:false})).status,204))
test('missing extraction means review only',async()=>{
 await run({call_id:'call_missing',agent_id:'agent_a'})
 assert.equal(db.prepare("select count(*) n from staff_review where reason='review'").get().n,1)
})
test('missing storage disables delivery',async()=>assert.equal((await run({call},{inbox:null})).status,503))
test('other events ignored',async()=>assert.equal((await run({event:'call_started',call})).status,204))