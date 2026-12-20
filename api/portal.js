import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { reserveDraft, writeIntro } from './_lib/offerDraft.js';
import { loadFeed } from './_lib/portalFeed.js';
import { createStore } from './_lib/portalStore.js';
import { emptyRecords, applyChange, currentUpdates } from './_lib/portalRecords.js';

const CHALLENGE = '__Host-jv-challenge';
const SESSION = '__Host-jv-session';
const MINUTE = 60000;
const SESSION_MS = 8 * 60 * MINUTE;
const key = () => randomBytes(32).toString('hex');
const cookie = (name, value, ms) =>
  name+'='+value+'; Path=/; Max-Age='+Math.floor(ms/1000)+'; HttpOnly; Secure; SameSite=Strict';
function token(headers, name) {
  const item = (headers.cookie || '').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='));
  const value = item?.slice(name.length+1);
  return /^[a-f0-9]{64}$/.test(value || '') ? value : '';
}
function trusted(headers, env) {
  if (!headers.origin || !headers.host || headers['sec-fetch-site'] === 'cross-site') return false;
  const host = headers.host.toLowerCase();
  if (!env.VERCEL && /^localhost(:\d+)?$/.test(host) && headers.origin==='http://'+host) return true;
  return ['www.junivoai.com','junivoai.com'].includes(host) && headers.origin === 'https://'+host;
}

function settings(env) {
  const retell = 'https://dashboard.retellai.com/'+encodeURIComponent(env.PORTAL_RETELL_ORG);
  return {
    clinic:'SkinPress MedSpa', phone:'(562) 356-7154', writable:true, draftsEnabled:!!env.OPENAI_API_KEY?.trim(),
    book:'https://skinpressmedspa.com/#book-now', manage:'https://blvd.app/@skinpressmedspa/login',
    packages:'https://skinpressmedspa.com/packages/',
    social:'https://app.manychat.com/'+encodeURIComponent(env.PORTAL_MANYCHAT_ID)+'/cms',
    meta:'https://adsmanager.facebook.com/adsmanager/manage/campaigns?act='+encodeURIComponent(env.PORTAL_META_ID),
    calls:retell+'/call-history', chats:retell+'/chat-history',
    offers:[
      {code:'SP01',name:'LaseMD Ultra',n:3,price:1300,word:'ULTRA'},
      {code:'SP02',name:'PicoSure Pro',n:3,price:1800,word:'PICO'},
      {code:'SP03',name:'PicoSure Pro',n:5,price:2500,word:'FIVE'}
    ]
  };
}

async function sendCode(env, fetchImpl, to, code, nonce) {
  const response = await fetchImpl('https://api.resend.com/emails', {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(8000),
    headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'jv-login-'+nonce},
    body:JSON.stringify({from:env.ALERT_EMAIL_FROM,to:[to],subject:'Your JuniVo sign-in code',
      text:'Your JuniVo sign-in code is '+code+'.\n\nEnter it in the browser where you requested it within 10 minutes. Never share this code. If you did not request it, you can ignore this email.'})
  });
  if (!response.ok) throw Error('mail');
}

export function makePortal({env=process.env, store, fetchImpl=fetch, now=Date.now, feed=loadFeed}={}) {
  return async (req,res) => {
    res.setHeader('Cache-Control','private, no-store, max-age=0');
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    res.setHeader('X-Content-Type-Options','nosniff');
    const fail = (status,error) => res.status(status).json({ok:false,error});
    const ok = (value={}) => res.status(200).json({ok:true,...value});
    const denied = () => fail(401,'unauthorized');
    try {
      if (req.method !== 'POST') return fail(405,'method');
      if (!trusted(req.headers,env)) return fail(403,'origin');
      if (!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')) return fail(415,'content_type');
      const body = req.body;
      if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400,'invalid');
      if (Buffer.byteLength(JSON.stringify(body))>49152) return fail(413,'too_large');
      const {action}=body;
      const sid = token(req.headers,SESSION);
      const challenge = token(req.headers,CHALLENGE);
      const signin = action==='request' || action==='verify';
      const clear = () => res.setHeader('Set-Cookie',[cookie(SESSION,'',0),cookie(CHALLENGE,'',0)]);
      if (action==='logout') clear();
      if (!signin && !sid) return action==='logout'?ok():denied();
      const addresses = (env.PORTAL_EMAILS || '').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean);
      if (!/^[a-f0-9]{64}$/.test(env.PORTAL_SECRET||'') || !addresses.length ||
        (!store && (!env.BLOB_READ_WRITE_TOKEN || !env.PORTAL_DATA_KEY)) ||
        (env.VERCEL && env.VERCEL_ENV!=='production')) return fail(503,'unavailable');
      // Each account has a bounded set of challenges and sessions. Only hashes are persisted.
      const hash = value => createHmac('sha256',env.PORTAL_SECRET).update(value).digest('hex');
      const db = store || createStore(env);
      const time = now();
      const email = typeof body.email==='string'?body.email.trim().toLowerCase():'';
      const config = settings(env);
      const profile = expires => ok({expires,config});
      const account = email => 'auth-'+hash('email/'+email);
      const active = user => ({
        challenges:(user?.challenges||[]).filter(x=>x.expires>time && x.tries<5),
        sessions:(user?.sessions||[]).filter(x=>x.expires>time),
        sends:(user?.sends||[]).filter(x=>x>time-60*MINUTE)
      });
      if (action==='request') {
        if (!env.RESEND_API_KEY || !env.ALERT_EMAIL_FROM) return fail(503,'unavailable');
        const nonce = key();
        // Keep the existing browser challenge usable when a resend is throttled.
        const set = value => res.setHeader('Set-Cookie',cookie(CHALLENGE,value,10*MINUTE));
        if (!addresses.includes(email)) {set(nonce);return ok();}
        const path = account(email);
        const {data,etag} = await db.read(path);
        const user = active(data);
        if (user.sends.length>=6 || user.sends.some(x=>x>time-MINUTE)) {
          set(challenge || nonce);
          return ok();
        }
        const code = String(randomInt(100000000)).padStart(8,'0');
        const id = hash('challenge/'+nonce);
        user.challenges=user.challenges.filter(x=>x.id!==hash('challenge/'+challenge));
        user.challenges.push({id,proof:hash('code/'+nonce+'/'+code),tries:0,expires:time+10*MINUTE});
        user.sends.push(time);
        await db.write(path,user,etag);
        await sendCode(env,fetchImpl,email,code,id);
        set(nonce);
        return ok();
      }
      if (action==='verify') {
        if (!challenge || !addresses.includes(email) || typeof body.code!=='string' || !/^\d{8}$/.test(body.code)) return denied();
        const path = account(email);
        const {data,etag} = await db.read(path);
        const user = active(data);
        const item = user.challenges.find(x=>x.id===hash('challenge/'+challenge));
        if (!item) return denied();
        if (!timingSafeEqual(Buffer.from(item.proof),Buffer.from(hash('code/'+challenge+'/'+body.code)))) {
          item.tries++;
          await db.write(path,user,etag);
          return denied();
        }
        const session = key();
        const expires = time + SESSION_MS;
        user.challenges=user.challenges.filter(x=>x!==item);
        user.sessions=user.sessions.filter(x=>x.id!==hash('session/'+sid)).slice(-4);
        user.sessions.push({id:hash('session/'+session),expires});
        // A concurrent verification of the same code must lose the conditional write.
        await db.write(path,user,etag);
        res.setHeader('Set-Cookie',[cookie(SESSION,session,SESSION_MS),cookie(CHALLENGE,'',0)]);
        return profile(expires);
      }
      for (const addr of addresses) {
        const path = account(addr);
        const {data,etag} = await db.read(path);
        const user = active(data);
        const session = user.sessions.find(x=>x.id===hash('session/'+sid));
        if (!session) continue;
        if (action==='logout') {
          user.sessions=user.sessions.filter(x=>x!==session);
          await db.write(path,user,etag);
          return ok();
        }
        if (action==='session') return profile(session.expires);
        if (action==='draft') {
          if (!config.draftsEnabled) return fail(503,'unavailable');
          const offer = config.offers.find(o=>o.code===body.offer);
          if (!offer || !['en','ko'].includes(body.language) || Object.keys(body).length!==3) return fail(400,'invalid');
          if (!await reserveDraft(db,time)) return fail(429,'draft_limit');
          const intro = await writeIntro({name:offer.name,language:body.language,key:env.OPENAI_API_KEY.trim(),fetchImpl});
          return ok({intro});
        }
        if (action==='data') {
          const [activity,record] = await Promise.all([feed({env,fetchImpl,now:time}),db.read('desk')]);
          const saved = record.data || emptyRecords();
          return ok({...activity,...saved,updates:currentUpdates(saved.updates,activity.items),asOf:time});
        }
        if (action==='save') {
          const record = await db.read('desk');
          const current = record.data || emptyRecords();
          if (body.revision!==current.revision) return fail(409,'conflict');
          let next;
          try { next = applyChange(current,body.change,config,time); }
          catch { return fail(400,'invalid'); }
          await db.write('desk',next,record.etag);
          return ok(next);
        }
        return fail(400,'invalid');
      }
      return action==='logout'?ok():denied();
    } catch (error) {
      if (error?.code==='conflict') return fail(409,'conflict');
      // Never return or log provider messages, credentials, request bodies or cookies.
      return fail(503,'unavailable');
    }
  };
}
export default makePortal();
