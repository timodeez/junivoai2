import React from 'react';
import { Phone, MessageSquareText, Languages, Zap, UserCheck, BarChart3, MessageSquare, Calendar, Cpu } from 'lucide-react';
import { CALENDAR_URL } from '../config.js';
import { Container, PageHeader, CheckList, SampleConversation } from '../components/ui.jsx';

// One template for the three product pages; copy lives in t.platformPages.
const VARIANTS = {
  receptionist: { icon: Phone, cardIcons: [Phone, MessageSquareText, Languages], accent: 'blue', caller: 'C' },
  sales: { icon: Zap, cardIcons: [Zap, UserCheck, BarChart3], accent: 'teal', caller: 'S' },
  chatbot: { icon: MessageSquare, cardIcons: [MessageSquare, Calendar, Cpu], accent: 'indigo', caller: 'V' },
};

const PlatformPage = ({ t, variant }) => {
  const p = t.platformPages[variant];
  const v = VARIANTS[variant];
  return (
    <div className="pb-20 pt-28 sm:pt-36">
      <Container>
        <PageHeader badge={p.badge} badgeIcon={v.icon} title={p.title} lead={p.lead} />

        <div className="mb-16 grid gap-5 md:grid-cols-3">
          {p.cards.map((card, i) => {
            const Icon = v.cardIcons[i] || v.icon;
            return (
              <div key={i} className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
                <span className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <Icon size={22} aria-hidden="true" />
                </span>
                <h3 className="text-lg font-semibold text-slate-900 break-keep">{card.title}</h3>
                <p className="mt-2 leading-relaxed text-slate-600 break-keep">{card.desc}</p>
              </div>
            );
          })}
        </div>

        <div className="grid items-center gap-10 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 lg:grid-cols-2 lg:gap-14">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl break-keep">{p.sectionTitle}</h2>
            <p className="mt-4 text-lg leading-relaxed text-slate-600 break-keep">
              {p.sectionBody.prefix}
              <strong className="text-slate-900">{p.sectionBody.strong}</strong>
              {p.sectionBody.suffix}
            </p>
            <CheckList items={p.bullets} className="mt-6" />
          </div>
          <SampleConversation title={p.previewTitle} lines={p.preview} accent={v.accent} callerInitial={v.caller} />
        </div>

        <div className="mt-14 text-center">
          <a href={CALENDAR_URL} target="_blank" rel="noopener noreferrer" className="inline-block rounded-full bg-slate-900 px-7 py-3 font-semibold text-white hover:bg-slate-800">
            {t.nav.bookDemo}
          </a>
        </div>
      </Container>
    </div>
  );
};

export default PlatformPage;
