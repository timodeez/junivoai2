import React,{useEffect,useReducer,useRef,useState} from 'react';
import {Activity,ArrowUpRight,ArrowRight,BarChart3,CalendarCheck2,Check,ChevronRight,CircleAlert,ClipboardList,
  Inbox,LayoutDashboard,LoaderCircle,LogOut,MessageCircle,MessagesSquare,Phone,Plug,Plus,RefreshCw,Tags,X} from 'lucide-react';
import {Logo} from '../components/Navbar.jsx';
import {deskSetup, deskState, filterDesk, needs, stages} from './deskState.js';
import PortalMarketing from './PortalMarketing.jsx';
import { offerReducer } from './offerDrafts.js';

const views=[
  ['overview','Overview',LayoutDashboard],['inbox','Inbox',Inbox],['pipeline','Pipeline',ClipboardList],
  ['ads','Ad performance',BarChart3],['offers','Offers',Tags],['messages','DM preview',MessagesSquare],['connections','Connections',Plug]
];
const panel='rounded-2xl border border-slate-200 bg-white';
const input='rounded-xl bg-white border border-slate-200 py-2 px-3 text-sm text-slate-700';
const button=input+' inline-flex items-center justify-center gap-2 font-medium hover:bg-slate-50 disabled:opacity-60';
const blue='inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50';
const stamp=(at,timeZone)=>new Date(at).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short',timeZone});
const cash=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2});
const source=(config,c)=>({Call:config.calls,SMS:config.chats,Instagram:config.social,Facebook:config.meta})[c];
const status=(sources,c)=>!sources[c]?.ok?'Unavailable':sources[c].partial?'Partial':'Connected';
const order=(a,b)=>Number(needs(b))-Number(needs(a))||Number(needs(b)&&b.reason==='Urgent')-Number(needs(a)&&a.reason==='Urgent')||b.at-a.at;

function Edit({row,config,close,save,writing,error}) {
  const manual=!row.id;
  const [stage,setStage]=useState(row.stage||'New');
  const [revenue,setRevenue]=useState(row.stage==='Paid'?String(row.revenue):'');
  const removing = row.stage==='Paid' && row.revenue>0 && stage!=='Paid';
  const ref=useRef(null);
  useEffect(()=>{const dialog=ref.current;dialog.showModal();return ()=>dialog.close();},[]);
  async function submit(event){
    event.preventDefault();
    if(writing)return;
    const fields=Object.fromEntries(new FormData(event.currentTarget));
    const change={...(manual?{type:'manual',channel:fields.channel,lang:fields.lang}:{type:'update',id:row.id}),
      stage,campaign:fields.campaign,resolved:fields.resolved==='on',revenue:stage==='Paid'?Number(fields.revenue):0};
    if(await save(change))close();
  }
  return <dialog ref={ref} onCancel={e=>{e.preventDefault();if(!writing)close();}} className="rounded-3xl p-0 w-[94vw] max-w-md backdrop:bg-slate-950/40 text-slate-900" aria-labelledby="editor">
    <form className="space-y-5 p-6" onSubmit={submit}>
      <div className="flex justify-between items-center"><h2 id="editor" className="text-xl font-bold tracking-tight">{manual?'Log an inquiry':row.channel+' · '+stamp(row.at,deskSetup(config).zone)}</h2>
      <button type="button" aria-label="Close" onClick={close} disabled={writing}><X size={20}/></button></div>
      {manual?<div className="grid grid-cols-2 gap-3">
        <label>Source<select name="channel" className={input+' block mt-2 w-full'}><option>Instagram</option><option>Facebook</option></select></label>
        <label>Language<select name="lang" className={input+' block mt-2 w-full'}><option value="-">Unknown</option>{deskSetup(config).languages.filter(l=>l!=='-').map(l=><option key={l}>{l}</option>)}</select></label>
      </div>:<div className="text-sm text-slate-600 flex items-center justify-between gap-2"><span>{row.reason} · {row.lang}</span>{source(config,row.channel)&&<a target="_blank" rel="noreferrer" href={source(config,row.channel)} className="flex items-center gap-1 text-blue-700">Open source <ArrowUpRight size={15}/></a>}</div>}
      {row.contact&&<dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-xl bg-slate-50 p-4 text-sm">
        {[['Name',row.contact.name||'Not given'],['Number',row.contact.number?<a className="text-blue-700 underline" href={'tel:+1'+row.contact.number.replace(/\D/g,'')}>{row.contact.number}</a>:'No confirmed callback'],
          ['About',row.contact.service],['Prefers',row.contact.times]].filter(([,v])=>v).map(([k,v])=><React.Fragment key={k}><dt className="text-slate-500">{k}</dt><dd className="min-w-0 break-words font-medium">{v}</dd></React.Fragment>)}
      </dl>}
      {row.contact&&<p className="text-sm text-slate-700">{row.contact.number
        ? 'Check the latest consent and confirmed number before calling.'
        : 'For staff review only. Do not call back or use caller ID.'}</p>}
      <label className="block text-sm font-medium">Stage<select className={input+' block mt-2 w-full'} value={stage} onChange={e=>setStage(e.target.value)}>{stages.map(s=><option key={s}>{s}</option>)}</select></label>
      {stage==='Paid'&&<label className="block text-sm font-medium">Collected (USD)<input className={input+' block mt-2 w-full'} required type="number" name="revenue" value={revenue} onChange={e=>setRevenue(e.target.value)} inputMode="decimal" min="0" max="999999.99" step="0.01"/></label>}
      {removing&&<label className="flex items-start gap-3 p-3 rounded-xl bg-amber-50 text-sm text-amber-900">
        <input required type="checkbox" className="mt-1 shrink-0 size-4 accent-amber-700"/>
        Remove {cash(row.revenue)} from collected revenue for this inquiry. This only changes JuniVo reporting.
      </label>}
      {config.offers.length>0&&<label className="block text-sm font-medium">Campaign<select className={input+' block mt-2 w-full'} name="campaign" defaultValue={row.campaign||''}>
        <option value="">Unassigned</option>{config.offers.map(o=><option key={o.code} value={o.code}>{o.code} · {o.name} × {o.n}</option>)}</select></label>}
      {!manual&&row.review&&row.channel==='SMS'&&<p className="text-sm text-slate-700">Check the latest messages for consent and the preferred reply method before contacting this client.</p>}
      {(manual||row.review)&&<label className="flex gap-2 items-center text-sm"><input type="checkbox" name="resolved" defaultChecked={row.resolved} className="size-4 accent-blue-600"/>Follow-up complete</label>}
      <p className="text-xs leading-5 text-slate-500">These changes stay in JuniVo. Saving won’t contact anyone or change a booking.</p>
      {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
      <button className={blue+' w-full'} disabled={writing}>{writing?'Saving…':manual?'Log inquiry':'Save changes'}</button>
    </form>
  </dialog>;
}

function List({rows,edit,empty,zone}){
  const [limit,setLimit]=useState(30);
  return <div>
    {!rows.length&&<p className="text-sm text-slate-500 p-7 text-center">{empty}</p>}
    {rows.slice(0,limit).map(row=>{
      const Icon=row.channel==='Call'?Phone:MessageCircle;
      return <button key={row.id} onClick={()=>edit(row)} className="flex w-full items-center gap-3 px-4 py-3.5 sm:px-5 border-t border-slate-100 hover:bg-blue-50/60 text-left">
        <span className={'shrink-0 rounded-xl p-2.5 '+(row.channel==='Call'?'text-blue-600 bg-blue-50':row.channel==='SMS'?'text-teal-700 bg-teal-50':'text-violet-600 bg-violet-50')}><Icon size={17}/></span>
        <span className="flex-1 min-w-0"><span className="block truncate font-semibold text-sm">{row.contact?.name||row.channel}{row.lang!=='-'&&<span className="ml-2 text-[11px] text-slate-500 font-medium">{row.lang}</span>}</span>
          <span className="text-xs text-slate-500">{stamp(row.at,zone)}</span>
          <span className="block text-xs mt-1 sm:hidden">{row.reason}{row.campaign&&' · '+row.campaign}</span></span>
        <span className={'hidden sm:block w-[29%] text-sm '+(needs(row)?'text-amber-800 font-medium':'text-slate-600')}>{row.reason}{row.campaign&&<span className="block text-xs text-slate-500">{row.campaign}</span>}</span>
        <span className="w-24 text-right"><span className={'inline-block text-xs font-medium py-1 px-2 rounded-md '+(needs(row)?'text-amber-800 bg-amber-50':row.resolved?'text-teal-800 bg-teal-50':'bg-slate-100 text-slate-700')}>{row.stage}</span>
          {row.stage==='Paid'&&<span className="block text-xs text-teal-700 mt-1">{cash(row.revenue)}</span>}{needs(row)&&<span className="block text-xs mt-1 text-amber-700">Follow up</span>}</span>
        <ChevronRight size={16} className="text-slate-400"/>
      </button>;
    })}
    {rows.length>limit&&<div className="p-4 text-center"><button className={button} onClick={()=>setLimit(n=>n+30)}>Show more</button></div>}
  </div>;
}

function Connections({config,sources}){
  return <div className="grid sm:grid-cols-2 gap-4">
    {[
      [config.calls?'Retell · Calls':'Phone calls',status(sources,'Call'),config.calls,(config.languages?.length>1?'Inbound calls to the English and Korean agents.':'Inbound calls to your phone agent.')+(config.calls?' Open Retell to review a call by time.':' Open a follow-up in the inbox to see who to call back.')],
      config.channels?.includes('SMS')!==false&&[config.chats?'Retell · SMS':'Text messages',status(sources,'SMS'),config.chats,'Inbound SMS conversations. Language and link status may be unavailable.'],
      config.social&&['Manychat','Manual',config.social,'Review Instagram automations in Manychat. Log an inquiry in the inbox to track its outcome.'],
      config.book&&[config.bookingSystem==='your booking system'?'Booking page':config.bookingSystem,'Manual',config.book,'Confirm bookings in '+config.bookingSystem+' and update the pipeline here. A sent link does not confirm a visit.'],
      config.meta&&['Meta Ads Manager','Manual',config.meta,'Enter daily campaign totals or import a CSV in Ad performance.'],
      config.packages&&['Package menu','Website',config.packages,'Check published package details against the booking page before advertising.']
    ].filter(Boolean).map(([name,state,url,note])=>{const Card=url?'a':'div';return <Card key={name} {...(url?{href:url,target:'_blank',rel:'noreferrer'}:{})} className={panel+' p-5 '+(url?'hover:border-blue-300':'')}>
      <div className="flex items-center justify-between gap-2 font-semibold">{name}{url&&<ArrowUpRight size={17}/>}</div>
      <div className={'mt-4 text-xs font-semibold '+(state==='Connected'?'text-teal-700':['Unavailable','Partial'].includes(state)?'text-amber-700':'text-blue-700')}>{state}</div>
      <p className="mt-2 text-sm leading-6 text-slate-600">{note}</p></Card>;})}
  </div>;
}

export default function Desk({session,logout,lang,request,expired}){
  const {config}=session;
  const {sections,channels,languages,zone}=deskSetup(config);
  const menu=views.filter(v=>sections.includes(v[0]));
  const [filters,setFilters]=useState(()=>deskState(window.history.state?.desk));
  const {days,stage,channel,language,review}=filters;
  const view=sections.includes(filters.view)?filters.view:'overview';
  const [data,setData]=useState(null);
  const [drafts,setDrafts]=useState({});
  // Retain offer work between sections, only for this signed-in workspace.
  const [offerState,dispatchOffer]=useReducer(offerReducer,{});
  useEffect(()=>{
    if (!Object.keys(drafts).length) return;
    const warn=e=>{e.preventDefault();e.returnValue='';};
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[drafts]);
  const [loading,setLoading]=useState(true);
  const [writing,setWriting]=useState(false);
  const [error,setError]=useState('');
  const [saved,setSaved]=useState(false);
  const [edit,setEdit]=useState(null);
  function changeFilters(patch) {
    const next=deskState({...filters,...patch});
    window.history.replaceState({desk:next},'');
    setFilters(next);
  }
  function go(viewName,onlyReview=false){
    const next=deskState({view:viewName,days,review:onlyReview});
    if (viewName!==view) window.history.pushState({desk:next},'');
    else window.history.replaceState({desk:next},'');
    setFilters(next);
    setSaved(false);
    window.scrollTo(0,0);
  }
  useEffect(()=>{
    function restore(event){
      setFilters(deskState(event.state?.desk));
      setEdit(null);
      setSaved(false);
    }
    window.addEventListener('popstate',restore);
    return ()=>window.removeEventListener('popstate',restore);
  },[]);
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
  const issues=['Call','SMS'].filter(c=>channels.includes(c)&&status(sources,c)!=='Connected');
  const rows=data?[...data.items,...data.manual].filter(r=>r.at>=data.asOf-days*86400000)
    .map(r=>({stage:r.link?'Link sent':'New',revenue:0,campaign:'',resolved:false,...r,...data.updates[r.id]})).sort(order):[];
  const flagged=rows.filter(needs);
  const {filtered,counts}=filterDesk(rows,filters);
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
          {menu.map(([name,label])=><option key={name} value={name}>{label}{name==='inbox'&&flagged.length?' ('+flagged.length+')':''}</option>)}
        </select>
      </label>
      <nav aria-label="Dashboard" className="hidden lg:flex flex-col overflow-y-auto gap-1 px-3 pb-3">
        {menu.map(([name,label,Icon])=><button key={name} aria-current={view===name?'page':undefined} onClick={()=>go(name)}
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
          {activity&&<select className={input} aria-label="Date range" value={days} onChange={e=>changeFilters({days:Number(e.target.value)})}>{[7,14,30].map(n=><option value={n} key={n}>Last {n} days</option>)}</select>}
          <button className={button+' h-10'} disabled={loading||writing} onClick={()=>refresh()} title="Refresh" aria-label="Refresh"><RefreshCw size={16} className={loading?'animate-spin':''}/></button>
          {activity&&data&&<button className={blue} onClick={()=>{setError('');setEdit({});}} disabled={writing||loading}><Plus size={16}/>Log inquiry</button>}
        </div>
      </header>
      {error&&!edit&&<div className="flex gap-3 items-center justify-between text-sm text-red-700 bg-red-50 rounded-xl p-4" role="alert">{error}
        <button type="button" className="font-semibold underline" onClick={()=>refresh()} disabled={writing||loading}>Refresh</button></div>}
      {saved&&<div className="fixed right-6 bottom-6 z-20 text-white flex items-center gap-2 bg-slate-900 px-5 py-3 rounded-2xl shadow-xl" role="status"><Check size={16}/>Saved</div>}
      {!data&&loading&&<div className="py-24 grid place-items-center"><LoaderCircle className="animate-spin text-blue-600" aria-label="Loading"/></div>}
      {data&&<>
        {view!=='ads'&&Object.keys(drafts).length>0&&<button className="text-sm text-blue-700 font-medium underline" onClick={()=>go('ads')}>Review unsaved ad entries ({Object.keys(drafts).length})</button>}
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
              <List rows={(flagged.length?flagged:rows).slice(0,6)} zone={zone} edit={setEdit} empty="No activity in the available records."/>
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
            {stages.map(s=><button key={s} className={'text-left rounded-xl px-3 py-3 text-xs font-medium '+(stage===s?'text-blue-700 bg-blue-50':'bg-slate-50 text-slate-600')} aria-pressed={stage===s} onClick={()=>changeFilters({stage:stage===s?'':s})}>{s}<strong className="block text-xl mt-1">{counts[s]}</strong></button>)}
          </div>}
          <div className="flex flex-wrap items-center gap-2 p-4">
            {[['channel','All channels',channels],['stage','All stages',stages],['language','All languages',languages]].map(([key,label,opts])=><select aria-label={label} key={label} value={filters[key]} onChange={e=>changeFilters({[key]:e.target.value})} className={input}><option value="">{label}</option>{opts.map(o=><option value={o} key={o}>{o==='-'?'Unknown':o}</option>)}</select>)}
            <label className="flex items-center gap-2 p-2 text-sm"><input type="checkbox" className="size-4 accent-blue-600" checked={review} onChange={e=>changeFilters({review:e.target.checked})}/>Needs follow-up</label>
            {(channel||stage||language||review)&&<button className="text-sm text-blue-700 font-medium p-2" onClick={()=>go(view)}>Clear filters</button>}
            <span className="ml-auto text-sm text-slate-500">{filtered.length} {filtered.length===1?'record':'records'}</span>
          </div>
          <List key={JSON.stringify(filters)} rows={filtered} zone={zone} edit={setEdit} empty="No matching activity. Adjust the filters or log an inquiry."/>
        </section>}
        {activity&&<p className="text-xs text-slate-500 leading-5">Updated {stamp(data.asOf,zone)} · Counts reflect interactions, including manually logged inquiries. Booking stages and payments are entered by staff. Select a record to update it or open its source.</p>}
        {view==='connections'&&<Connections config={config} sources={sources}/>}
        {['ads','offers','messages'].includes(view)&&<PortalMarketing drafts={drafts} setDrafts={setDrafts} request={request} expired={expired} key={view} view={view} config={config} rows={rows} ledger={data.ledger} save={save} writing={writing||loading} lang={lang}
          offerState={offerState} dispatchOffer={dispatchOffer}/>}
        {edit&&<Edit row={edit} config={config} close={()=>setEdit(null)} save={save} writing={writing||loading} error={error}/>}
      </>}
    </main>
  </div>;
}
