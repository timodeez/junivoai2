// A single controller per attempt prevents cancelled calls from restarting later.
export function beginDemo({agentId, loadSdk, fetchImpl = fetch, status, talking, transcript, timeout = 25000}) {
  const controller = new AbortController();
  let client;
  let finished = false;
  const timer = setTimeout(() => finish('error'), timeout);

  function finish(next) {
    if (finished) return;
    finished = true;
    controller.abort();
    clearTimeout(timer);
    client?.stopCall();
    if (next) { talking(false); status(next); }
  }

  async function start() {
    const { RetellWebClient } = await loadSdk();
    if (finished) return;
    const response = await fetchImpl('/api/create-web-call', {
      method: 'POST', signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agent_id: agentId }),
    });
    if (!response.ok) return finish('error');
    const { access_token } = await response.json();
    if (finished) return;
    if (!access_token) return finish('error');
    client = new RetellWebClient();
    client.on('call_started', () => {
      // Retell ignores stopCall until fully connected.
      if (finished) return client.stopCall();
      clearTimeout(timer);
      status('active');
    });
    client.on('call_ended', () => finish('ended'));
    client.on('error', () => finish('error'));
    client.on('agent_start_talking', () => { if (!finished) talking(true); });
    client.on('agent_stop_talking', () => { if (!finished) talking(false); });
    client.on('update', update => {
      if (!finished && Array.isArray(update?.transcript)) transcript(update.transcript);
    });
    await client.startCall({ accessToken: access_token, sampleRate: 24000 });
  }

  start().catch(() => finish('error'));
  return () => finish(null);
}
