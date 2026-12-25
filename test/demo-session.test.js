import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as tick} from 'node:timers/promises';
import {beginDemo,checkDemoAvailability,microphoneAvailable,requestDemoMicrophone} from '../src/hooks/demoSession.js';

const gateway = { call_id: 'call_demo', access_token: 'test', transport: 'gateway',
  ice_servers: [{ urls: 'stun:example.test' }] };
const speechFrame = new Float32Array([0, 0.25, -0.25]);

function demo(overrides={}) {
  const status=[], events={}, speech=[], transcript=[];
  let stops=0, starts=0, options;
  class RetellWebClient {
    on(name, listener){ events[name]=listener; }
    startCall(config){ starts++; options = config; }
    async startAudioPlayback(){}
    stopCall(){ stops++;events.call_ended(); }
  }
  const cancel=beginDemo({
    agentId:'demo', checkLimits:async()=>'ready', checkMic:async()=>true, loadSdk:async()=>({RetellWebClient,RetellClient:class {}}),
    fetchImpl:async()=>({ok:true,json:async()=>gateway}),
    status:s=>status.push(s),talking:v=>speech.push(v),transcript:v=>transcript.push(v),
    ...overrides,
  });
  return {cancel,status,events,speech,transcript,starts:()=>starts,stops:()=>stops,options:()=>options};
}

test('demo drops a late token after cancel and aborts the request', async()=>{
  let resolve,signal;
  const d=demo({fetchImpl:(_,args)=>{signal=args.signal;return new Promise(r=>{resolve=r;});}});
  await tick(); d.cancel();assert.equal(signal.aborted,true);
  resolve({ok:true,json:async()=>gateway});
  await tick();assert.equal(d.starts(),0);assert.deepEqual(d.status,[]);
});

test('a cancelled SDK connection shuts down even if it connects late',async()=>{
  const d=demo();await tick();assert.equal(d.starts(),1);d.cancel();
  d.events.call_started();d.events.call_ready();d.events.audio(speechFrame);d.events.update({transcript:[{}]});
  assert.equal(d.stops(),2);assert.deepEqual(d.status,[]);
  assert.deepEqual(d.speech,[]);assert.deepEqual(d.transcript,[]);
});

test('demo connects once, then ignores late events and preserves error state',async()=>{
  const d=demo();await tick();d.events.call_started();assert.deepEqual(d.status,[]);
  d.events.call_ready();d.events.call_ready();d.events.audio(speechFrame);
  d.events.update({transcript:[{role:'agent',content:'example'}]});d.events.error();d.events.call_ended();
  assert.deepEqual(d.status,['active','error']);assert.deepEqual(d.speech,[true,false]);
  assert.equal(d.transcript.length,1);assert.equal(d.stops(),1);
  assert.deepEqual(d.options(), { callId: 'call_demo', accessToken: 'test', transport: 'gateway',
    iceServers: gateway.ice_servers, emitRawAudioSamples: true });
});

test('failed, missing and timed-out tokens leave the demo retryable',async()=>{
  for (const fetchImpl of [async()=>({ok:false}),async()=>({ok:true,json:async()=>({access_token:'v2'})}),async()=>new Promise(()=>{})]){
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
  await tick();d.cancel();release(true);await tick();
  assert.equal(starts,0);assert.deepEqual(d.status,[]);
});

test('cancelling during the limit check never opens the microphone prompt',async()=>{
  let release,prompts=0;
  const d=demo({checkLimits:()=>new Promise(r=>{release=r;}),checkMic:async()=>{prompts++;return true;}});
  await tick();d.cancel();release('ready');await tick();
  assert.equal(prompts,0);assert.equal(d.starts(),0);assert.deepEqual(d.status,[]);
});

test('malformed transcript values are ignored and only the latest four lines remain',async()=>{
  const d=demo();await tick();d.events.call_started();
  d.events.update({transcript:[null,{content:{}},...Array.from({length:6},(_,n)=>({role:'agent',content:String(n)})),
    {role:'tool',content:'private'}]});
  assert.deepEqual(d.transcript[0].map(i=>i.content),['2','3','4','5']);
  d.cancel();
});
test('unavailable and exhausted demos offer a free fallback without starting audio', async () => {
  for (const [status,expected] of [[429,'limit'],[503,'paused'],[403,'paused']]) {
    const d = demo({fetchImpl: async () => ({ok:false,status})});
    await tick();
    assert.deepEqual(d.status, [expected]);
    assert.equal(d.starts(), 0);
  }
});

test('passive checks only request availability and distinguish unavailable from unverified', async () => {
  for (const [code, body, expected] of [[200, { available: true }, 'ready'], [200, gateway, 'error'],
    [403, {}, 'paused'], [503, {}, 'paused'], [429, {}, 'limit'], [502, {}, 'error']]) {
    let sent;
    const result = await checkDemoAvailability('demo', { fetchImpl: async (url, init) => {
      sent = { url, method: init.method, request: JSON.parse(init.body) };
      return Response.json(body, { status: code });
    } });
    assert.deepEqual(sent, { url: '/api/create-web-call', method: 'POST', request: { agent_id: 'demo', check_only: true } });
    assert.equal(result, expected);
  }
  let asked;
  await checkDemoAvailability('demo', { limits: true, fetchImpl: async (url, init) => {
    asked = JSON.parse(init.body);
    return Response.json({ available: true });
  } });
  assert.deepEqual(asked, { agent_id: 'demo', check_only: 'limits' });
  const canceled = new AbortController();
  const pending = checkDemoAvailability('demo', { signal: canceled.signal, fetchImpl: (_, { signal }) =>
    new Promise((_, reject) => signal.addEventListener('abort', () => reject(Error('cancelled')))) });
  canceled.abort();
  assert.equal(await pending, 'error');
});

test('a used-up or paused demo stops before the mic prompt and before requesting a call', async () => {
  for (const [code, expected] of [[429, 'limit'], [503, 'paused'], [502, 'error']]) {
    const sent = [];
    let prompts = 0;
    const d = demo({ checkLimits: undefined, checkMic: async () => { prompts++; return true; },
      fetchImpl: async (_, init) => { sent.push(JSON.parse(init.body)); return Response.json({}, { status: code }); } });
    for (let i = 0; i < 5; i++) await tick();
    assert.deepEqual(d.status, [expected]);
    assert.deepEqual(sent, [{ agent_id: 'demo', check_only: 'limits' }]);
    assert.equal(prompts, 0);
    assert.equal(d.starts(), 0);
  }
});

test('denying the initial mic prompt or cancelling while it is open never requests a reservation', async () => {
  let requests = 0, stops = 0, grant;
  const check = getUserMedia => demo({
    checkMic: signal => requestDemoMicrophone({ mediaDevices: { getUserMedia } }, signal),
    fetchImpl: () => { requests++; },
  });
  const denied = check(async () => { throw Error('permission denied'); });
  await tick();
  assert.deepEqual(denied.status, ['blocked']);
  const pending = check(() => new Promise(resolve => { grant = resolve; }));
  await tick();
  pending.cancel();
  const track = { readyState: 'live', stop: () => { stops++; } };
  grant({ getTracks: () => [track], getAudioTracks: () => [track] });
  await tick();
  assert.equal(stops, 1);
  assert.equal(requests, 0);
  assert.deepEqual(pending.status, []);
});

test('the mic probe releases all tracks before the single start request', async () => {
  const actions = [];
  const track = { readyState: 'live', stop: () => actions.push('release') };
  const browser = { mediaDevices: { getUserMedia: async constraints => {
    actions.push(constraints);
    return { getAudioTracks: () => [track], getTracks: () => [track] };
  } } };
  const d = demo({
    checkMic: signal => requestDemoMicrophone(browser, signal),
    fetchImpl: async (_, init) => { actions.push(JSON.parse(init.body)); return Response.json(gateway); },
  });
  await tick();
  assert.deepEqual(actions, [{ audio: true }, 'release', { agent_id: 'demo' }]);
  assert.equal(d.starts(), 1);
  d.cancel();
});

test('signaling without a remote track times out and a stale v2 SDK never requests a token', async () => {
  const d = demo({ timeout: 8 });
  await tick();
  d.events.call_started();
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual(d.status, ['error']);
  assert.equal(d.stops(), 1);
  let requests = 0;
  const stale = demo({ loadSdk: async () => ({ RetellWebClient: class {} }), fetchImpl: () => { requests++; } });
  await tick();
  assert.equal(requests, 0);
  assert.deepEqual(stale.status, ['paused']);
});

test('a playback retry reuses the active gateway connection and never reopens a stopped call', async () => {
  let starts = 0, retries = 0;
  const events = {}, blocked = [];
  class RetellWebClient {
    on(name, callback) { events[name] = callback; }
    startCall() { starts++; events.call_started(); events.call_ready(); }
    async startAudioPlayback() { if (++retries === 1) throw Error('Blocked'); }
    stopCall() { throw Error('Already closed'); }
  }
  const d = demo({ loadSdk: async () => ({ RetellWebClient, RetellClient: class {} }),
    audioBlocked: value => blocked.push(value) });
  await tick();
  assert.deepEqual(blocked, [true]);
  await d.cancel.resumeAudio();
  assert.deepEqual(blocked, [true, false]);
  events.audio(speechFrame);
  events.audio(speechFrame);
  for (let i = 0; i < 8; i++) events.audio(new Float32Array([0]));
  assert.deepEqual(d.speech, [true, false]);
  events.call_ended();
  await d.cancel.resumeAudio();
  assert.deepEqual(d.status, ['active', 'ended']);
  assert.equal(starts, 1);
  assert.equal(retries, 2);
});

test('a missing gateway hangup releases the browser connection after one minute', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const d = demo();
  await tick();
  d.events.call_started();
  d.events.call_ready();
  t.mock.timers.tick(59999);
  assert.equal(d.stops(), 0);
  t.mock.timers.tick(1);
  assert.equal(d.stops(), 1);
  assert.deepEqual(d.status, ['active', 'ended']);
});

test('the receive-only greeting makes one ordinary reservation, never checks the mic and stops after 12 active seconds', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const requests = [], results = [];
  let micChecks = 0;
  const d = demo({
    greetingOnly: true, greetingResult: value => results.push(value),
    checkMic: () => { micChecks++; return false; },
    fetchImpl: async (url, init) => {
      requests.push([url, init.method, JSON.parse(init.body)]);
      return Response.json(gateway);
    },
  });
  await tick();
  assert.equal(micChecks, 0);
  assert.deepEqual(requests, [['/api/create-web-call', 'POST', { agent_id: 'demo' }]]);
  assert.equal(d.options().listener, true);
  assert.equal(d.options().emitRawAudioSamples, true);
  d.events.call_started();
  t.mock.timers.tick(4000);
  assert.deepEqual(d.status, []);
  d.events.call_ready();
  await tick();
  assert.deepEqual(d.status, ['active']);
  d.events.audio(new Float32Array([0, -0.001]));
  d.events.audio(new Float32Array([0]));
  t.mock.timers.tick(11999);
  assert.equal(d.stops(), 0);
  assert.deepEqual(results, []);
  t.mock.timers.tick(1);
  assert.equal(d.stops(), 1);
  assert.deepEqual(d.status, ['active', 'ended']);
  assert.deepEqual(results, ['heard']);
});

test('a silent gateway, cancellation, failures and denied quota never claim the greeting played', async () => {
  for (const mode of ['silent', 'cancel', 'error', 'limit']) {
    const results = [];
    const d = demo({
      greetingOnly: true, greetingResult: value => results.push(value),
      fetchImpl: async () => Response.json(gateway, { status: mode === 'limit' ? 429 : 200 }),
    });
    await tick();
    if (mode === 'limit') {
      assert.equal(d.starts(), 0);
      assert.deepEqual(d.status, ['limit']);
    } else {
      d.events.call_ready();
      await tick();
      d.events.audio(new Float32Array([0, NaN]));
      if (mode === 'cancel') d.cancel();
      if (mode === 'error') d.events.error();
      d.events.call_ended();
      d.events.audio(speechFrame);
    }
    assert.deepEqual(results, mode === 'silent' ? ['silent'] : []);
  }
});
