import React from 'react';
import { Phone, BookOpen, MessageSquare, UserCheck, Moon, Languages, CalendarCheck, ShieldCheck, PhoneForwarded, FileText, Mic } from 'lucide-react';
import { CALENDAR_URL } from '../config.js';
import HeroSection from '../components/HeroSection.jsx';
import ROICalculator from '../components/ROICalculator.jsx';
import { Section, SectionHeader, Placeholder, CheckList, Eyebrow } from '../components/ui.jsx';

const STEP_ICONS = [Phone, BookOpen, MessageSquare, UserCheck];
const FEATURE_ICONS = [Moon, Languages, CalendarCheck, ShieldCheck, PhoneForwarded, FileText];

const HomePage = ({ t, setPage }) => {
  const h = t.home;
  return (
    <>
      <HeroSection t={t} />

      {/* How a call goes */}
      <Section id="how-it-works" className="bg-white">
        <SectionHeader eyebrow={h.steps.eyebrow} title={h.steps.title} />
        <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {h.steps.items.map((step, i) => {
            const Icon = STEP_ICONS[i] || Phone;
            return (
              <li key={i} className="relative rounded-2xl border border-slate-200 bg-white p-6">
                <div className="mb-5 flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <span className="text-sm font-semibold text-slate-400">0{i + 1}</span>
                </div>
                <h3 className="text-lg font-semibold text-slate-900 break-keep">{step.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-slate-600 break-keep">{step.desc}</p>
              </li>
            );
          })}
        </ol>
      </Section>

      {/* Features */}
      <Section className="border-y border-slate-200 bg-slate-50">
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
        <div className="grid gap-10 rounded-3xl border border-slate-200 p-6 sm:p-10 lg:grid-cols-2 lg:gap-14">
          <div>
            <Eyebrow className="mb-3">{h.example.eyebrow}</Eyebrow>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl break-keep">{h.example.title}</h2>
            <p className="mt-4 text-slate-600 leading-relaxed break-keep">{h.example.body}</p>
            <CheckList items={h.example.points} className="mt-6" />
          </div>
          <div className="flex flex-col gap-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{h.example.resultsTitle}</p>
            <Placeholder>{h.example.resultsPlaceholder}</Placeholder>
            <Placeholder>{h.example.quotePlaceholder}</Placeholder>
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
        <div className="mx-auto max-w-5xl rounded-3xl bg-slate-900 px-6 py-14 text-center sm:px-12 sm:py-16">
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
