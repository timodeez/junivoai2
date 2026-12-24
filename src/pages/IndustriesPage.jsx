import React from 'react';
import { ArrowLeft, ArrowRight, Building2, HeartPulse, PhoneCall, Scale, Sparkles } from 'lucide-react';
import { CALENDAR_URL } from '../config.js';
import { CheckList, Container, PageHeader } from '../components/ui.jsx';
import industries from '../data/industries.json';

const icons = { health: HeartPulse, legal: Scale, home: Building2, luxury: Sparkles };
const groups = [...new Set(industries.map((i) => i.group))];

const Cta = ({ children }) => (
  <a href={CALENDAR_URL} target="_blank" rel="noopener noreferrer"
    className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-6 py-3.5 font-semibold text-white hover:bg-blue-700">
    {children}<ArrowRight size={18} aria-hidden="true" />
  </a>
);

// The sample calls and industry copy are English for now; the frame around them is translated.
const IndustriesPage = ({ t, lang, slug, setPage }) => {
  const copy = t.industries;
  const link = (page) => ({
    href: '/' + page + '?lang=' + lang,
    onClick: (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault();
      setPage(page);
    },
  });
  const industry = industries.find((i) => i.id === slug);
  const note = lang === 'en' ? null : <p className="mb-8 rounded-xl bg-slate-50 px-4 py-3 text-center text-sm text-slate-600">{copy.englishOnly}</p>;

  if (!industry) {
    return (
      <div className="pt-28 sm:pt-36 pb-20">
        <Container>
          <PageHeader title={copy.title} lead={copy.subtitle} />
          {note}
          {groups.map((group) => {
            const Icon = icons[group];
            return (
              <section key={group} className="mb-12" aria-labelledby={'group-' + group}>
                <h2 id={'group-' + group} className="mb-5 flex items-center gap-2.5 text-xl font-bold text-slate-900">
                  <Icon size={20} className="text-blue-600" aria-hidden="true" />{copy.groups[group]}
                </h2>
                <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" lang="en">
                  {industries.filter((i) => i.group === group).map((i) => (
                    <li key={i.id}>
                      <a {...link('industries/' + i.id)} className="flex h-full flex-col rounded-2xl border border-slate-200 p-6 hover:border-blue-300 hover:shadow-md">
                        <span className="text-sm font-semibold text-blue-700">{i.name}</span>
                        <span className="mt-2 text-lg font-semibold leading-snug text-slate-900">{i.headline}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          <div className="pt-4 text-center"><Cta>{copy.cta}</Cta></div>
        </Container>
      </div>
    );
  }

  return (
    <div className="pt-28 sm:pt-36 pb-20">
      <Container>
        <a {...link('industries')} className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline"><ArrowLeft size={16} aria-hidden="true" />{copy.all}</a>
        {note}
        <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-14">
          <div lang="en">
            <p className="text-sm font-semibold text-blue-700">{industry.name}</p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">{industry.headline}</h1>
            <p className="mt-6 text-lg leading-relaxed text-slate-600">{industry.body}</p>
            <CheckList items={industry.bullets} className="mt-8" />
            <div className="mt-10" lang={lang}><Cta>{copy.cta}</Cta></div>
          </div>
          <figure className="rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:p-7">
            <figcaption className="mb-5 flex items-center gap-2 text-sm font-semibold text-slate-600"><PhoneCall size={16} aria-hidden="true" />{copy.sample}</figcaption>
            <ol className="space-y-3" lang="en">
              {industry.sampleCall.map((line, i) => (
                <li key={i} className={'max-w-[88%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed ' + (line.who === 'agent' ? 'bg-white text-slate-800 border border-slate-200' : 'ml-auto bg-blue-600 text-white')}>
                  <span className="sr-only">{line.who === 'agent' ? 'Receptionist: ' : 'Caller: '}</span>{line.text}
                </li>
              ))}
            </ol>
          </figure>
        </div>
      </Container>
    </div>
  );
};

export default IndustriesPage;
