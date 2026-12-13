import React from 'react';
import { CheckCircle2, PenLine } from 'lucide-react';

export const Container = ({ className = '', children }) => (
  <div className={`mx-auto w-full max-w-6xl px-5 sm:px-6 ${className}`}>{children}</div>
);

export const Section = ({ id, className = '', children }) => (
  <section id={id} className={`py-16 sm:py-24 ${className}`}>
    <Container>{children}</Container>
  </section>
);

export const Eyebrow = ({ children, className = '' }) => (
  <p className={`text-xs font-semibold uppercase tracking-[0.16em] text-blue-700 ${className}`}>{children}</p>
);

export const SectionHeader = ({ eyebrow, title, subtitle, center = false }) => (
  <div className={`mb-10 sm:mb-14 max-w-2xl ${center ? 'mx-auto text-center' : ''}`}>
    {eyebrow && <Eyebrow className="mb-3">{eyebrow}</Eyebrow>}
    <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 break-keep">{title}</h2>
    {subtitle && <p className="mt-4 text-lg text-slate-600 leading-relaxed break-keep">{subtitle}</p>}
  </div>
);

/**
 * Content the owner still has to supply. Rendered as an obvious dashed box so
 * it can't be mistaken for real copy; replace the string in src/i18n to remove it.
 */
export const Placeholder = ({ children, className = '' }) => (
  <div
    role="note"
    data-placeholder="owner"
    className={`flex items-start gap-3 rounded-xl border-2 border-dashed border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-900 ${className}`}
  >
    <PenLine size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
    <span>{children}</span>
  </div>
);

export const CheckList = ({ items, className = '' }) => (
  <ul className={`space-y-3 ${className}`}>
    {items.map((item, i) => (
      <li key={i} className="flex items-start gap-3 text-slate-700">
        <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-teal-600" aria-hidden="true" />
        <span className="break-keep">{item}</span>
      </li>
    ))}
  </ul>
);

const ACCENTS = {
  blue: 'bg-blue-600',
  teal: 'bg-teal-600',
  indigo: 'bg-indigo-600',
};

/** A three-line sample conversation: agent, caller, agent. */
export const SampleConversation = ({ title, lines, accent = 'blue', callerInitial = 'C' }) => {
  const bubble = ACCENTS[accent] || ACCENTS.blue;
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:p-6">
      {title && <p className="mb-5 text-xs font-semibold uppercase tracking-wider text-slate-500">{title}</p>}
      <div className="space-y-4 text-[15px] leading-relaxed">
        <div className="flex gap-3">
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${bubble} text-xs font-bold text-white`}>AI</span>
          <p className="rounded-2xl rounded-tl-sm border border-slate-100 bg-white p-3 text-slate-700 shadow-sm">{lines.ai1}</p>
        </div>
        <div className="flex flex-row-reverse gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-600">{callerInitial}</span>
          <p className={`rounded-2xl rounded-tr-sm ${bubble} p-3 text-white`}>{lines.user}</p>
        </div>
        <div className="flex gap-3">
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${bubble} text-xs font-bold text-white`}>AI</span>
          <p className="rounded-2xl rounded-tl-sm border border-slate-100 bg-white p-3 text-slate-700 shadow-sm">{lines.ai2}</p>
        </div>
      </div>
    </div>
  );
};

export const PageHeader = ({ badge, badgeIcon: BadgeIcon, title, lead }) => (
  <div className="mx-auto mb-14 max-w-3xl text-center sm:mb-20">
    {badge && (
      <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-blue-700">
        {BadgeIcon && <BadgeIcon size={12} aria-hidden="true" />} {badge}
      </p>
    )}
    <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl break-keep">{title}</h1>
    {lead && <p className="mt-5 text-lg leading-relaxed text-slate-600 sm:text-xl break-keep">{lead}</p>}
  </div>
);
