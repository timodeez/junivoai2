import React, { useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { examplesFor } from '../data/sampleCalls.js';

export default function SampleCall({industry, lang, compact=false}) {
  const t = (en,ko) => lang==='ko'?ko:en;
  const calls=examplesFor(industry, lang);
  const [choice, select]=useState(0);
  const [expanded, expand]=useState(false);
  const {lines,next}=calls[choice];
  const shown = expanded || !compact ? lines : lines.slice(0,2);
  return <section className="min-w-0 rounded-[1.75rem] j-sample p-5 text-white shadow-lg sm:p-7">
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-violet-200">{t('Sample conversation','통화 예시')}</p>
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
        className={'rounded-full px-3 py-2 text-xs font-semibold focus-visible:outline-offset-4 '+(choice===i?'bg-white text-[#211b48]':'bg-white/10 text-sky-100 hover:bg-white/20')}>{label}</button>)}
    </div>
    <div aria-live="polite" aria-atomic="true">
      <ol lang={lang} className="my-6 space-y-3">
        {shown.map(({who,text},i)=><li key={i} className={'max-w-[91%] rounded-2xl px-4 py-3 text-[15px] break-keep leading-6 '+(who==='agent'?'rounded-tl-sm bg-white text-slate-900':'ml-auto rounded-tr-sm bg-[#514484] text-white')}>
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
