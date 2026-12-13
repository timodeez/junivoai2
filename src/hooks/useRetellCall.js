import { useState, useEffect, useRef, useCallback } from 'react';

// The Retell web SDK is large, so it's loaded only when a visitor starts the
// demo (or hovers the start button), not on first page load.
let sdkPromise = null;
export const preloadRetellSdk = () => {
  if (!sdkPromise) sdkPromise = import('retell-client-js-sdk');
  return sdkPromise;
};

const useRetellCall = () => {
  const clientRef = useRef(null);
  const [callStatus, setCallStatus] = useState('idle');
  const [agentTalking, setAgentTalking] = useState(false);
  const [transcript, setTranscript] = useState([]);

  const ensureClient = useCallback(async () => {
    if (clientRef.current) return clientRef.current;
    const { RetellWebClient } = await preloadRetellSdk();
    const client = new RetellWebClient();
    client.on('call_started', () => setCallStatus('active'));
    client.on('call_ended', () => { setCallStatus('ended'); setAgentTalking(false); });
    client.on('agent_start_talking', () => setAgentTalking(true));
    client.on('agent_stop_talking', () => setAgentTalking(false));
    client.on('error', (error) => {
      console.error('Retell error:', error);
      setCallStatus('error');
      setAgentTalking(false);
    });
    client.on('update', (update) => {
      if (update.transcript) setTranscript(update.transcript);
    });
    clientRef.current = client;
    return client;
  }, []);

  useEffect(() => () => { clientRef.current?.stopCall(); }, []);

  const startCall = useCallback(async (agentId) => {
    setCallStatus('connecting');
    setTranscript([]);
    setAgentTalking(false);

    try {
      const [client, res] = await Promise.all([
        ensureClient(),
        fetch('/api/create-web-call', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ agent_id: agentId }),
        }),
      ]);
      if (!res.ok) {
        const errorBody = await res.json().catch(() => ({}));
        console.error('API error:', res.status, errorBody);
        throw new Error(errorBody.error || `Server returned ${res.status}`);
      }
      const { access_token } = await res.json();
      if (!access_token) throw new Error('No access token received');
      await client.startCall({ accessToken: access_token, sampleRate: 24000 });
    } catch (err) {
      console.error('Call failed:', err);
      setCallStatus('error');
    }
  }, [ensureClient]);

  const endCall = useCallback(() => {
    clientRef.current?.stopCall();
    setCallStatus('idle');
    setAgentTalking(false);
  }, []);

  const reset = useCallback(() => {
    setCallStatus('idle');
    setTranscript([]);
    setAgentTalking(false);
  }, []);

  return { callStatus, agentTalking, transcript, startCall, endCall, reset };
};

export default useRetellCall;
