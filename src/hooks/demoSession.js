function requestDemo(fetchImpl, body, signal) {
  return fetchImpl('/api/create-web-call', {
    method: 'POST', signal, cache: 'no-store', redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function unavailable(status) {
  if (status === 429) return 'limit';
  if (status === 403 || status === 503) return 'paused';
  return 'error';
}

// While browsing, ask only whether the demo is switched on. Pass limits once a
// visitor acts: it also reads the saved allowances. Neither
// check requests a call, loads Retell or accesses a media device.
export async function checkDemoAvailability(agentId, { signal, limits = false, fetchImpl = fetch, timeout = 8000 } = {}) {
  if (!agentId || signal?.aborted) return 'error';
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, timeout);
  try {
    const response = await requestDemo(fetchImpl, { agent_id: agentId, check_only: limits ? 'limits' : true }, controller.signal);
    if (!response.ok) return unavailable(response.status);
    const result = await response.json();
    return !controller.signal.aborted && result?.available === true ? 'ready' : 'error';
  } catch {
    return 'error';
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

// This permission query does not capture audio or trigger a prompt.
export async function microphoneAvailable(browser) {
  if (typeof browser?.mediaDevices?.getUserMedia !== 'function') return false;
  try {
    const permission = await browser.permissions?.query({name:'microphone'});
    return permission?.state !== 'denied';
  } catch { return true; }
}

// Run only on an explicit start. Avoid spending a reservation on a denied
// first-time prompt. Immediately release the local test stream, even if the
// user cancels while the browser prompt is pending. Only Retell opens a call.
export async function requestDemoMicrophone(browser, signal) {
  if (!await microphoneAvailable(browser) || signal?.aborted) return false;
  let stream;
  try {
    stream = await browser.mediaDevices.getUserMedia({ audio: true });
    return !signal?.aborted && stream.getAudioTracks().some(track => track.readyState === 'live');
  } catch {
    return false;
  } finally {
    stream?.getTracks().forEach(track => track.stop());
  }
}

// A single controller per attempt prevents cancelled calls from restarting later.
export function beginDemo({
  agentId, loadSdk, checkMic = signal => requestDemoMicrophone(navigator, signal),
  fetchImpl = fetch, checkLimits = signal => checkDemoAvailability(agentId, { signal, limits: true, fetchImpl }),
  status, talking, transcript, audioBlocked = () => {}, timeout = 25000,
  greetingOnly = false, greetingResult = () => {},
}) {
  const controller = new AbortController();
  let client;
  let finished = false;
  let active = false;
  let speaking = false;
  let quietFrames = 0;
  let heardGreeting = false;
  let playbackStarted = false;
  let timer = setTimeout(() => finish('error'), timeout);

  function disconnect() {
    try { client?.stopCall(); } catch { /* Still reset the controls on a closed transport. */ }
  }

  // Output playback can be blocked even with microphone permission. A
  // second tap retries only the existing audio element, never a new call.
  async function resumeAudio() {
    if (!active || finished) return;
    try {
      await client.startAudioPlayback();
      playbackStarted = true;
      if (!finished) audioBlocked(false);
    } catch {
      if (!finished) audioBlocked(true);
    }
  }

  function finish(next) {
    if (finished) return;
    finished = true;
    controller.abort();
    clearTimeout(timer);
    disconnect();
    if (greetingOnly && next === 'ended') greetingResult(heardGreeting ? 'heard' : 'silent');
    if (next) { talking(false); status(next); }
  }

  async function start() {
    // A greeting uses the standard reservation, but publishes no audio.
    // Never query permissions, probe a device or fall back to a two-way call.
    if (!greetingOnly) {
      // Never ask for the microphone when the allowance is already used up.
      const limits = await checkLimits(controller.signal);
      if (finished) return;
      if (limits !== 'ready') return finish(limits);
      if (!await checkMic(controller.signal)) return finish('blocked');
    }
    if (finished) return;
    const { RetellWebClient, RetellClient } = await loadSdk();
    if (finished) return;
    // A stale v2 browser bundle cannot join a v3 gateway call.
    if (typeof RetellClient !== 'function' || typeof RetellWebClient !== 'function') return finish('paused');
    const response = await requestDemo(fetchImpl, { agent_id: agentId }, controller.signal);
    if (!response.ok) return finish(unavailable(response.status));
    const { call_id, access_token, transport, ice_servers } = await response.json();
    if (finished) return;
    if (!call_id || !access_token || transport !== 'gateway' || !Array.isArray(ice_servers)) return finish('error');
    client = new RetellWebClient();
    client.on('call_started', () => {
      // Signaling alone does not mean audio has arrived.
      if (finished) disconnect();
    });
    client.on('call_ready', () => {
      if (finished || active) return;
      active = true;
      clearTimeout(timer);
      // Release the mic if a network drop hides the server's hangup.
      timer = setTimeout(() => finish('ended'), greetingOnly ? 12000 : 60000);
      status('active');
      void resumeAudio();
    });
    client.on('call_ended', () => finish(active ? 'ended' : 'error'));
    client.on('error', () => finish('error'));
    // The gateway reports remote audio instead of speech boundaries. Keep
    // only a speaking flag and smooth brief pauses. Never store samples.
    client.on('audio', samples => {
      if (!active || finished || !(samples instanceof Float32Array)) return;
      if (greetingOnly && playbackStarted && !heardGreeting) {
        heardGreeting = samples.some(value => Number.isFinite(value) && value !== 0);
      }
      if (samples.some(value => Math.abs(value) > 0.025)) {
        quietFrames = 0;
        if (!speaking) { speaking = true; talking(true); }
      } else if (speaking && ++quietFrames >= 8) {
        speaking = false;
        talking(false);
      }
    });
    client.on('update', update => {
      if (!finished && Array.isArray(update?.transcript)) {
        transcript(update.transcript
          .filter(line => ['agent', 'user'].includes(line?.role) && typeof line.content === 'string' && line.content.trim())
          .slice(-4).map(({ role, content }) => ({ role, content })));
      }
    });
    await client.startCall({
      callId: call_id, accessToken: access_token, transport, iceServers: ice_servers,
      emitRawAudioSamples: true,
      ...(greetingOnly ? { listener: true } : {}),
    });
  }

  start().catch(() => finish('error'));
  const cancel = () => finish(null);
  cancel.resumeAudio = resumeAudio;
  return cancel;
}
