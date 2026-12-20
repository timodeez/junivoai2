import React, { useState, useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import { AGENTS, CALENDAR_URL } from '../config.js';
import useRetellCall from '../hooks/useRetellCall.js';
import LiveCallCard from './LiveCallCard.jsx';
import { Container } from './ui.jsx';

const HeroSection = ({ t, lang }) => {
  const defaultAgent = AGENTS.find(a => a.name === (lang === 'ko' ? 'KR' : 'EN')) || AGENTS[0];
  const [selectedAgent, setSelectedAgent] = useState(defaultAgent?.id || '');
  useEffect(() => setSelectedAgent(defaultAgent?.id || ''), [defaultAgent]);
  const call = useRetellCall();

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-slate-50 to-white pb-16 pt-24 sm:pb-24 sm:pt-36">
      <Container className="grid min-w-0 items-center gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <div className="text-center lg:text-left">
          <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-slate-600">
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
            {t.hero.status}
          </p>
          <h1 className="text-4xl font-bold leading-[1.1] tracking-tight text-slate-900 sm:text-5xl lg:text-6xl break-keep">
            {t.hero.headline}{' '}
            <span className="text-blue-600">{t.hero.headlineHighlight}</span>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-slate-600 lg:mx-0 break-keep">{t.hero.subheadline}</p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start">
            <a href="#demo" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-blue-600 px-6 py-3 font-semibold text-white transition-colors hover:bg-blue-700">
              {t.home.cta.demoBtn} <ArrowRight size={16} aria-hidden="true" />
            </a>
            <a
              href={CALENDAR_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 min-h-12 rounded-full border border-slate-300 bg-white px-6 py-3 font-semibold text-slate-900 transition-colors hover:bg-slate-50"
            >
              {t.hero.secondaryCta}
            </a>
          </div>
        </div>

        <div className="flex justify-center lg:justify-end">
          <LiveCallCard t={t} call={call} selectedAgent={selectedAgent} setSelectedAgent={setSelectedAgent} />
        </div>
      </Container>
    </section>
  );
};

export default HeroSection;
