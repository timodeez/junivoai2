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

  const endCall = useCallback(() => {
    cancel.current?.();
    cancel.current = null;
    setCallStatus('idle');
    setAgentTalking(false);
    setTranscript([]);
  }, []);

  useEffect(() => {
    window.addEventListener('pagehide', endCall);
    return () => { window.removeEventListener('pagehide', endCall); cancel.current?.(); };
  }, [endCall]);

  const startCall = useCallback(agentId => {
    if (cancel.current || !agentId) return;
    setCallStatus('connecting');
    setTranscript([]);
    setAgentTalking(false);
    cancel.current = beginDemo({
      agentId, loadSdk: preloadRetellSdk, talking: setAgentTalking, transcript: setTranscript,
      status(next) {
        if (next !== 'active') cancel.current = null;
        setCallStatus(next);
      },
    });
  }, []);

  return { callStatus, agentTalking, transcript, startCall, endCall, reset: endCall };
};

export default useRetellCall;
