import React, { useRef, useState } from 'react';
import { changeDraft, formValues, isStale } from './ledgerDrafts.js';
import { offerDraft } from './offerDrafts.js';
import { ArrowUpRight, Copy, Download, Upload } from 'lucide-react';

const card = 'min-w-0 rounded-2xl border border-slate-200 bg-white p-5';
const title = 'text-base font-semibold text-slate-900';
const note = 'text-sm leading-5 text-slate-500';
const button = 'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50';
const primary = 'inline-flex items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50';
const input = 'mt-1 block w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500';
const money = n => n.toLocaleString('en-US', {style:'currency', currency:'USD', minimumFractionDigits:Number.isInteger(n) ? 0 : 2, maximumFractionDigits:2});
const today = (timeZone='America/Los_Angeles') => new Intl.DateTimeFormat('sv-SE', {timeZone}).format(new Date());
const metrics = ['spend','inquiries','booked','showed','paid','revenue'];
const columns = ['date','code', ...metrics];
const labels = ['Date','Code','Spend','Inquiries','Booked','Showed','Paid','Collected'];
const dollar = key => key === 'spend' || key === 'revenue';
const keyFor = row => row.date + '/' + row.code;

function Link({href, children}) {
  return typeof href === 'string' && /^https:\/\//i.test(href)
    ? <a className={button} target="_blank" rel="noopener noreferrer" href={href}>{children}<ArrowUpRight size={15}/></a> : null;
}

// Only accept the aggregate template. Quoted fields cannot contain commas or newlines.
function validate(raw, offers, zone) {
  const {date, code} = raw;
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0,10) !== date || date > today(zone)) throw Error('Use a valid date through today.');
  if (!offers.some(o => o.code === code)) throw Error('Choose a listed campaign code.');
  const row = {date, code};
  for (const k of metrics) {
    if (!(dollar(k) ? /^\d{1,6}(?:\.\d{1,2})?$/ : /^\d{1,6}$/).test(raw[k])) {
      throw Error('Enter nonnegative numbers up to six whole digits. Use whole counts and USD with up to two decimals.');
    }
    row[k] = Number(raw[k]);
  }
  if (row.paid > row.showed || row.showed > row.booked || row.booked > row.inquiries) {
    throw Error('Paid cannot exceed showed, showed cannot exceed booked, and booked cannot exceed inquiries.');
  }
  return row;
}

function readCsv(text, offers, zone) {
  const lines = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  const cells = line => line.split(',').map(s => s.trim().replace(/^"([^"]*)"$/, '$1'));
  if (cells(lines.shift()).join(',').toLowerCase() !== columns.join(',') || !lines.length || lines.length > 90) {
    throw Error('Use the template with its exact eight columns and 1–90 daily rows.');
  }
  const seen = new Set();
  return lines.map((line, i) => {
    try {
      const values = cells(line);
      if (values.length !== columns.length) throw Error('Expected eight columns.');
      const row = validate(Object.fromEntries(columns.map((k,j) => [k, values[j]])), offers, zone);
      if (seen.has(keyFor(row))) throw Error('Duplicate date and campaign code.');
      seen.add(keyFor(row));
      return row;
    } catch (error) { throw Error('Row ' + (i+2) + ' · ' + error.message); }
  });
}

function download(list) {
  const csv = [columns.join(','), ...list.map(row => columns.map(k => row[k]).join(','))].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv + '\r\n'], {type:'text/csv;charset=utf-8'}));
  a.download = list.length ? 'daily-campaigns.csv' : 'campaign-template.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function Table({entries, edit}) {
  return <div className="mt-4 max-h-80 overflow-auto">
    <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
      <thead className="sticky top-0 bg-slate-50 text-slate-600"><tr>
        {labels.map(l => <th key={l} className="px-3 py-2 font-medium">{l}</th>)}{edit && <th aria-label="Edit" />}
      </tr></thead>
      <tbody>{entries.map(r => <tr key={keyFor(r)} className="border-b border-slate-100">
        {columns.map(k => <td className="px-3 py-3" key={k}>{dollar(k) ? money(r[k]) : r[k]}</td>)}
        {edit && <td><button type="button" onClick={() => edit(r)} className="p-2 font-semibold text-blue-600">Edit</button></td>}
      </tr>)}</tbody>
    </table>
  </div>;
}

function Ads({config, ledger, save, writing, drafts, setDrafts}) {
  const { offers } = config;
  const [filter, setFilter] = useState('');
  const [date, setDate] = useState(() => today(config.timeZone));
  const [code, setCode] = useState(offers[0]?.code || '');
  const [staged, stage] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const form = useRef(null);
  const existing = ledger.find(r => r.date === date && r.code === code);
  const id = keyFor({date,code});
  const draft = drafts[id];
  const values = draft?.values ?? formValues(existing);
  const stale = isStale(draft,existing);
  const draftIds = Object.keys(drafts);
  function discard() {
    setDrafts(prev=>{const next={...prev};delete next[id];return next;});
    setError('');
  }
  function selectCampaign(next) {
    setFilter(next);
    if(next)setCode(next);
    setError('');
  }
  const entries = ledger.filter(r => !filter || r.code === filter).sort((a,b) => b.date.localeCompare(a.date));
  const sum = k => entries.reduce((n,r) => n + r[k], 0);
  const spend = sum('spend'), revenue = sum('revenue'), paid = sum('paid');
  const costs = (a,b) => b ? money(a/b) : '—';
  const cards = [['Ad spend',money(spend)],['Collected',money(revenue)],['Cost per inquiry',costs(spend,sum('inquiries'))],['Cost per sale',costs(spend,paid)]];
  const codes = offers.map(o => <option key={o.code} value={o.code}>{o.code} · {o.name} × {o.n}</option>);
  const readOnly = config.writable === false;
  const locked = readOnly || writing || loading;
  function edit(row) {
    setDate(row.date); setCode(row.code); setError('');
    if(filter)setFilter(row.code);
    form.current?.scrollIntoView({block:'center'});
  }
  async function submit(event) {
    event.preventDefault();
    if (locked || stale || staged.length) return;
    setError('');
    let row;
    try { row = validate({...Object.fromEntries(new FormData(event.currentTarget)),date,code}, offers, config.timeZone); }
    catch (err) { setError(err.message); return; }
    if(await save({type:'ledger',entries:[row]}))discard();
  }
  async function upload(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file || locked) return;
    setLoading(true); setError(''); stage([]);
    try {
      if (file.size > 64000) throw Error('Use an aggregate CSV under 64 KB.');
      stage(readCsv(await file.text(), offers, config.timeZone));
    } catch (err) { setError(err instanceof DOMException ? 'Could not read the CSV.' : err.message); }
    finally { setLoading(false); }
  }
  return <div className="min-w-0 space-y-4">
    <section className={card}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className={title}>Campaign totals</h2><p className={note}>All dates · Daily ledger only. Pipeline records are tracked separately.</p></div>
        <div className="flex max-w-full flex-wrap items-center gap-2">
          <select aria-label="Campaign filter" className={input + ' sm:w-auto'} value={filter} disabled={writing || loading || !!staged.length} onChange={e => selectCampaign(e.target.value)}><option value="">All campaigns</option>{codes}</select>
          <Link href={config.meta}>Ads Manager</Link>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(([k,v]) => <div className="rounded-xl bg-slate-50 p-3" key={k}><p className={note}>{k}</p><strong className="break-words text-xl tabular-nums text-slate-900">{entries.length ? v : '—'}</strong></div>)}
      </div>
      <p className="mt-3 text-sm text-slate-600">{entries.length ? sum('inquiries')+' inquiries · '+sum('booked')+' booked · '+sum('showed')+' showed · '+paid+' paid · '+(spend ? (revenue/spend).toFixed(2)+'× ROAS' : 'ROAS unavailable') : 'No reported results for this selection.'}</p>
    </section>
    <section className={card}>
      <h2 className={title}>Daily ledger{readOnly && ' · Read-only'}</h2>
      {readOnly ? <p className={note}>This version is read-only. Entry, editing and CSV import are unavailable.</p> :
        <p className={note}>Group by first inquiry date in your local time. Verify bookings and payments in {config.bookingSystem}. Matching dates and codes replace the entire row.</p>}
      {draftIds.length>0&&<div className="mt-3 rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-950">
        <p>Unsaved entries stay here while you switch sections. Save before reloading or signing out.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {draftIds.map(key=><button key={key} disabled={locked} aria-pressed={id===key} className={id===key?primary:button} onClick={()=>{
            const [date,code]=key.split('/'); edit({date,code});
          }}>{key.replace('/',' · ')}</button>)}
        </div>
      </div>}
      {stale&&<p role="alert" className="mt-3 text-sm text-amber-800">Someone updated this row. Copy your values before discarding the draft to review the latest totals.</p>}
      {!readOnly && <form ref={form} onSubmit={submit} className="mt-4">
        <fieldset disabled={locked || staged.length > 0} className="grid min-w-0 grid-cols-2 gap-3 text-sm font-medium text-slate-700 sm:grid-cols-4">
          <label className="min-w-0">Date<input required type="date" className={input} max={today(config.timeZone)} value={date} onChange={e=>{setDate(e.target.value);setError('');}}/></label>
          <label className="min-w-0">Campaign<select className={input} required value={code} onChange={e=>{setCode(e.target.value);if(filter)setFilter(e.target.value);setError('');}}>{codes}</select></label>
          {metrics.map((k,i) => <label key={k} className="min-w-0">{labels[i+2]}{dollar(k) && ' ($)'}<input className={input} type="number" required name={k} disabled={!date || !code || stale} inputMode={dollar(k)?'decimal':'numeric'} min="0" step={dollar(k) ? '0.01' : '1'} value={values[k]} onChange={e=>{
              const value=e.target.value;
              setDrafts(prev=>changeDraft(prev,id,existing,k,value));
              setError('');
            }}/></label>)}
          <button disabled={!code || !date || stale} type="submit" className={primary}>{existing ? 'Update row' : 'Save row'}</button>
          {draft&&<button className={button} type="button" onClick={discard}>Discard draft</button>}
        </fieldset>
      </form>}
      {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
        <button className={button} onClick={() => download([])}><Download size={15}/>Template</button>
        {!readOnly && <label className={button + ' relative cursor-pointer focus-within:ring-2'}><Upload size={15}/>Import CSV<input className="sr-only" type="file" accept=".csv,text/csv" disabled={locked || staged.length>0 || draftIds.length>0} onChange={upload}/></label>}
        <button className={button} disabled={!entries.length} onClick={() => download(entries)}><Download size={15}/>Export selection</button>
      </div>
      {!!draftIds.length&&<p className={note+' mt-2'}>Save or discard your drafts to import a CSV.</p>}
      {!readOnly && <p className={note + ' mt-2'}>Use the aggregate template only, up to 90 rows. Enter 0 for empty metrics. Exclude names, contact details and message text.</p>}
      {!readOnly && staged.length > 0 ? <div className="mt-4 rounded-xl bg-blue-50 p-3">
        <h3 className={title}>Review {staged.length} rows · {staged.filter(s => ledger.some(r => keyFor(r)===keyFor(s))).length} replacements</h3>
        <Table entries={staged}/>
        <div className="mt-3 flex gap-2">
          <button className={primary} disabled={locked} onClick={async () => { if (await save({type:'ledger',entries:staged})) {stage([]);setFilter('');} }}>Confirm import</button>
          <button className={button} disabled={locked} onClick={() => stage([])}>Cancel</button>
        </div>
      </div> : entries.length > 0 && <Table entries={entries} edit={readOnly ? undefined : edit}/>}
    </section>
  </div>;
}

function Offers({config, lang, request, expired, state, dispatch}) {
  const [copied, setCopied] = useState('');
  const offer = config.offers.find(o=>o.code===state.code) ?? config.offers[0];
  if (!offer) return <section className={card}>No offers configured.</section>;
  const {name, price, n, word, code} = offer;
  const bilingual = config.languages?.includes('KO') !== false;
  const language = bilingual ? state.language ?? (/^ko/i.test(lang) ? 'ko' : 'en') : 'en';
  const ko = language==='ko';
  const {key, cost, margin, intro, original, warning} = offerDraft(state, code, language);
  const drafting = state.pending===key;
  function change(action) { setCopied(''); dispatch(action); }
  async function generate() {
    if (state.pending) return;
    change({type:'start', key});
    try {
      const result = await request('draft',{offer:code, language});
      dispatch({type:'success', key, intro:result.intro});
    } catch(error) {
      if (error.status===401) return expired();
      dispatch({type:'failure', key, warning:[429,409].includes(error.status)
        ? 'Wait 30 seconds between drafts. The team can request up to 20 per Pacific day.'
        : 'Couldn’t generate a new opening. Your current draft is still available.'});
    }
  }
  const template = ko
    ? config.clinic + '의 ' + name + ' ' + n + '회 패키지는 총 ' + money(price) + '입니다. 패키지 구성과 예약 방법이 궁금하시면 메시지로 ' + word + '를 보내 주세요.'
    : name + ' at ' + config.clinic + ' · ' + n + ' sessions for ' + money(price) + ' total. Message ' + word + ' for package details and booking options.';
  const copy = intro && !original ? intro+'\n\n'+template : template;
  const limit = price * (1-Number(margin)/100) - Number(cost);
  return <div className="min-w-0 space-y-4">
    <section className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className={title}>Offer drafts</h2><p className={note}>Website prices · Verify the matching package and checkout total with staff before promotion.</p></div>
        <Link href={config.packages}>Package menu</Link>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {config.offers.map(o => <button key={o.code} aria-pressed={code===o.code} className={'rounded-xl border p-4 text-left '+(code===o.code ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:bg-slate-50')} onClick={() => change({type:'select', code:o.code})}>
          <span className="text-xs font-semibold text-blue-700">{o.code} · {o.word}</span>
          <strong className="mt-1 block text-base text-slate-900">{o.name}</strong>
          <span className={note}>{o.n} sessions · {money(o.price)} total</span>
        </button>)}
      </div>
      {bilingual&&<div className="mt-5 flex flex-wrap gap-2">{['English','한국어'].map((l,i) => <button key={l} aria-pressed={ko===!!i} className={ko===!!i ? primary : button} onClick={() => change({type:'language', language:i?'ko':'en'})}>{l}</button>)}</div>}
      <p className={note+' mt-2'}>Drafts and costs stay with each offer until you reload or sign out.</p>
      {config.draftsEnabled&&<div className="mt-4 space-y-2">
        <div className="flex flex-wrap gap-2">
          <button className={button} disabled={!!state.pending} onClick={generate}>{drafting?'Writing…':state.pending?'Another draft is in progress…':'Draft a new opening'}</button>
          {intro&&<button className={button} disabled={drafting} onClick={()=>change({type:'toggle', key})}>{original?'Show draft':'Use original'}</button>}
        </div>
        <p className={note}>Uses OpenAI API credits. Only the public product name and language are sent. Review the draft before use. Nothing is published.</p>
        {warning&&<p role="alert" className="text-sm text-amber-800">{warning}</p>}
      </div>}
      <p role="status" lang={ko?'ko':'en'} className="whitespace-pre-line my-4 rounded-xl bg-slate-50 p-4 leading-7 text-slate-800">{copy}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button className={button} disabled={drafting} onClick={async () => {try {await navigator.clipboard.writeText(copy); setCopied({copy,message:'Copied'});} catch {setCopied({copy,message:'Select the text above to copy.'});}}}><Copy size={15}/>Copy draft</button>
        <Link href={config.meta}>Ads Manager</Link><span role="status" className={note}>{copied?.copy===copy && copied.message}</span>
      </div>
    </section>
    <section className={card}>
      <h2 className={title}>Maximum ad spend per sale</h2>
      <p className={note}>Scenario only. Include the full cost of every visit. Adjust the example contribution target as needed.</p>
      <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <label>Delivery cost ($)<input className={input} type="number" min="0" step="0.01" value={cost} onChange={e => dispatch({type:'scenario', code, field:'cost', value:e.target.value})}/></label>
        <label>Target contribution (%)<input className={input} type="number" min="0" max="100" value={margin} onChange={e => dispatch({type:'scenario', code, field:'margin', value:e.target.value})}/></label>
      </div>
      <p className="mt-3 text-sm font-medium">{!cost || !margin || +cost<0 || +margin<0 || +margin>100 ? 'Enter delivery cost and a target of 0–100%.' : limit>0 ? money(limit)+' per paid sale at full package price.' : 'No room for ad spend at this target.'}</p>
    </section>
  </div>;
}

function Messages({config}) {
  const [step, go] = useState('start');
  const [language, setLanguage] = useState('en');
  const ko = language === 'ko';
  const {clinic,phone,offers,igCopy} = config;
  const keywords = ['BOOK','예약', ...offers.map(o => o.word)];
  const labels = ko ? ['새 예약하기','기존 예약 확인','패키지 가격','전체 패키지 보기'] : ['Book a visit','Manage appointment','Package prices','Full package list'];
  const welcome = igCopy?.welcome || 'Welcome to ' + clinic + '! Choose a language for booking or staff help. Please keep medical details out of DMs.\n\n안녕하세요! ' + clinic + ' 자동 안내입니다. 예약 및 직원 문의는 아래에서 언어를 선택해 주세요. 건강 정보는 DM으로 보내지 마세요.';
  const menu = igCopy?.[language]?.[0] || (ko ? '새 예약을 하거나 기존 예약을 확인하실 수 있어요. 예약 확정 및 변경은 Boulevard에서 진행해 주세요.\n\n직원 문의 ' : 'Choose a new visit or manage an existing appointment. Boulevard confirms your booking. Nothing has been booked or changed here.\n\nFor staff help, call ') + phone;
  const prices = igCopy?.[language]?.[1] || offers.map(o => o.name + ' · ' + o.n + (ko?'회 총 ':' visits for ') + money(o.price)).join('\n') + (ko ? '\n\n결제 전 패키지 구성과 금액을 직원에게 확인해 주세요. ' : '\n\nConfirm terms and totals with staff before paying. ') + phone;
  return <div className="grid min-w-0 gap-4 lg:grid-cols-2">
    <section className={card}>
      <h2 className={title}>Instagram menu preview</h2>
      <p className={note}>Exact message · {keywords.join(' · ')}</p>
      <p className="my-4 whitespace-pre-line rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-800">{step==='start' ? welcome : step==='menu' ? menu : prices}</p>
      <div className="flex flex-wrap gap-2">
        {step==='start' ? ['English','한국어'].map((l,i) => <button key={l} className={button} onClick={() => {setLanguage(i?'ko':'en'); go('menu');}}>{l}</button>) :
          <><Link href={config.book}>{labels[0]}</Link>
            {step==='menu' ? <><Link href={config.manage}>{labels[1]}</Link><button className={button} onClick={() => go('prices')}>{labels[2]}</button></> : <Link href={config.packages}>{labels[3]}</Link>}
            <button className="px-2 text-sm font-medium text-blue-600" onClick={() => go('start')}>Start over</button>
          </>}
      </div>
      <p className={note + ' mt-4'}>Preview only. Buttons open the linked sites. No reply or appointment is sent from here.</p>
    </section>
    <section className={card}>
      <h2 className={title}>Staff follow-up</h2>
      <ol className="my-4 list-decimal space-y-3 pl-5 text-sm leading-6 text-slate-700">
        <li>Review free-text DMs and staff requests in Manychat. Pause automation there before taking over.</li>
        <li>Log one inquiry per conversation. Keep names, contact details and health information in the original inbox.</li>
        <li>Check the referring ad before assigning a campaign. A keyword alone does not prove paid traffic.</li>
        <li>Verify prices and package terms before payment. Confirm bookings and collected revenue in {config.bookingSystem}.</li>
      </ol>
      <Link href={config.social}>Open Manychat</Link>
    </section>
  </div>;
}

export default function PortalMarketing({view,config,ledger=[],save,writing,lang,request,expired,drafts,setDrafts,offerState,dispatchOffer}) {
  if (view === 'ads') return <Ads config={config} ledger={ledger} save={save} writing={writing} drafts={drafts} setDrafts={setDrafts}/>;
  if (view === 'offers') return <Offers config={config} lang={lang} request={request} expired={expired} state={offerState} dispatch={dispatchOffer}/>;
  if (view === 'messages') return <Messages config={config}/>;
  return null;
}
