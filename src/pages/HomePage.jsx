import React, { useState } from 'react';
import { ArrowRight, Flower2, House, Scale, Wrench, Phone, BookOpen, MessageSquare, UserCheck, Moon, Languages, CalendarCheck, ShieldCheck, PhoneForwarded, FileText, Mic } from 'lucide-react';
import { CALENDAR_URL } from '../config.js';
import HeroSection from '../components/HeroSection.jsx';
import ROICalculator from '../components/ROICalculator.jsx';
import { Section, SectionHeader, Placeholder, CheckList, Eyebrow } from '../components/ui.jsx';

import SampleCall from '../components/SampleCall.jsx';
import english from '../data/industries.json';
import korean from '../data/industries.ko.json';

const Tooth = () => <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
  <path d="M12 4C10 4 9 2 6 3S2 8 4 12c1 3 1 9 4 9 2 0 1-7 4-7s2 7 4 7c3 0 3-6 4-9 2-4 1-8-2-9s-4 1-6 1Z"/>
</svg>;
const LINKS = [
  ['med-spa', Flower2, 'Med spas', '메디스파'],
  ['dental', Tooth, 'Dental', '치과'],
  ['real-estate', House, 'Real estate', '부동산'],
  ['personal-injury-law', Scale, 'Injury law', '상해 전문 로펌'],
  ['hvac-plumbing', Wrench, 'HVAC & plumbing', '냉난방·배관'],
];
const STEP_ICONS = [Phone, BookOpen, MessageSquare, UserCheck];
const FEATURE_ICONS = [Moon, Languages, CalendarCheck, ShieldCheck, PhoneForwarded, FileText];

const HomePage = ({ lang, t, setPage }) => {
  const h = t.home;
  const [industry, choose] = useState('med-spa');
  const [preview, setPreview] = useState(null);
  const sampleLang = preview?.page === lang ? preview.language : lang;
  const industries = sampleLang === 'ko' ? korean : english;
  const showSample = language => setPreview({ page: lang, language });
  const ko = lang === 'ko';
  return (
    <>
      <HeroSection lang={lang} t={t} onSample={showSample}/>
      <nav className="j-band" aria-label={ko ? '업종별 안내' : 'Browse by industry'}>
        <div className="j-frame j-links">
          {LINKS.map(([id, Icon, name, label]) => (
            <a key={id} href={`/industries/${id}?lang=${lang}`}>
              <Icon size={23} strokeWidth={1.8} aria-hidden="true"/>{ko ? label : name}
            </a>
          ))}
          <a href={`/industries?lang=${lang}`}>{ko ? '전체 18개 업종' : 'All 18 industries'}<ArrowRight aria-hidden="true" size={17}/></a>
        </div>
      </nav>

      <section id="how-it-works" className="j-frame j-how scroll-mt-20">
        <div>
          <Eyebrow>{h.steps.eyebrow}</Eyebrow>
          <h2 className="j-title">{h.steps.title}</h2>
          <ol className="j-steps">
            {h.steps.items.map((step, i) => {
              const Icon = STEP_ICONS[i];
              return <li key={i}>
                <span><Icon size={20} aria-hidden="true"/></span>
                <div>
                  <h3 className="font-semibold text-slate-900">{step.title}</h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-slate-600">{step.desc}</p>
                </div>
              </li>;
            })}
          </ol>
        </div>
        <div id="sample" className="min-w-0 scroll-mt-28">
          <div className="j-fields">
            <label>{ko ? '업종' : 'Industry'}
              <select value={industry} onChange={e => choose(e.target.value)}>
                {industries.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label>{ko ? '예시 언어' : 'Sample language'}
              <select value={sampleLang} onChange={e => showSample(e.target.value)}>
                <option value="en">English</option>
                <option value="ko">한국어</option>
              </select>
            </label>
          </div>
          <div lang={sampleLang}>
            <SampleCall key={industry + sampleLang} industry={industries.find(item => item.id === industry)} lang={sampleLang} compact/>
          </div>
        </div>
      </section>

      {/* Features */}
      <Section className="bg-gradient-to-br from-blue-50 to-teal-50">
        <SectionHeader eyebrow={h.features.eyebrow} title={h.features.title} />
        <div className="grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {h.features.items.map((f, i) => {
            const Icon = FEATURE_ICONS[i] || ShieldCheck;
            return (
              <div key={i} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-teal-600">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-semibold text-slate-900 break-keep">{f.title}</h3>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-slate-600 break-keep">{f.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </Section>

      {/* Example customer */}
      <Section className="bg-white">
        <div className="grid gap-10 rounded-3xl bg-gradient-to-br from-[#fff0e9] via-[#fff4f3] to-[#f1eaff] p-6 sm:p-10 lg:grid-cols-2 lg:gap-14">
          <div>
            <Eyebrow className="mb-3">{h.example.eyebrow}</Eyebrow>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl break-keep">{h.example.title}</h2>
            <p className="mt-4 text-slate-600 leading-relaxed break-keep">{h.example.body}</p>
          </div>
          <div className="rounded-2xl bg-white/80 p-6 self-center">
            <CheckList items={h.example.points} />
          </div>
        </div>
      </Section>

      {/* ROI estimate */}
      <Section id="roi" className="bg-slate-50 border-y border-slate-200">
        <ROICalculator t={t} />
      </Section>

      {/* FAQ */}
      <Section id="faq" className="bg-white">
        <SectionHeader title={h.faq.title} />
        <div className="divide-y divide-slate-200 border-y border-slate-200">
          {h.faq.items.map((item, i) => (
            <details key={i} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 font-semibold text-slate-900 break-keep">
                {item.q}
                <span className="text-xl font-normal text-slate-400 transition-transform group-open:rotate-45" aria-hidden="true">+</span>
              </summary>
              <div className="mt-3 max-w-3xl text-slate-600 leading-relaxed break-keep">
                {item.placeholder ? (
                  <Placeholder>{item.placeholder}</Placeholder>
                ) : item.link ? (
                  <button type="button" onClick={() => setPage(item.link)} className="text-left text-blue-700 underline underline-offset-2 hover:text-blue-900">
                    {item.a}
                  </button>
                ) : (
                  <p>{item.a}</p>
                )}
              </div>
            </details>
          ))}
        </div>
      </Section>

      {/* CTA */}
      <section className="px-5 pb-20 sm:px-6 sm:pb-24">
        <div className="mx-auto max-w-6xl rounded-3xl j-sample px-6 py-14 text-center sm:px-12 sm:py-16">
          <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl break-keep">{h.cta.title}</h2>
          <p className="mx-auto mt-4 max-w-xl text-lg text-slate-300 break-keep">{h.cta.subtitle}</p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a
              href={CALENDAR_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-white px-7 py-3 font-semibold text-slate-900 transition-colors hover:bg-slate-100"
            >
              {h.cta.btn}
            </a>
            <a href="#demo" className="inline-flex items-center gap-2 rounded-full border border-slate-600 px-7 py-3 font-semibold text-white transition-colors hover:border-slate-400">
              <Mic size={16} aria-hidden="true" /> {h.cta.demoBtn}
            </a>
          </div>
        </div>
      </section>
    </>
  );
};

export default HomePage;
