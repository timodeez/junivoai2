import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ShieldCheck, LoaderCircle, MailCheck } from 'lucide-react';
import { Logo } from '../components/Navbar.jsx';

const Desk = lazy(() => import('./Desk.jsx'));

async function request(action, args = {}, signal, workspace) {
  const ctrl = new AbortController();
  const abort = () => ctrl.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort',abort,{once:true});
  const timer = setTimeout(abort,20000);
  let res, result;
  try {
    const headers = {'Content-Type':'application/json'};
    if (workspace) headers['X-JuniVo-Workspace'] = workspace;
    res = await fetch('/api/portal', { method:'POST', headers,
      credentials:'same-origin', cache:'no-store', body: JSON.stringify({ action, ...args }), signal:ctrl.signal });
    result = await res.json().catch(() => ({}));
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort',abort);
  }
  if (!res.ok || result.ok !== true) {
    const error = new Error(result.error || 'temporarily_unavailable');
    error.status = res.status;
    throw error;
  }
  return result;
}

function Login({lang, setLang, enter, notice}) {
  const ko = lang === 'ko';
  const t = (a,b) => ko ? b : a;
  const [email,setEmail] = useState('');
  const [code,setCode] = useState('');
  const [step,setStep] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [delay,setDelay] = useState(0);
  const deadline = useRef(0);
  const input = useRef(null);
  useEffect(() => {
    if (!delay) return;
    const timer = setTimeout(() => setDelay(Math.max(0,Math.ceil((deadline.current-Date.now())/1000))),1000);
    return () => clearTimeout(timer);
  }, [delay]);
  useEffect(()=>{ if(step) input.current?.focus(); },[step]);
  async function submit(event, resend=false) {
    event.preventDefault();
    if (busy) return;
    setError(''); setBusy(true);
    try {
      if (step && !resend) {
        const verified = await request('verify', {email:email.trim(), code});
        if (typeof BroadcastChannel==='function') {
          const channel = new BroadcastChannel('junivo-session');
          channel.postMessage('changed');
          channel.close();
        }
        enter(verified);
      } else {
        await request('request', {email:email.trim()});
        setCode(''); setStep(true); deadline.current = Date.now() + 60000; setDelay(60);
      }
    } catch(e) {
      setError(e.status === 429 ? t('Too many attempts. Wait a few minutes before trying again.','시도 횟수를 초과했습니다. 잠시 후 다시 시도해 주세요.') :
        e.status === 401 ? t('That code is invalid or expired. Use the newest code in this browser.','인증 코드가 틀렸거나 만료되었습니다. 이 브라우저에서 최신 코드를 사용해 주세요.') :
        t('Sign-in is temporarily unavailable. Please try again shortly.','현재 로그인할 수 없습니다. 잠시 후 다시 시도해 주세요.'));
    } finally {setBusy(false);}
  }
  return <main className="min-h-screen flex bg-white text-slate-900">
    <section className="relative hidden w-[44%] overflow-hidden lg:flex flex-col justify-between p-14 xl:p-20" style={{background:'radial-gradient(ellipse at 67% 68%,#215acf 0%,#133789 48%,#0a1e50 100%)'}}>
      <a href={ko?"/?lang=ko":"/?lang=en"} aria-label="JuniVo Ai"><Logo dark /></a>
      <div className="relative z-10 mb-20 text-white">
        <div className="mb-6 text-xs font-semibold tracking-[.19em] uppercase text-blue-200">{t('Client workspace','고객 업무 공간')}</div>
        <h2 className="max-w-lg text-5xl xl:text-6xl leading-[1.08] tracking-[-.04em] font-semibold">{t('Your front desk,','프런트 데스크를')}<br/>{t('in one place.','한곳에서.')}</h2>
        <p className="mt-6 max-w-sm text-lg leading-7 text-blue-100">{t('Review calls, follow up on messages and track each visit from inquiry to payment.','통화와 문자를 확인하고 첫 문의부터 결제까지 진행 상황을 관리하세요.')}</p>
      </div>
      <svg className="absolute bottom-0 inset-x-0 w-full" viewBox="0 0 660 290" aria-hidden="true">
        {Array.from({length:38},(_,i)=><path key={i} d={'M-10 '+(169+i*3)+' C 147 '+(165-i*4)+' 214 '+(405-i*7)+' 360 '+(158+i*1.8)+' S 560 '+(32+i*7)+' 700 '+(65+i*4)} fill="none" stroke="#b0eaff" strokeWidth=".95" opacity={.18+i*.012} />)}
      </svg>
      <div className="h-6" />
    </section>
    <section className="flex min-w-0 flex-1 flex-col px-6 sm:px-10">
      <div className="mx-auto flex w-full max-w-3xl items-center justify-between py-7">
        <a href={ko?"/?lang=ko":"/?lang=en"} className="lg:hidden" aria-label="JuniVo Ai"><Logo/></a>
        <a className="hidden lg:flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-blue-600" href={ko?"/?lang=ko":"/?lang=en"}><ArrowLeft size={16}/>{t('Back to JuniVo','홈으로')}</a>
        <button type="button" className="text-sm font-medium text-slate-600 hover:text-blue-600" onClick={()=>setLang(ko?'en':'ko')}>{t('한국어','English')}</button>
      </div>
      <div className="mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center pb-20">
        {step && <MailCheck className="mb-5 text-blue-600" size={34}/>}
        <h1 className="font-bold text-3xl tracking-tight">{step?t('Check your email','이메일을 확인하세요'):t('Log in to JuniVo','JuniVo 로그인')}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600 break-words">{step?t('If this email has access, we sent an 8-digit code to ','등록된 이메일이라면 8자리 코드를 발송했습니다. ')+email+t('. Use it here within 10 minutes.',' · 10분 안에 입력하세요.'):t('Enter your approved work email to receive a sign-in code.','등록된 업무용 이메일을 입력하면 로그인 코드를 보내드립니다.')}</p>
        {!step && notice && <div role="status" className="mt-4 text-sm text-blue-700">{notice}</div>}
        <form className="mt-7" onSubmit={submit}>
          <label className="text-sm font-semibold" htmlFor="credential">{step?t('Sign-in code','인증 코드'):t('Email address','이메일 주소')}</label>
          <input key={step?'code':'email'} id="credential" ref={input} required disabled={busy} className={'mt-2 w-full rounded-xl border border-slate-300 px-4 py-3.5 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-500 '+(step?'text-center text-xl tracking-[.23em] tabular-nums':'text-base')} type={step?'text':'email'} inputMode={step?'numeric':'email'} autoComplete={step?'one-time-code':'email'} maxLength={step?32:254} pattern={step?'[0-9]{8}':undefined} placeholder={step?'00000000':'you@business.com'} value={step?code:email} onChange={e=>step?setCode(e.target.value.replace(/\D/g,'').slice(0,8)):setEmail(e.target.value)}/>
          {error && <p className="mt-3 text-sm text-rose-700" role="alert">{error}</p>}
          <button type="submit" disabled={busy} className="mt-5 w-full flex items-center justify-center gap-3 bg-blue-600 rounded-xl px-4 py-3.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
            {step?t('Log in','로그인'):t('Send sign-in code','인증 코드 받기')}{busy?<LoaderCircle size={18} className="animate-spin"/>:<ArrowRight size={18}/>}
          </button>
        </form>
        {step && <div className="mt-5 flex items-center justify-between gap-2 text-sm text-blue-700">
          <button disabled={busy} onClick={()=>{setStep(false);setCode('');setError('');}}>{t('Change email','이메일 변경')}</button>
          <button disabled={busy||delay>0} className="disabled:text-slate-500" onClick={e=>submit(e,true)}>{t('Resend code','다시 받기')}{delay?' ('+delay+'s)':''}</button>
        </div>}
        <div className="mt-9 flex items-center gap-2 text-xs text-slate-500"><ShieldCheck size={16}/>{t('Access is limited to authorized staff.','승인된 직원만 이용 가능합니다.')}</div>
      </div>
    </section>
  </main>;
}

export default function Portal({lang,setLang}) {
  const ko = lang === 'ko';
  const [session,setSession]=useState(null);
  const [pending,setPending]=useState(true);
  const [notice,setNotice]=useState('');
  const [failed,setFailed]=useState(false);
  function enter(data) {
    const route = data ? '/dashboard' : '/login';
    const state=data && window.location.pathname==='/dashboard' ? window.history.state : {};
    window.history.replaceState(state,'',route + window.location.search);
    setSession(data);

    setPending(false);
  }
  useEffect(()=>{
    let live=true;
    const ctrl=new AbortController();
    request('session',{},ctrl.signal).then(d=>{if(live)enter(d);}).catch(e=>{
      if(!live)return;
      if(e.status===401)enter(null);
      else {setPending(false);setFailed(true);}
    });
    const refresh=ev=>{if(ev.persisted)window.location.reload();};
    const hide=()=>{document.getElementById('root').style.visibility='hidden';};
    window.addEventListener('pageshow',refresh);
    window.addEventListener('pagehide',hide);
    return ()=>{live=false;ctrl.abort();window.removeEventListener('pageshow',refresh);window.removeEventListener('pagehide',hide);};
  },[]);
  useEffect(() => {
    document.title = (session ? (ko ? '대시보드' : 'Dashboard') : (ko ? '로그인' : 'Log in')) + ' | JuniVo Ai';
  }, [session,ko]);
  // Back and Forward can reach a workspace entry after sign-out. Keep the
  // address aligned with the verified session without restoring private data.
  useEffect(()=>{
    function syncPath(){
      if(pending||failed)return;
      if(!session && window.location.pathname==='/dashboard')enter(null);
      if(session && window.location.pathname==='/login')enter(session);
    }
    window.addEventListener('popstate',syncPath);
    return ()=>window.removeEventListener('popstate',syncPath);
  },[session,pending,failed]);
  function expired(){setNotice(lang==='ko'?'세션이 만료되었습니다.':'Your session expired. Log in again.');enter(null);}
  useEffect(()=>{
    if(!session)return;
    const end=()=>{if(Date.now()>=session.expires)expired();};
    const timer=setTimeout(expired,Math.max(0,session.expires-Date.now()));
    window.addEventListener('focus',end);
    const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('junivo-session'):null;
    if(channel)channel.onmessage=()=>enter(null);
    return ()=>{channel?.close();window.removeEventListener('focus',end);clearTimeout(timer);};
  },[session,lang]);
  async function workspaceRequest(action,args,signal){
    try { return await request(action,args,signal,session.workspace); }
    catch(error) {
      if(error.status===409 && error.message==='client_changed') expired();
      throw error;
    }
  }
  async function logout(){
    setPending(true);
    try {
      await request('logout');
      if(typeof BroadcastChannel==='function'){const c=new BroadcastChannel('junivo-session');c.postMessage('logout');c.close();}
      setNotice(lang==='ko'?'로그아웃되었습니다.':'You’ve signed out.');
      enter(null);
    } catch {setSession(null);setFailed(true);setPending(false);}
  }
  const loading=<main className="min-h-screen flex items-center justify-center bg-slate-50"><LoaderCircle role="status" aria-label="Loading" className="animate-spin text-blue-600" size={28}/></main>;
  if(pending)return loading;
  if(failed)return <main className="min-h-screen grid place-items-center text-slate-700"><div className="p-8"><h1 className="font-bold mb-4">{ko?'로그인 상태를 확인할 수 없습니다.':'Couldn’t verify your session.'}</h1><button className="text-blue-700" onClick={()=>window.location.reload()}>{ko?'다시 시도':'Try again'}</button> · <a href={ko?"/?lang=ko":"/?lang=en"}>{ko?'홈':'Home'}</a></div></main>;
  return session?<Suspense fallback={loading}><Desk key={session.workspace} session={session} logout={logout} lang={lang} request={workspaceRequest} expired={expired}/></Suspense>:<Login lang={lang} setLang={setLang} enter={enter} notice={notice}/>;
}
