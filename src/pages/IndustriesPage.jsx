import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Building2, HeartPulse, Scale, Sparkles, ClipboardCheck, Search, X } from 'lucide-react';
import { CALENDAR_URL } from '../config.js';
import { CheckList, Container } from '../components/ui.jsx';
import english from '../data/industries.json';
import korean from '../data/industries.ko.json';
import { examplesFor } from '../data/sampleCalls.js';

const icons = { health: HeartPulse, legal: Scale, home: Building2, luxury: Sparkles };
const groups = [...new Set(english.map(i => i.group))];
const directory = lang => lang === 'ko' ? korean : english;
const searchText = new Map(english.map(i => {
  const ko = korean.find(k => k.id === i.id);
  return [i.id, [i.id, i.name, i.headline, i.body, ko.name, ko.headline, ko.body].join(' ').toLowerCase()];
}));

function SampleCall({industry, lang, compact=false}) {
  const t = (en,ko) => lang==='ko'?ko:en;
  const calls=examplesFor(industry, lang);
  const [choice, select]=useState(0);
  const [expanded, expand]=useState(false);
  const {lines,next}=calls[choice];
  const shown = expanded || !compact ? lines : lines.slice(0,2);
  return <section className="min-w-0 rounded-[1.75rem] bg-[#0c2149] p-5 text-white shadow-lg sm:p-7">
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-sky-200">{t('Sample conversation','통화 예시')}</p>
        <h2 className="mt-1 text-lg font-semibold" lang={lang}>{industry.name}</h2>
      </div>
      <svg aria-hidden="true" className="hidden shrink-0 sm:block" width="90" height="32" viewBox="0 0 104 32">
        {[3,6,11,5,16,23,11,8,13,25,29,17,11,6,4,8,14,18,8,5,13,19,13,6,3].map((h,i)=>
          <path key={i} d={'M'+(3+i*4)+' '+(16-h/2)+'v'+h} stroke={i<17?'#7dd3fc':'#647cb0'} strokeWidth="2" strokeLinecap="round"/>
        )}
      </svg>
    </div>
    <div role="group" aria-label={t('Choose a scenario','예시 선택')} className="mt-5 flex flex-wrap gap-2">
      {calls.map(({label},i)=><button key={label} lang={lang} type="button" aria-pressed={choice===i}
        onClick={()=>{select(i);expand(false);}}
        className={'rounded-full px-3 py-2 text-xs font-semibold focus-visible:outline-offset-4 '+(choice===i?'bg-white text-[#0c2149]':'bg-white/10 text-sky-100 hover:bg-white/20')}>{label}</button>)}
    </div>
    <div aria-live="polite" aria-atomic="true">
      <ol lang={lang} className="my-6 space-y-3">
        {shown.map(({who,text},i)=><li key={i} className={'max-w-[91%] rounded-2xl px-4 py-3 text-[15px] break-keep leading-6 '+(who==='agent'?'rounded-tl-sm bg-white text-slate-900':'ml-auto rounded-tr-sm bg-[#264271] text-white')}>
          <span className="sr-only">{who==='agent'?'JuniVo AI: ':t('Caller: ','고객: ')}</span>{text}
        </li>)}
      </ol>
      {compact && lines.length>2 && <button type="button" className="mb-4 text-sm font-medium text-sky-200 underline underline-offset-4"
        aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?t('Show less','접기'):t('Read the full exchange','전체 대화 보기')}</button>}
      <div className="flex gap-3 border-t border-blue-200/20 pt-5">
        <ClipboardCheck size={19} className="mt-0.5 shrink-0 text-teal-300" aria-hidden="true"/>
        <div><p className="text-sm font-semibold text-teal-200">{t('Staff follow-up','담당자 확인 사항')}</p>
          <p lang={lang} className="mt-1 text-sm leading-6 text-blue-50">{next}</p>
        </div>
      </div>
    </div>
    <p className="mt-5 text-xs leading-5 text-blue-200">{t('Fictional example. No call, recording or message is sent.','가상의 대화입니다. 실제 통화, 녹음, 메시지 발송은 없습니다.')}</p>
  </section>;
}

function Directory({lang, copy, link, omit}) {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const t=(en,ko)=>lang==='ko'?ko:en;
  const term=query.trim().toLowerCase();
  const matches=directory(lang).filter(i=>i.id!==omit && (filter==='all'||i.group===filter) &&
    (searchText.get(i.id).includes(term) || copy.groups[i.group].toLowerCase().includes(term)));
  return <section id="industries" className="mt-16 scroll-mt-24 lg:mt-24">
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <h2 className="text-3xl font-semibold tracking-tight">{omit?t('Other industries','다른 업종'):t('Find your industry','업종 찾기')}</h2>
      <label className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 focus-within:ring-2 focus-within:ring-blue-600 sm:w-72">
        <Search size={18} aria-hidden="true" className="text-slate-500"/>
        <input type="search" aria-label={t('Search industries','업종 검색')} value={query}
          placeholder={t('Search industries','업종 검색')} onChange={e=>setQuery(e.target.value)} className="min-w-0 flex-1 bg-transparent outline-none"/>
      </label>
    </div>
    <div role="group" aria-label={t('Industry group','업종 분류')} className="flex flex-wrap gap-2">
      {['all', ...groups].map(id=><button type="button" key={id} aria-pressed={filter===id} onClick={()=>setFilter(id)}
        className={'rounded-full px-4 py-2 text-sm font-medium '+(id===filter?'bg-blue-600 text-white':'bg-slate-100 text-slate-700 hover:bg-blue-50')}>
        {id==='all'?copy.all:copy.groups[id]}</button>)}
    </div>
    <p className="mt-5 text-sm text-slate-600" role="status">{matches.length}{t(matches.length===1?' industry':' industries','개 업종')}</p>
    {!matches.length && <button type="button" onClick={()=>{setFilter('all');setQuery('');}} className="mt-4 inline-flex items-center gap-2 text-blue-700">
      <X size={16}/>{t('Clear search and filters','검색 및 필터 초기화')}</button>}
    <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" lang={lang}>
      {matches.map(i=>{
        const Icon=icons[i.group];
        return <li key={i.id}>
          <a {...link('industries/'+i.id)} className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-6 transition-colors hover:border-blue-400 focus-visible:outline-blue-600">
            <div className="flex items-center justify-between">
              <span className="rounded-xl bg-blue-50 p-3 text-blue-700"><Icon size={20} aria-hidden="true"/></span>
              <ArrowRight size={18} className="text-slate-400 group-hover:text-blue-700" aria-hidden="true"/>
            </div>
            <span className="mt-5 text-sm font-medium text-blue-700">{i.name}</span>
            <span className="mt-2 break-keep text-lg font-semibold leading-snug text-slate-900">{i.headline}</span>
          </a>
        </li>;
      })}
    </ul>
  </section>;
}

export default function IndustriesPage({ t, lang, slug, setPage }) {
  const copy=t.industries;
  const tx=(en,ko)=>lang==='ko'?ko:en;
  const industries=directory(lang);
  const industry=industries.find(i=>i.id===slug);
  const featured=industry || industries.find(i=>i.id==='luxury-car-rental');
  const link = page => ({
    href: '/'+page+'?lang='+lang,
    onClick(e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
      e.preventDefault();
      setPage(page);
    },
  });
  useEffect(()=>{
    document.title=(industry?.name || copy.title)+' | JuniVo Ai';
  },[industry,copy]);
  return <div lang={lang} className="bg-gradient-to-b from-[#eff5ff] via-white to-white pb-24 pt-28 sm:pt-36">
    <Container>
      <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-14">
        <div className="lg:pt-6">
          {industry ? <a {...link('industries')} className="mb-7 inline-flex items-center gap-2 text-sm font-semibold text-blue-700"><ArrowLeft size={16}/>{copy.all}</a>
            : <p className="text-sm font-semibold text-blue-700">{tx('24/7 reception across 18 industries','18개 업종을 위한 24시간 전화 응대')}</p>}
          <div lang={lang}>
            {industry && <p className="text-sm font-semibold text-blue-700">{industry.name}</p>}
            <h1 className="mt-4 break-keep text-4xl font-bold leading-[1.08] tracking-[-.04em] sm:text-5xl lg:text-[3.4rem]">
              {industry?.headline || tx('What does your next caller need?','다음 전화에는 어떤 도움이 필요할까요?')}
            </h1>
            <p className="mt-6 max-w-lg break-keep text-lg leading-8 text-slate-600">{industry?.body ||
              tx('Choose a business and try three conversations. See the first question JuniVo asks, what it can answer and what your staff should check next.','업종마다 세 가지 통화 예시를 살펴보세요. AI가 묻고 답하는 내용과 담당자가 확인할 사항을 구분해 보여드립니다.')}</p>
            {industry&&<CheckList items={industry.bullets} className="mt-7"/>}
          </div>
          {copy.sampleLanguage && <p className="mt-4 text-sm text-slate-600">{copy.sampleLanguage}</p>}
          <div className="mt-8 flex flex-wrap items-center gap-5">
            {!industry && <a href="#industries" className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700">{copy.browse}<ArrowRight size={17}/></a>}
            <a href={CALENDAR_URL} target="_blank" rel="noreferrer"
              className={'inline-flex items-center gap-2 text-sm font-semibold '+(industry?'rounded-full bg-blue-600 px-5 py-3 text-white hover:bg-blue-700':'text-blue-700')}>{copy.cta}<ArrowRight size={17}/></a>
          </div>
        </div>
        <SampleCall key={industry?.id || 'all'} industry={featured} lang={lang} compact={!industry}/>
      </div>
      <Directory key={slug || 'all'} lang={lang} copy={copy} link={link} omit={industry?.id}/>
    </Container>
  </div>;
}
