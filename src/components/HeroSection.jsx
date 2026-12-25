import React, { useState } from 'react';
import { ArrowDown, ArrowUpRight, AudioLines } from 'lucide-react';
import { AGENTS, CALENDAR_URL } from '../config.js';
import useRetellCall from '../hooks/useRetellCall.js';
import LiveCallCard from './LiveCallCard.jsx';

export default function HeroSection({ t, lang, onSample }) {
  const call = useRetellCall();
  const [selection, select] = useState(null);
  // Keep the live connection in its original language until the user hangs up.
  const busy = ['connecting', 'active'].includes(call.callStatus);
  const defaultId = (lang === 'ko' ? AGENTS[1] : AGENTS[0]).id;
  const selectedAgent = (busy || selection?.lang === lang) && selection ? selection.id : defaultId;
  function setSelectedAgent(id) {
    if (busy) return;
    call.reset();
    select({ id, lang });
  }

  return (
    <section className="j-hero">
      <div className="j-frame j-hero-grid">
        <div className="j-intro">
          <p className="j-kicker"><AudioLines size={19} aria-hidden="true"/>{t.hero.status}</p>
          <h1>{t.hero.headline}{' '}<span>{t.hero.headlineHighlight}</span></h1>
          <p className="j-sub">{t.hero.subheadline}</p>
          <div className="j-actions">
            <a href={CALENDAR_URL} target="_blank" rel="noopener noreferrer" className="j-primary">
              {t.hero.secondaryCta} <ArrowUpRight size={19} aria-hidden="true"/>
            </a>
            <a href="#how-it-works" className="j-secondary">{lang === 'ko' ? '이용 방법' : 'How it works'} <ArrowDown size={16} aria-hidden="true"/></a>
          </div>
        </div>
        <LiveCallCard t={t} call={call} selectedAgent={selectedAgent} setSelectedAgent={setSelectedAgent}
          onSample={onSample} onStart={mode => {
            select({ id: selectedAgent, lang });
            if (mode === 'listen') call.listenToGreeting(selectedAgent);
            else call.startCall(selectedAgent);
          }}/>
      </div>
    </section>
  );
}
