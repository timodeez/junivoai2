import test from 'node:test';
import assert from 'node:assert/strict';
import { makePortal } from '../api/portal.js';

const EMAIL = 'operator@example.test';
const CHALLENGE = '__Host-jv-challenge';
const SESSION = '__Host-jv-session';
const MINUTE = 60000;
const manual = { type: 'manual', channel: 'Instagram', lang: 'EN', campaign: 'SP01',
  stage: 'New', revenue: 0, resolved: false };

function fixture(overrides = {}, withStore = true, draftProvider) {
  let clock = Date.UTC(2026, 9, 8, 18);
  let feedCount = 0;
  let failMail = false;
  const env = {
    VERCEL: '1', VERCEL_ENV: 'production', PORTAL_SECRET: 'c'.repeat(64), PORTAL_EMAILS: EMAIL,
    ALERT_EMAIL_FROM: 'signin@example.test', RESEND_API_KEY: 'unit-test-only',
    PORTAL_MANYCHAT_ID: 'fixture', PORTAL_META_ID: 'fixture', PORTAL_RETELL_ORG: 'fixture', ...overrides,
  };
  const rows = new Map();
  const mail = [];
  const store = {
    async read(path) { return structuredClone(rows.get(path) ?? { data: null, etag: null }); },
    async write(path, data, etag) {
      const current = rows.get(path);
      if ((current?.etag ?? null) !== etag) throw Object.assign(new Error(), { code: 'conflict' });
      rows.set(path, { data: structuredClone(data), etag: (etag ?? 0) + 1 });
    },
  };
  const fetchImpl = async (url, init) => {
    if (url === 'https://api.openai.com/v1/responses' && draftProvider) return draftProvider(init);
    if (url !== 'https://api.resend.com/emails' || init.method !== 'POST' || init.redirect !== 'error'
        || init.headers.Authorization !== 'Bearer ' + env.RESEND_API_KEY) throw new Error();
    if (failMail) throw new Error('private-provider-detail');
    const body = JSON.parse(init.body);
    const code = body.text.match(/\b\d{8}\b/)?.[0];
    if (!code || body.to.length !== 1 || body.to[0] !== EMAIL) throw new Error();
    mail.push(code);
    return { ok: true };
  };
  const feed = async () => {
    feedCount++;
    return { items: [], sources: { Call: { ok: true, partial: false }, SMS: { ok: false, partial: false } } };
  };
  const handler = makePortal({ env, now: () => clock, store: withStore ? store : undefined, fetchImpl, feed });
  async function send(body, cookie = '', options = {}) {
    const req = { method: options.method || 'POST', body, headers: {
      host: 'www.junivoai.com', origin: 'https://www.junivoai.com', 'content-type': 'application/json; charset=utf-8',
      'sec-fetch-site': 'same-origin', cookie, ...options.headers,
    } };
    const res = {
      headers: {}, setHeader(k,v) { this.headers[k.toLowerCase()] = v; },
      status(n) { this.code = n; return this; }, json(data) { this.body = data; return this; },
    };
    await handler(req, res);
    assert.match(res.headers['cache-control'], /private.*no-store/);
    assert.match(res.headers['x-robots-tag'], /noindex/);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    const cookies = [res.headers['set-cookie'] ?? []].flat();
    res.cookie = name => cookies.find(v => v.startsWith(name + '='))?.split(';')[0] || '';
    res.cookies = cookies;
    return res;
  }
  async function request(cookie = '') {
    const response = await send({ action: 'request', email: '  ' + EMAIL.toUpperCase() + ' ' }, cookie);
    assert.equal(response.code, 200);
    assert.deepEqual(response.body, { ok: true });
    return { challenge: response.cookie(CHALLENGE), code: mail.at(-1), response };
  }
  const verify = (challenge, code) => send({ action: 'verify', email: EMAIL, code }, challenge);
  async function login() {
    const { challenge, code } = await request();
    const response = await verify(challenge, code);
    assert.equal(response.code, 200);
    return response.cookie(SESSION);
  }
  return { env, rows, mail, store, send, request, verify, login,
    advance(ms) { clock += ms; }, time: () => clock, feedCount: () => feedCount,
    breakMail() { failMail = true; } };
}

function checkCookie(response, name, seconds) {
  const line = response.cookies.find(value => value.startsWith(name + '='));
  assert.ok(line);
  const segments = line.split('; ');
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', 'Max-Age=' + seconds]) {
    assert.ok(segments.includes(flag));
  }
  assert.ok(!line.includes('Domain='));
  const value = segments[0].slice(name.length + 1);
  assert.ok(seconds ? /^[a-f0-9]{64}$/.test(value) : !value);
}

test('portal rejects wrong method, origin, host, content type, size and malformed body before email', async () => {
  const f = fixture();
  const request = { action: 'request', email: EMAIL };
  for (const [options, status] of [
    [{ method: 'GET' }, 405], [{ method: 'PUT' }, 405], [{ headers: { origin: '' } }, 403],
    [{ headers: { origin: 'http://www.junivoai.com' } }, 403],
    [{ headers: { origin: 'https://junivoai.com' } }, 403],
    [{ headers: { origin: 'https://example.test', host: 'example.test' } }, 403],
    [{ headers: { origin: 'http://localhost', host: 'localhost' } }, 403],
    [{ headers: { 'sec-fetch-site': 'cross-site' } }, 403],
    [{ headers: { 'content-type': 'text/plain' } }, 415],
  ]) assert.equal((await f.send(request, '', options)).code, status);
  for (const body of [null, [], 'invalid']) assert.equal((await f.send(body)).code, 400);
  assert.equal((await f.send({ ...request, extra: 'x'.repeat(49152) })).code, 413);
  assert.equal(f.mail.length, 0);
  assert.equal(f.rows.size, 0);
  assert.equal((await f.send(request, '', { headers: { host: 'junivoai.com', origin: 'https://junivoai.com' } })).code, 200);
  assert.equal(f.mail.length, 1);
});

test('portal fails closed for missing configuration, preview builds, mail errors and storage errors', async () => {
  const request = { action: 'request', email: EMAIL };
  for (const patch of [{ PORTAL_SECRET: 'short' }, { PORTAL_SECRET: 'x'.repeat(64) },
    { PORTAL_EMAILS: '' }, { RESEND_API_KEY: '' }, { ALERT_EMAIL_FROM: '' }, { VERCEL_ENV: 'preview' }]) {
    const f = fixture(patch);
    assert.equal((await f.send(request)).code, 503);
    assert.equal(f.mail.length, 0);
  }
  assert.equal((await fixture({}, false).send(request)).code, 503);
  for (const error of ['mail', 'storage']) {
    const f = fixture();
    if (error === 'mail') f.breakMail();
    else f.store.read = async () => { throw new Error('private-storage-detail'); };
    const res = await f.send(request);
    assert.equal(res.code, 503);
    assert.deepEqual(res.body, { ok: false, error: 'unavailable' });
    assert.equal(res.cookies.length, 0);
  }
});

test('unlisted address receives the same acknowledgement and cookie shape without mail or stored data', async () => {
  const f = fixture();
  const response = await f.send({ action: 'request', email: 'other@example.test' });
  assert.equal(response.code, 200);
  assert.deepEqual(response.body, { ok: true });
  checkCookie(response, CHALLENGE, 600);
  assert.equal(f.mail.length, 0);
  assert.equal(f.rows.size, 0);
  const { code } = await f.request();
  assert.equal((await f.verify(response.cookie(CHALLENGE), code)).code, 401);
});

test('login binds a single-use code to the browser and stores only keyed proofs and session hashes', async () => {
  const f = fixture();
  const { code, challenge, response } = await f.request();
  assert.equal(f.mail.length, 1);
  checkCookie(response, CHALLENGE, 600);
  const stored = JSON.stringify([...f.rows]);
  assert.ok(!stored.includes(EMAIL) && !stored.includes(challenge.split('=')[1]));
  assert.ok(!stored.includes(JSON.stringify(code)));
  assert.equal((await f.verify('', code)).code, 401);
  assert.equal((await f.verify(CHALLENGE + '=' + '0'.repeat(64), code)).code, 401);
  assert.equal((await f.verify(challenge, 12345678)).code, 401);
  const login = await f.verify(challenge, code);
  assert.equal(login.code, 200);
  checkCookie(login, SESSION, 8 * 3600);
  checkCookie(login, CHALLENGE, 0);
  const sid = login.cookie(SESSION);
  assert.ok(!JSON.stringify([...f.rows]).includes(sid.split('=')[1]));
  assert.equal(login.body.expires, f.time() + 8 * 60 * MINUTE);
  assert.equal((await f.verify(challenge, code)).code, 401);
  assert.equal((await f.send({ action: 'session' }, sid)).code, 200);
  assert.equal((await f.send({ action: 'session' }, SESSION + '=' + 'f'.repeat(64))).code, 401);
  assert.equal((await f.send({ action: 'session' }, sid + 'x')).code, 401);
});

test('five bad attempts exhaust a challenge and a code expires at the ten-minute boundary', async () => {
  for (const mode of ['bad', 'expired']) {
    const f = fixture();
    const { code, challenge } = await f.request();
    if (mode === 'bad') {
      const wrong = code === '00000000' ? '11111111' : '00000000';
      for (let i = 0; i < 5; i++) assert.equal((await f.verify(challenge, wrong)).code, 401);
    } else f.advance(10 * MINUTE);
    assert.equal((await f.verify(challenge, code)).code, 401);
  }
});

test('resend throttling preserves the pending challenge and limits delivery to six per hour', async () => {
  const f = fixture();
  const first = await f.request();
  const repeat = await f.request(first.challenge);
  assert.equal(f.mail.length, 1);
  assert.ok(repeat.challenge === first.challenge);
  for (let i = 0; i < 6; i++) { f.advance(MINUTE); await f.request(first.challenge); }
  assert.equal(f.mail.length, 6);
  assert.equal((await f.verify(first.challenge, first.code)).code, 401);
  f.advance(60 * MINUTE);
  await f.request();
  assert.equal(f.mail.length, 7);
});

test('denied actions do not load or mutate dashboard data, including after expiry and account removal', async () => {
  const f = fixture();
  for (const action of ['session', 'data', 'save']) {
    assert.equal((await f.send({ action })).code, 401);
    assert.equal((await f.send({ action }, SESSION + '=' + 'a'.repeat(64))).code, 401);
  }
  const sid = await f.login();
  assert.equal((await f.send({ action: 'data' }, sid, { headers: { origin: 'https://example.test' } })).code, 403);
  assert.equal((await f.send({ action: 'unknown' }, sid)).code, 400);
  f.env.PORTAL_EMAILS = 'other@example.test';
  assert.equal((await f.send({ action: 'data' }, sid)).code, 401);
  f.env.PORTAL_EMAILS = EMAIL;
  f.advance(8 * 60 * MINUTE);
  assert.equal((await f.send({ action: 'data' }, sid)).code, 401);
  assert.equal(f.rows.has('desk'), false);
  assert.equal(f.feedCount(), 0);
});

test('logout revokes the stored session and clears both browser cookies', async () => {
  const f = fixture();
  const sid = await f.login();
  const logout = await f.send({ action: 'logout' }, sid);
  assert.equal(logout.code, 200);
  checkCookie(logout, SESSION, 0);
  checkCookie(logout, CHALLENGE, 0);
  assert.equal((await f.send({ action: 'data' }, sid)).code, 401);
  assert.equal((await f.send({ action: 'logout' }, sid)).code, 200);
  assert.equal((await f.send({ action: 'logout' })).code, 200);
});

test('dashboard reads and validated saves use revisions and reject free text, arbitrary stage and stale edits', async () => {
  const f = fixture();
  const sid = await f.login();
  const before = await f.send({ action: 'data' }, sid);
  assert.equal(before.code, 200);
  assert.equal(before.body.revision, 0);
  assert.equal(before.body.asOf, f.time());
  assert.equal(before.body.sources.SMS.ok, false);
  for (const change of [null, { ...manual, field: 'extra' }, { ...manual, stage: 'unknown' }, { ...manual, revenue: 1 }]) {
    assert.equal((await f.send({ action: 'save', revision: 0, change }, sid)).code, 400);
  }
  const save = { action: 'save', revision: 0, change: manual };
  assert.equal((await f.send(save, sid)).code, 200);
  assert.equal((await f.send(save, sid)).code, 409);
  const after = await f.send({ action: 'data' }, sid);
  assert.equal(after.body.revision, 1);
  assert.equal(after.body.manual.length, 1);
  assert.equal(after.body.manual[0].stage, 'New');
  assert.equal(f.feedCount(), 2);
});

test('competing verifications issue one session, and concurrent saves cannot overwrite one another', async () => {
  const f = fixture();
  const { challenge, code } = await f.request();
  const login = await Promise.all([f.verify(challenge, code), f.verify(challenge, code)]);
  assert.deepEqual(login.map(r => r.code).sort(), [200, 409]);
  assert.equal(login.filter(r => r.cookie(SESSION)).length, 1);
  const sid = login.find(r => r.code === 200).cookie(SESSION);
  const saves = await Promise.all(['Instagram', 'Facebook'].map(channel =>
    f.send({ action: 'save', revision: 0, change: { ...manual, channel } }, sid)));
  assert.deepEqual(saves.map(r => r.code).sort(), [200, 409]);
  const result = await f.send({ action: 'data' }, sid);
  assert.equal(result.body.revision, 1);
  assert.equal(result.body.manual.length, 1);
});

test('localhost development keeps origins bound to the same port', async () => {
  const f = fixture({ VERCEL: '' });
  const request = { action: 'request', email: EMAIL };
  const headers = { host: 'localhost:5173', origin: 'http://localhost:5174' };
  assert.equal((await f.send(request, '', { headers })).code, 403);
  headers.origin = 'http://localhost:5173';
  assert.equal((await f.send(request, '', { headers })).code, 200);
  assert.equal(f.mail.length, 1);
});

test('new sessions evict the oldest after five and a fresh sign-in rotates the browser session', async () => {
  const f = fixture();
  const cookies = [];
  for (let i = 0; i < 6; i++) {
    cookies.push(await f.login());
    f.advance(MINUTE);
  }
  assert.equal((await f.send({ action: 'session' }, cookies[0])).code, 401);
  for (const sid of cookies.slice(1)) assert.equal((await f.send({ action: 'session' }, sid)).code, 200);
  f.advance(60 * MINUTE);
  const sid = cookies.at(-1);
  const { challenge, code } = await f.request(sid);
  const response = await f.verify(sid + '; ' + challenge, code);
  assert.equal(response.code, 200);
  assert.equal((await f.send({ action: 'session' }, sid)).code, 401);
  assert.equal((await f.send({ action: 'session' }, response.cookie(SESSION))).code, 200);
});

const draft = {action:'draft',language:'ko',offer:'SP01'};
test('drafts are disabled without a key and require a signed-in user',async()=>{
  const f=fixture();
  assert.equal((await f.send(draft)).code,401);
  const sid=await f.login();
  assert.equal((await f.send({action:'session'},sid)).body.config.draftsEnabled,false);
  assert.equal((await f.send(draft,sid)).code,503);
  assert.equal(f.rows.has('draft-quota'),false);
});

test('drafts allow fixed package names only, bound usage, no inbox data and no saved responses',async()=>{
  let calls=0;
  const f=fixture({OPENAI_API_KEY:'fake-key'},true,async init=>{
    assert.equal(init.headers.Authorization,'Bearer fake-key');
    assert.equal(init.redirect,'error');
    const body=JSON.parse(init.body);
    assert.equal(body.store,false);assert.equal(body.max_output_tokens,100);
    assert.deepEqual(JSON.parse(body.input),{product:'LaseMD Ultra',language:'Korean'});
    assert.ok(!init.body.includes(EMAIL));
    calls++;
    return {ok:true,json:async()=>({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'패키지가 궁금하신가요?'}]}]})};
  });
  const sid=await f.login();
  for(const patch of [{language:'xx'},{offer:'any'},{message:'extra'}]){
    assert.equal((await f.send({...draft,...patch},sid)).code,400);
  }
  const results=await Promise.all([f.send(draft,sid),f.send(draft,sid)]);
  assert.deepEqual(results.map(r=>r.code).sort(),[200,409]);
  assert.deepEqual(results.find(r=>r.code===200).body,{ok:true,intro:'패키지가 궁금하신가요?'});
  assert.equal((await f.send(draft,sid)).code,429);
  assert.equal(calls,1);assert.equal(f.feedCount(),0);assert.equal(f.rows.has('desk'),false);
  f.rows.get('draft-quota').data.count=20;
  f.advance(2*MINUTE);
  assert.equal((await f.send(draft,sid)).code,429);
  assert.equal(calls,1);
});

test('drafts hide provider details and reject numbers in generated openings',async()=>{
  for (const provider of [
    async()=>{throw Error('provider-detail');},
    async()=>({ok:true,json:async()=>({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'50% 할인'}]}]})}),
  ]) {
    const f=fixture({OPENAI_API_KEY:'fake-key'},true,provider);
    const response=await f.send(draft,await f.login());
    assert.equal(response.code,503);assert.deepEqual(response.body,{ok:false,error:'unavailable'});
  }
});
