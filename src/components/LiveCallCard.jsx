import React, { useEffect, useState } from 'react';
import { ChevronDown, Globe2, MessagesSquare, Mic, PhoneOff, Volume2 } from 'lucide-react';
import { AGENTS } from '../config.js';
import { checkDemoAvailability } from '../hooks/demoSession.js';
import { preloadRetellSdk } from '../hooks/useRetellCall.js';
import VoiceOrb from './VoiceOrb.jsx';

export default function LiveCallCard({ t, call, selectedAgent, setSelectedAgent, onSample, onStart }) {
  const { callStatus, agentTalking, endCall, audioBlocked, resumeAudio } = call;
  const connecting = callStatus === 'connecting';
  const active = callStatus === 'active';
  const busy = active || connecting;
  const ko = selectedAgent === AGENTS[1].id;
  const [check, setCheck] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const availability = check?.id === selectedAgent ? check.status : 'checking';
  const paused = ['paused', 'limit'].includes(callStatus) || availability !== 'ready';

  useEffect(() => {
    if (busy) { setCheck(null); return; }
    const controller = new AbortController();
    // Only "Check again" reads the saved limits here. Starting a call checks them too.
    checkDemoAvailability(selectedAgent, { signal: controller.signal, limits: attempt > 0 }).then(status => {
      if (!controller.signal.aborted) setCheck({ id: selectedAgent, status });
    }).catch(() => {
      if (!controller.signal.aborted) setCheck({ id: selectedAgent, status: 'error' });
    });
    return () => controller.abort();
  }, [selectedAgent, attempt, busy]);

  const retry = () => {
    call.reset();
    setCheck(null);
    setAttempt(n => n + 1);
  };
  let message = ko ? 'AI 데모 통화는 녹음될 수 있어요. 실제 개인정보나 의료 정보는 말씀하지 마세요.' :
    'AI demo calls may be recorded. Please use fictional details and leave out medical information.';
  if (active && call.listeningToGreeting) message = ko ? '인사말 재생 중 · 마이크 꺼짐' : 'Listening to the greeting · microphone off';
  else if (active) message = agentTalking ? t.hero.agentSpeaking : t.hero.listening;
  else if (connecting) message = t.hero.connecting;
  else if (paused) {
    if (availability === 'checking' && !['paused', 'limit'].includes(callStatus)) message = ko ? '음성 데모 확인 중…' : 'Checking voice availability…';
    else if (availability === 'limit' || callStatus === 'limit') message = ko ? '현재 음성 데모 한도에 도달했어요.' : 'The voice demo has reached its limit.';
    else message = ko ? '지금은 음성 데모를 이용할 수 없어요.' : 'Live voice is currently unavailable.';
  }
  return (
    <div id="demo" className="j-demo" lang={ko ? 'ko' : 'en'}>
      <VoiceOrb speaking={active && agentTalking} connecting={connecting}/>
      <div className="j-dock">
        {!busy && <label className="j-picker">
          <Globe2 aria-hidden="true" size={16}/>
          <select value={selectedAgent} aria-label={t.hero.selectAgent} onChange={e => setSelectedAgent(e.target.value)}>
            {AGENTS.map(agent => <option key={agent.id} value={agent.id}>{agent.label}</option>)}
          </select>
          <ChevronDown aria-hidden="true" size={14}/>
        </label>}
        {busy ? <button type="button" className="j-call j-stop" onClick={endCall}>
          <PhoneOff aria-hidden="true" size={18}/>{connecting ? t.hero.cancel : t.hero.endCall}
        </button> : paused ?
          <a className="j-call" href="#sample" onClick={() => onSample(ko ? 'ko' : 'en')}>
            <MessagesSquare aria-hidden="true" size={18}/>{ko ? '통화 예시 보기' : 'See a sample call'}
          </a> :
          <button type="button" className="j-call" onMouseEnter={preloadRetellSdk} onFocus={preloadRetellSdk} onClick={() => onStart('talk')} aria-describedby="j-disclosure">
            <Mic aria-hidden="true" size={18}/>{ko ? '음성 데모 시작' : 'Try voice demo'}
          </button>}
      </div>
      {!busy && !paused && <button className="j-listen" type="button" onClick={() => onStart('listen')}>
        <Volume2 size={16} aria-hidden="true"/>
        {ko ? '마이크 없이 인사말 듣기' : 'Hear the greeting without a mic'}
      </button>}
      <div className="j-demo-note" role="status">
        {!busy && call.greetingResult && <p className="mb-1 font-semibold">
          {call.greetingResult === 'heard' ? (ko ? '인사말 재생이 끝났어요.' : 'Greeting received. Demo ended.') :
            (ko ? '음성이 감지되지 않았어요.' : 'The demo ended without detectable audio.')}
        </p>}
        <span id="j-disclosure">{message}</span>{' '}
        {active && audioBlocked && <button type="button" onClick={resumeAudio} className="j-retry">
          <Volume2 className="inline" size={15} aria-hidden="true"/> {ko ? '소리 켜기' : 'Enable audio'}
        </button>}
        {!busy && paused && availability !== 'checking' &&
          <button className="j-retry" type="button" onClick={retry}>{ko ? '다시 확인' : 'Check again'}</button>}
        {!busy && !paused && ['error','blocked'].includes(callStatus) &&
          <p className="mt-2 font-medium text-rose-800">{callStatus === 'blocked' ? t.hero.micRequired : t.hero.errorOccurred}{' '}
            <a className="underline" href="#sample" onClick={() => onSample(ko ? 'ko' : 'en')}>{ko ? '통화 예시 보기' : 'Read a sample'}</a>
          </p>}
      </div>
    </div>
  );
}
