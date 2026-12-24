import React, { useEffect, useRef } from 'react';
import { Mic, PhoneOff } from 'lucide-react';
import AudioWave from './AudioWave.jsx';
import { AGENTS } from '../config.js';
import { preloadRetellSdk } from '../hooks/useRetellCall.js';

/**
 * The live voice demo: language picker, start/end button, status and a short
 * live transcript. Agent ids come from src/config.js and must stay in the
 * server's DEMO_AGENTS list (demo agents only).
 */
const LiveCallCard = ({ t, call, selectedAgent, setSelectedAgent }) => {
  const { callStatus, agentTalking, transcript, startCall, endCall } = call;
  const isActive = callStatus === 'active';
  const isConnecting = callStatus === 'connecting';
  const isEnded = callStatus === 'ended';
  const isBlocked = callStatus === 'blocked';
  const isLimited = callStatus === 'limit';
  const isPaused = callStatus === 'paused';
  const ko = selectedAgent === AGENTS[1]?.id;
  const isError = callStatus === 'error' || isBlocked || isLimited;
  const canStart = !isActive && !isConnecting;
  const lines = (transcript || []).filter((l) => l.content).slice(-4);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [transcript]);

  return (
    <div id="demo" className="w-full max-w-md scroll-mt-24 rounded-3xl border border-slate-200 bg-white p-6 shadow-[0_12px_40px_rgba(15,23,42,0.08)] sm:p-8">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${isActive ? 'bg-emerald-500 animate-pulse' : isConnecting ? 'bg-amber-400 animate-pulse' : 'bg-slate-300'}`}
            aria-hidden="true"
          />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {isActive ? t.hero.liveCall : isConnecting ? t.hero.connecting : t.hero.demoLabel}
          </span>
        </div>
        {isActive && <span className="rounded-md border border-emerald-100 bg-emerald-50 px-2 py-0.5 font-mono text-xs text-emerald-700">LIVE</span>}
      </div>

      {canStart && <p className="mb-4 text-sm text-slate-600" lang={selectedAgent === AGENTS[1]?.id ? "ko" : "en"}>{selectedAgent === AGENTS[1]?.id ? '녹음될 수 있는 AI 데모입니다. 실제 개인 정보나 의료 정보는 말씀하지 마세요.' : 'AI demo calls may be recorded. Please use fictional details and leave out medical information.'}</p>}
      {canStart && AGENTS.length > 1 && (
        <div className="mb-6">
          <p className="mb-2 text-xs font-semibold text-slate-500">{t.hero.selectAgent}</p>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t.hero.selectAgent}>
            {AGENTS.map((agent,index) => (
              <button
                key={agent.id}
                type="button"
                role="radio"
                aria-checked={selectedAgent === agent.id}
                tabIndex={selectedAgent === agent.id ? 0 : -1}
                onKeyDown={e=>{
                  if(!['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(e.key))return;
                  e.preventDefault();
                  const delta=['ArrowRight','ArrowDown'].includes(e.key)?1:-1;
                  const next=(index+delta+AGENTS.length)%AGENTS.length;
                  setSelectedAgent(AGENTS[next].id);
                  e.currentTarget.parentElement.children[next].focus();
                }}
                onClick={() => setSelectedAgent(agent.id)}
                className={`rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${
                  selectedAgent === agent.id
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {agent.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
        <AudioWave active={isActive} speaking={agentTalking} />
        <p className="mt-2 text-center text-sm font-medium text-slate-500" aria-live="polite">
          {isActive && (agentTalking ? t.hero.agentSpeaking : t.hero.listening)}
          {isConnecting && t.hero.connecting}
          {isEnded && t.hero.callEnded}
          {isError && <span className="text-red-600">{isLimited?t.hero.demoLimit:isBlocked?t.hero.micRequired:t.hero.errorOccurred}</span>}
          {isPaused && <span lang={ko ? 'ko' : 'en'}>{ko ? '실시간 통화 체험이 잠시 중단되었습니다.' : 'Live demo calls are temporarily paused.'}</span>}
          {(isPaused || isError) && <a className="mt-2 block font-semibold text-blue-700 underline" lang={ko ? 'ko' : 'en'} href={ko ? '/industries?lang=ko' : '/industries?lang=en'}>
            {ko ? '무료 업종별 통화 예시 보기' : 'Explore free sample calls by industry'}
          </a>}
          {callStatus === 'idle' && t.hero.tapToTry}
        </p>
      </div>

      {lines.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">{t.hero.transcriptLabel}</p>
          <div ref={scrollRef} className="max-h-40 space-y-2 overflow-y-auto break-words text-sm">
            {lines.map((l, i) => (
              <p key={i} className={l.role === 'agent' ? 'text-slate-700' : 'text-blue-700'}>
                <span className="font-semibold">{l.role === 'agent' ? 'AI' : t.hero.youLabel}:</span> {l.content}
              </p>
            ))}
          </div>
        </div>
      )}

      <div className="mt-6">
        {canStart ? (
          <button
            type="button"
            onClick={() => startCall(selectedAgent)}
            onMouseEnter={preloadRetellSdk}
            onFocus={preloadRetellSdk}
            disabled={!selectedAgent}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-blue-600 px-6 py-3.5 font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Mic size={18} aria-hidden="true" />
            {isEnded || isError || isPaused ? t.hero.tryAgain : t.hero.startCall}
          </button>
        ) : (
          <button
            type="button"
            onClick={endCall}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-red-500 px-6 py-3.5 font-semibold text-white shadow-sm transition-colors hover:bg-red-600"
          >
            <PhoneOff size={18} aria-hidden="true" />
            {isConnecting ? t.hero.cancel : t.hero.endCall}
          </button>
        )}
        <p className="mt-3 text-center text-xs text-slate-400">{t.hero.demoNote}</p>
      </div>
    </div>
  );
};

export default LiveCallCard;
