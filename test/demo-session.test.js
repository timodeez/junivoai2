import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as tick} from 'node:timers/promises';
import {beginDemo,microphoneAvailable} from '../src/hooks/demoSession.js';

function demo(overrides={}) {
  const status=[], events={}, speech=[], transcript=[];
  let stops=0, starts=0;
  class RetellWebClient {
    on(name, listener){ events[name]=listener; }
    startCall(){ starts++; }
    stopCall(){ stops++;events.call_ended(); }
  }
  const cancel=beginDemo({
    agentId:'demo', checkMic:async()=>true, loadSdk:async()=>({RetellWebClient}),
    fetchImpl:async()=>({ok:true,json:async()=>({access_token:'test'})}),
    status:s=>status.push(s),talking:v=>speech.push(v),transcript:v=>transcript.push(v),
    ...overrides,
  });
  return {cancel,status,events,speech,transcript,starts:()=>starts,stops:()=>stops};
}

test('demo drops a late token after cancel and aborts the request', async()=>{
  let resolve,signal;
  const d=demo({fetchImpl:(_,args)=>{signal=args.signal;return new Promise(r=>{resolve=r;});}});
  await tick(); d.cancel();assert.equal(signal.aborted,true);
  resolve({ok:true,json:async()=>({access_token:'test'})});
  await tick();assert.equal(d.starts(),0);assert.deepEqual(d.status,[]);
});

test('a cancelled SDK connection shuts down even if it connects late',async()=>{
  const d=demo();await tick();assert.equal(d.starts(),1);d.cancel();
  d.events.call_started();d.events.agent_start_talking();d.events.update({transcript:[{}]});
  assert.equal(d.stops(),2);assert.deepEqual(d.status,[]);
  assert.deepEqual(d.speech,[]);assert.deepEqual(d.transcript,[]);
});

test('demo connects once, then ignores late events and preserves error state',async()=>{
  const d=demo();await tick();d.events.call_started();d.events.agent_start_talking();
  d.events.update({transcript:[{content:'example'}]});d.events.error();d.events.call_ended();
  assert.deepEqual(d.status,['active','error']);assert.deepEqual(d.speech,[true,false]);
  assert.equal(d.transcript.length,1);assert.equal(d.stops(),1);
});

test('failed, missing and timed-out tokens leave the demo retryable',async()=>{
  for (const fetchImpl of [async()=>({ok:false}),async()=>({ok:true,json:async()=>({})}),async()=>new Promise(()=>{})]){
    const d=demo({fetchImpl,timeout:5});
    await new Promise(r=>setTimeout(r,20));
    assert.deepEqual(d.status,['error']);assert.equal(d.starts(),0);
  }
});

test('missing or denied mic prevents creating a demo, unknown permission uses the native prompt',async()=>{
  const mediaDevices={getUserMedia:()=>{throw Error('preflight must not capture audio');}};
  assert.equal(await microphoneAvailable({}),false);
  assert.equal(await microphoneAvailable({mediaDevices}),true);
  assert.equal(await microphoneAvailable({mediaDevices,permissions:{query:async()=>{throw Error('unsupported');}}}),true);
  let requests=0;
  const d=demo({
    checkMic:()=>microphoneAvailable({mediaDevices,permissions:{query:async()=>({state:'denied'})}}),
    fetchImpl:()=>requests++,
  });
  await tick();
  assert.deepEqual(d.status,['blocked']);assert.equal(requests,0);
});

test('cancelling during the microphone check does not start the SDK',async()=>{
  let release,starts=0;
  const d=demo({checkMic:()=>new Promise(r=>{release=r;}),loadSdk:()=>starts++});
  d.cancel();release(true);await tick();
  assert.equal(starts,0);assert.deepEqual(d.status,[]);
});

test('malformed transcript values are ignored and only the latest four lines remain',async()=>{
  const d=demo();await tick();d.events.call_started();
  d.events.update({transcript:[null,{content:{}},...Array.from({length:6},(_,n)=>({content:String(n)}))]});
  assert.deepEqual(d.transcript[0].map(i=>i.content),['2','3','4','5']);
  d.cancel();
});
test('unavailable and exhausted demos offer a free fallback without starting audio', async () => {
  for (const [status,expected] of [[429,'limit'],[503,'paused']]) {
    const d = demo({fetchImpl: async () => ({ok:false,status})});
    await tick();
    assert.deepEqual(d.status, [expected]);
    assert.equal(d.starts(), 0);
  }
});
