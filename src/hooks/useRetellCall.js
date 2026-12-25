import { useState, useEffect, useRef, useCallback } from 'react';
import { beginDemo } from './demoSession.js';

let sdkPromise;
export const preloadRetellSdk = () => {
  if (!sdkPromise) {
    sdkPromise = import('retell-client-js-sdk');
    sdkPromise.catch(() => { sdkPromise = null; });
  }
  return sdkPromise;
};

const useRetellCall = () => {
  const cancel = useRef(null);
  const [callStatus, setCallStatus] = useState('idle');
  const [agentTalking, setAgentTalking] = useState(false);
  const [transcript, setTranscript] = useState([]);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [listeningToGreeting, setListeningToGreeting] = useState(false);
  const [greetingResult, setGreetingResult] = useState(null);
  const resumeAudio = useCallback(() => cancel.current?.resumeAudio(), []);

  const endCall = useCallback(() => {
    cancel.current?.();
    cancel.current = null;
    setCallStatus('idle');
    setAudioBlocked(false);
    setListeningToGreeting(false);
    setGreetingResult(null);
    setAgentTalking(false);
    setTranscript([]);
  }, []);

  useEffect(() => {
    window.addEventListener('pagehide', endCall);
    return () => { window.removeEventListener('pagehide', endCall); cancel.current?.(); };
  }, [endCall]);

  const start = useCallback((agentId, greetingOnly) => {
    if (cancel.current || !agentId) return;
    setCallStatus('connecting');
    setListeningToGreeting(greetingOnly);
    setGreetingResult(null);
    setAudioBlocked(false);
    setTranscript([]);
    setAgentTalking(false);
    cancel.current = beginDemo({
      agentId, loadSdk: preloadRetellSdk, talking: setAgentTalking, transcript: setTranscript,
      audioBlocked: setAudioBlocked,
      greetingOnly, greetingResult: setGreetingResult,
      status(next) {
        if (next !== 'active') {
          cancel.current = null;
          setAudioBlocked(false);
          setListeningToGreeting(false);
        }
        setCallStatus(next);
      },
    });
  }, []);

  const startCall = useCallback(agentId => start(agentId, false), [start]);
  const listenToGreeting = useCallback(agentId => start(agentId, true), [start]);
  return {
    callStatus, agentTalking, transcript, audioBlocked, resumeAudio, startCall, endCall, reset: endCall,
    listenToGreeting, listeningToGreeting, greetingResult,
  };
};

export default useRetellCall;
