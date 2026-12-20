import React,{useEffect,useRef,useState} from 'react';
import {Activity,ArrowUpRight,ArrowRight,BarChart3,CalendarCheck2,Check,ChevronRight,CircleAlert,ClipboardList,
  Inbox,LayoutDashboard,LoaderCircle,LogOut,MessageCircle,MessagesSquare,Phone,Plug,Plus,RefreshCw,Tags,X} from 'lucide-react';
import {Logo} from '../components/Navbar.jsx';
import PortalMarketing from './PortalMarketing.jsx';

const views=[
  ['overview','Overview',LayoutDashboard],['inbox','Inbox',Inbox],['pipeline','Pipeline',ClipboardList],
  ['ads','Ad performance',BarChart3],['offers','Offers',Tags],['messages','DM preview',MessagesSquare],['connections','Connections',Plug]
];
const stages=['New','Contacted','Link sent','Booked','Showed','Paid','Closed'];
const channels=['Call','SMS','Instagram','Facebook'];
const panel='rounded-2xl border border-slate-200 bg-white';
const input='rounded-xl bg-white border border-slate-200 py-2 px-3 text-sm text-slate-700';
const button=input+' inline-flex items-center justify-center gap-2 font-medium hover:bg-slate-50 disabled:opacity-60';
const blue='inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50';
const stamp=(at,opt={month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})=>new Date(at).toLocaleString('en-US',{...opt,timeZone:'America/Los_Angeles'});
const cash=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2});
const source=(config,c)=>({Call:config.calls,SMS:config.chats,Instagram:config.social,Facebook:config.meta})[c];
const status=(sources,c)=>!sources[c]?.ok?'Unavailable':sources[c].partial?'Partial':'Connected';
const needs=row=>row.review&&!row.resolved;
const order=(a,b)=>Number(needs(b))-Number(needs(a))||Number(needs(b)&&b.reason==='Urgent')-Number(needs(a)&&a.reason==='Urgent')||b.at-a.at;

function Edit({row,config,close,save,writing,error}) {
  const manual=!row.id;
  const [stage,setStage]=useState(row.stage||'New');
  const ref=useRef(null);
  useEffect(()=>{const dialog=ref.current;dialog.showModal();return ()=>dialog.close();},[]);
  async function submit(event){
    event.preventDefault();
    const fields=Object.fromEntries(new FormData(event.currentTarget));
    const change={...(manual?{type:'manual',channel:fields.channel,lang:fields.lang}:{type:'update',id:row.id}),
      stage,campaign:fields.campaign,resolved:fields.resolved==='on',revenue:stage==='Paid'?Number(fields.revenue):0};
    if(await save(change))close();
  }
  return <dialog ref={ref} onCancel={e=>{e.preventDefault();if(!writing)close();}} className="rounded-3xl p-0 w-[94vw] max-w-md backdrop:bg-slate-950/40 text-slate-900" aria-labelledby="editor">
    <form className="space-y-5 p-6" onSubmit={submit}>
      <div className="flex justify-between items-center"><h2 id="editor" className="text-xl font-bold tracking-tight">{manual?'Log an inquiry':row.channel+' · '+stamp(row.at)}</h2>
      <button type="button" aria-label="Close" onClick={close} disabled={writing}><X size={20}/></button></div>
      {manual?<div className="grid grid-cols-2 gap-3">
        <label>Source<select name="channel" className={input+' block mt-2 w-full'}><option>Instagram</option><option>Facebook</option></select></label>
        <label>Language<select name="lang" className={input+' block mt-2 w-full'}><option value="-">Unknown</option><option>EN</option><option>KO</option></select></label>
      </div>:<div className="text-sm text-slate-600 flex items-center justify-between gap-2"><span>{row.reason} · {row.lang}</span><a target="_blank" rel="noreferrer" href={source(config,row.channel)} className="flex items-center gap-1 text-blue-700">Open source <ArrowUpRight size={15}/></a></div>}
      <label className="block text-sm font-medium">Stage<select className={input+' block mt-2 w-full'} value={stage} onChange={e=>setStage(e.target.value)}>{stages.map(s=><option key={s}>{s}</option>)}</select></label>
      {stage==='Paid'&&<label className="block text-sm font-medium">Collected (USD)<input className={input+' block mt-2 w-full'} required type="number" name="revenue" defaultValue={row.revenue||''} min="0" max="999999.99" step="0.01"/></label>}
      <label className="block text-sm font-medium">Campaign<select className={input+' block mt-2 w-full'} name="campaign" defaultValue={row.campaign||''}>
        <option value="">Unassigned</option>{config.offers.map(o=><option key={o.code} value={o.code}>{o.code} · {o.name} × {o.n}</option>)}</select></label>
      {!manual&&row.review&&row.channel==='SMS'&&<p className="text-sm text-slate-700">Check the latest messages in Retell for consent and the preferred reply method before contacting this client.</p>}
      {(manual||row.review)&&<label className="flex gap-2 items-center text-sm"><input type="checkbox" name="resolved" defaultChecked={row.resolved} className="size-4 accent-blue-600"/>Follow-up complete</label>}
      <p className="text-xs leading-5 text-slate-500">These changes stay in JuniVo. Saving won’t contact anyone or change a booking.</p>
      {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
      <button className={blue+' w-full'} disabled={writing}>{writing?'Saving…':manual?'Log inquiry':'Save changes'}</button>
    </form>
  </dialog>;
}

function List({rows,edit,empty}){
  const [limit,setLimit]=useState(30);
  return <div>
    {!rows.length&&<p className="text-sm text-slate-500 p-7 text-center">{empty}</p>}
    {rows.slice(0,limit).map(row=>{
      const Icon=row.channel==='Call'?Phone:MessageCircle;
      return <button key={row.id} onClick={()=>edit(row)} className="flex w-full items-center gap-3 px-4 py-3.5 sm:px-5 border-t border-slate-100 hover:bg-blue-50/60 text-left">
        <span className={'shrink-0 rounded-xl p-2.5 '+(row.channel==='Call'?'text-blue-600 bg-blue-50':row.channel==='SMS'?'text-teal-700 bg-teal-50':'text-violet-600 bg-violet-50')}><Icon size={17}/></span>
        <span className="flex-1 min-w-0"><span className="block font-semibold text-sm">{row.channel}{row.lang!=='-'&&<span className="ml-2 text-[11px] text-slate-500 font-medium">{row.lang}</span>}</span>
          <span className="text-xs text-slate-500">{stamp(row.at)} PT</span>
          <span className="block text-xs mt-1 sm:hidden">{row.reason}{row.campaign&&' · '+row.campaign}</span></span>
        <span className={'hidden sm:block w-[29%] text-sm '+(needs(row)?'text-amber-800 font-medium':'text-slate-600')}>{row.reason}{row.campaign&&<span className="block text-xs text-slate-500">{row.campaign}</span>}</span>
        <span className="w-24 text-right"><span className={'inline-block text-xs font-medium py-1 px-2 rounded-md '+(needs(row)?'text-amber-800 bg-amber-50':row.resolved?'text-teal-800 bg-teal-50':'bg-slate-100 text-slate-700')}>{row.stage}</span>
          {row.stage==='Paid'?<span className="block text-xs text-teal-700 mt-1">{cash(row.revenue)}</span>:needs(row)&&<span className="block text-xs mt-1 text-amber-700">Follow up</span>}</span>
        <ChevronRight size={16} className="text-slate-400"/>
      </button>;
    })}
    {rows.length>limit&&<div className="p-4 text-center"><button className={button} onClick={()=>setLimit(n=>n+30)}>Show more</button></div>}
  </div>;
}

function Connections({config,sources}){
  return <div className="grid sm:grid-cols-2 gap-4">
    {[
      ['Retell · Calls',status(sources,'Call'),config.calls,'Inbound calls to the English and Korean agents. Open Retell to review a call by time.'],
      ['Retell · SMS',status(sources,'SMS'),config.chats,'Inbound SMS conversations. Language and link status may be unavailable.'],
      ['Manychat','Manual',config.social,'Review Instagram automations in Manychat. Log an inquiry in the inbox to track its outcome.'],
      ['Boulevard','Manual',config.book,'Confirm bookings in Boulevard and update the pipeline here. A sent link does not confirm a visit.'],
      ['Meta Ads Manager','Manual',config.meta,'Enter daily campaign totals or import a CSV in Ad performance.'],
      ['Package menu','Website',config.packages,'Check published package details against the booking page before advertising.']
    ].map(([name,state,url,note])=><a key={name} href={url} target="_blank" rel="noreferrer" className={panel+' p-5 hover:border-blue-300'}>
      <div className="flex items-center justify-between gap-2 font-semibold">{name}<ArrowUpRight size={17}/></div>
      <div className={'mt-4 text-xs font-semibold '+(state==='Connected'?'text-teal-700':['Unavailable','Partial'].includes(state)?'text-amber-700':'text-blue-700')}>{state}</div>
      <p className="mt-2 text-sm leading-6 text-slate-600">{note}</p></a>)}
  </div>;
}

export default function Desk({session,logout,lang,request,expired}){
  const {config}=session;
  const [view,setView]=useState('overview');
  const [days,setDays]=useState(7);
  const [data,setData]=useState(null);
  const [loading,setLoading]=useState(true);
  const [writing,setWriting]=useState(false);
  const [error,setError]=useState('');
  const [saved,setSaved]=useState(false);
  const [edit,setEdit]=useState(null);
  const [stage,setStage]=useState('');
  const [channel,setChannel]=useState('');
  const [language,setLanguage]=useState('');
  const [review,setReview]=useState(false);
  function go(next,onlyReview=false,selected=''){
    setStage(selected);setChannel('');setLanguage('');setReview(onlyReview);setView(next);setSaved(false);
    window.scrollTo(0,0);
  }
  async function refresh(signal){
    setLoading(true);setError('');setSaved(false);
    try {const next=await request('data',{},signal);if(!signal?.aborted)setData(next);}
    catch(e){if(signal?.aborted)return;if(e.status===401)expired();else setError('Couldn’t refresh the dashboard. Try again.');}
    finally{if(!signal?.aborted)setLoading(false);}
  }
  useEffect(()=>{const c=new AbortController();refresh(c.signal);return ()=>c.abort();},[]);
  useEffect(()=>{if(!saved)return;const timer=setTimeout(()=>setSaved(false),3500);return()=>clearTimeout(timer);},[saved]);
  async function save(change){
    if(writing||loading)return false;
    setWriting(true);setError('');setSaved(false);
    try{
      const next=await request('save',{change,revision:data.revision});
      setData(current => {
        // A later SMS can reopen an older follow-up. An unrelated save returns
        // raw saved flags, so retain the reconciled flags for unchanged rows.
        const updates={...next.updates,...current.updates};
        if(change.type==='update')updates[change.id]=next.updates[change.id];
        return {...current,...next,updates};
      });setSaved(true);return true;
    } catch(e) {
      if(e.status===401)expired();
      else setError(e.status===409?'Another tab saved a change. Close the editor, refresh and try again.':e.status===400?'Check the values and try again.':'Couldn’t save. Check your connection and try again.');
      return false;
    } finally{setWriting(false);}
  }
  const sources=data?.sources||{};
  const issues=['Call','SMS'].filter(c=>status(sources,c)!=='Connected');
  const rows=data?[...data.items,...data.manual].filter(r=>r.at>=data.asOf-days*86400000)
    .map(r=>({stage:r.link?'Link sent':'New',revenue:0,campaign:'',resolved:false,...r,...data.updates[r.id]})).sort(order):[];
  const flagged=rows.filter(needs);
  const filtered=rows.filter(r=>(!stage||r.stage===stage)&&(!channel||r.channel===channel)&&(!language||r.lang===language)&&(!review||needs(r)));
  const overview=view==='overview', pipeline=view==='pipeline', activity=overview||pipeline||view==='inbox';
  const metrics=[
    ['Interactions',rows.length,Activity,'bg-blue-50 text-blue-600'],['Follow-ups',flagged.length,Inbox,'bg-amber-50 text-amber-700'],
    ['Booked or later',rows.filter(r=>['Booked','Showed','Paid'].includes(r.stage)).length,CalendarCheck2,'bg-violet-50 text-violet-600'],
    ['Collected',cash(rows.reduce((n,r)=>n+r.revenue,0)),BarChart3,'bg-teal-50 text-teal-700']
  ];
  return <div lang="en" className="min-h-screen font-sans bg-[#f5f7fb] text-slate-900 lg:flex">
    <aside className="lg:sticky lg:top-0 lg:h-screen lg:w-60 shrink-0 bg-white border-r border-b border-slate-200 flex flex-col">
      <div className="p-5 lg:px-6 lg:py-7 flex items-center justify-between"><a href={lang==="ko"?"/?lang=ko":"/?lang=en"}><Logo/></a><button className={button+' lg:hidden'} onClick={logout}><LogOut size={15}/>Log out</button></div>
      <div className="hidden lg:block px-6 pt-6 pb-3 text-xs font-semibold tracking-widest uppercase text-slate-500">Workspace</div>
      <label className="flex items-center gap-3 px-5 pb-4 lg:hidden text-sm font-medium text-slate-600">Workspace
        <select aria-label="Workspace section" value={view} onChange={e=>go(e.target.value)} className={input+' min-w-0 flex-1 text-base'}>
          {views.map(([name,label])=><option key={name} value={name}>{label}{name==='inbox'&&flagged.length?' ('+flagged.length+')':''}</option>)}
        </select>
      </label>
      <nav aria-label="Dashboard" className="hidden lg:flex flex-col overflow-y-auto gap-1 px-3 pb-3">
        {views.map(([name,label,Icon])=><button key={name} aria-current={view===name?'page':undefined} onClick={()=>go(name)}
          className={'flex items-center gap-3 rounded-xl px-3 py-3.5 text-sm whitespace-nowrap font-medium '+(view===name?'bg-blue-50 text-blue-700':'text-slate-600 hover:bg-slate-50')}>
          <Icon size={18}/>{label}{name==='inbox'&&flagged.length>0&&<span className="ml-auto rounded-lg bg-blue-100 text-blue-800 text-xs px-2 py-0.5">{flagged.length}</span>}</button>)}
      </nav>
      <div className="hidden lg:block mt-auto p-5 border-t border-slate-100">
        <div className="font-semibold text-sm">{config.clinic}</div><div className="text-xs text-slate-500 mt-1">Private workspace</div>
        <button className="mt-5 text-sm font-medium text-slate-600 flex gap-2 items-center" onClick={logout}><LogOut size={16}/>Log out</button>
      </div>
    </aside>
    <main className="min-w-0 flex-1 mx-auto w-full max-w-[1420px] px-4 py-6 sm:p-8 xl:p-10 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div><div className="text-sm font-medium text-slate-500">{config.clinic}</div><h1 className="mt-1 font-bold text-3xl tracking-tight">{views.find(v=>v[0]===view)[1]}</h1></div>
        <div className="flex items-center gap-2 flex-wrap">
          {activity&&<select className={input} aria-label="Date range" value={days} onChange={e=>setDays(Number(e.target.value))}>{[7,14,30].map(n=><option value={n} key={n}>Last {n} days</option>)}</select>}
          <button className={button+' h-10'} disabled={loading||writing} onClick={()=>refresh()} title="Refresh" aria-label="Refresh"><RefreshCw size={16} className={loading?'animate-spin':''}/></button>
          {activity&&data&&<button className={blue} onClick={()=>{setError('');setEdit({});}} disabled={writing||loading}><Plus size={16}/>Log inquiry</button>}
        </div>
      </header>
      {error&&!edit&&<div className="text-sm text-red-700 bg-red-50 rounded-xl p-4" role="alert">{error}</div>}
      {saved&&<div className="fixed right-6 bottom-6 z-20 text-white flex items-center gap-2 bg-slate-900 px-5 py-3 rounded-2xl shadow-xl" role="status"><Check size={16}/>Saved</div>}
      {!data&&loading&&<div className="py-24 grid place-items-center"><LoaderCircle className="animate-spin text-blue-600" aria-label="Loading"/></div>}
      {data&&<>
        {activity&&issues.length>0&&<div role="status" className="flex items-center gap-3 text-sm rounded-xl bg-amber-50 border border-amber-200 p-4 text-amber-900">
          <CircleAlert size={18} className="shrink-0"/><span>{issues.map(c=>c+' feed '+status(sources,c).toLowerCase()).join(' · ')}. Counts include available records only.</span>
          <button className="font-semibold ml-auto underline" onClick={()=>go('connections')}>Details</button></div>}
        {overview&&<>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
            {metrics.map(([label,value,Icon,color])=><div key={label} className={panel+' min-w-0 p-3 sm:p-5'}>
              <div className={'w-fit p-2.5 rounded-xl '+color}><Icon size={19}/></div>
              <div className="mt-4 text-xs sm:text-sm font-medium text-slate-500">{label}</div><div className={'mt-1 break-words tracking-tight font-semibold tabular-nums '+(String(value).length>10?'text-sm sm:text-xl':String(value).length>6?'text-lg sm:text-2xl':'text-2xl sm:text-3xl')}>{value}</div>
            </div>)}
          </div>
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.8fr)_minmax(270px,1fr)] items-start">
            <section className={panel}>
              <div className="p-5 flex items-center gap-2 justify-between"><h2 className="font-semibold">{flagged.length?'Needs follow-up':'Recent activity'}</h2>
                <button className="text-sm font-medium flex items-center gap-1 text-blue-700" onClick={()=>go('inbox',!!flagged.length)}>View all <ArrowRight size={15}/></button></div>
              <List rows={(flagged.length?flagged:rows).slice(0,6)} edit={setEdit} empty="No activity in the available records."/>
            </section>
            <section className={panel+' p-5'}><h2 className="font-semibold">Inquiries by channel</h2>
            {channels.map(c=>{
              const count=rows.filter(r=>r.channel===c).length;
              return <div className="mt-5" key={c}><div className="flex items-center gap-2 text-sm mb-2">{c}{['Instagram','Facebook'].includes(c)&&<span className="text-xs text-slate-500">Manual</span>}<span className="ml-auto font-semibold">{sources[c]?.ok===false?'—':count}</span></div>
                <div className="rounded-full h-2 bg-slate-100"><div className="rounded-full bg-blue-500 h-full" style={{width:(100*count/(rows.length||1))+'%'}}/></div></div>;
            })}
            <button className="mt-7 text-sm font-medium text-blue-700 flex items-center gap-1" onClick={()=>go('connections')}>View connections <ArrowRight size={15}/></button></section>
          </div>
        </>}
        {(view==='inbox'||pipeline)&&<section className={panel}>
          {pipeline&&<div className="p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-7 gap-2 border-b border-slate-100">
            {stages.map(s=><button key={s} className={'text-left rounded-xl px-3 py-3 text-xs font-medium '+(stage===s?'text-blue-700 bg-blue-50':'bg-slate-50 text-slate-600')} onClick={()=>setStage(stage===s?'':s)}>{s}<strong className="block text-xl mt-1">{rows.filter(r=>r.stage===s).length}</strong></button>)}
          </div>}
          <div className="flex flex-wrap items-center gap-2 p-4">
            {[[channel,setChannel,'All channels',channels],[stage,setStage,'All stages',stages],[language,setLanguage,'All languages',['EN','KO','-']]].map(([val,set,label,opts])=><select aria-label={label} key={label} value={val} onChange={e=>set(e.target.value)} className={input}><option value="">{label}</option>{opts.map(o=><option value={o} key={o}>{o==='-'?'Unknown':o}</option>)}</select>)}
            <label className="flex items-center gap-2 p-2 text-sm"><input type="checkbox" className="size-4 accent-blue-600" checked={review} onChange={e=>setReview(e.target.checked)}/>Needs follow-up</label>
            {(channel||stage||language||review)&&<button className="text-sm text-blue-700 font-medium p-2" onClick={()=>go(view)}>Clear filters</button>}
            <span className="ml-auto text-sm text-slate-500">{filtered.length} records</span>
          </div>
          <List rows={filtered} edit={setEdit} empty="No matching activity. Adjust the filters or log an inquiry."/>
        </section>}
        {activity&&<p className="text-xs text-slate-500 leading-5">Updated {stamp(data.asOf)} PT · Counts reflect interactions, including manually logged inquiries. Booking stages and payments are entered by staff. Select a record to update it or open its source.</p>}
        {view==='connections'&&<Connections config={config} sources={sources}/>}
        {['ads','offers','messages'].includes(view)&&<PortalMarketing request={request} expired={expired} key={view} view={view} config={config} rows={rows} ledger={data.ledger} save={save} writing={writing||loading} lang={lang}/>}
        {edit&&<Edit row={edit} config={config} close={()=>setEdit(null)} save={save} writing={writing||loading} error={error}/>}
      </>}
    </main>
  </div>;
}
