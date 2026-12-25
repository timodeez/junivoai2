// https://www.retellai.com/pricing — planning estimates in USD. Confirm the
// actual voice engine, carrier, optional features and plan before quoting.
export const PRICES = {
  checked: '2026-12-24', infra: 0.055, model: { 'gpt-6.1-terra': 0.032 },
  voice: { platform: 0.015, elevenlabs: 0.04 }, phoneLine: 0.015,
  guardrails: 0.005, piiRemoval: 0.01, tokensIncluded: 4000,
};

// Measured on the live SkinPress agent: about 4.3 characters per token.
export const tokens = (chars) => Math.round(chars / 4.3);

/** Text the model reads on a normal turn: rulebook, main step, its exits and the global exits. */
export function promptChars(flow) {
  const main = flow.nodes.find((n) => n.id === 'node-main');
  return flow.global_prompt.length + main.instruction.text.length
    + main.edges.reduce((n, e) => n + e.transition_condition.prompt.length, 0)
    + flow.nodes.reduce((n, x) => n + (x.global_node_setting?.condition.prompt.length ?? 0), 0);
}

export function costPerMinute(agent) {
  const t = tokens(promptChars(agent.conversationFlow));
  const voice = /^11labs/.test(agent.voice_id) ? PRICES.voice.elevenlabs : PRICES.voice.platform;
  const base = PRICES.model[agent.conversationFlow.model_config.primary.model];
  if (!Number.isFinite(base)) throw new Error('Missing model rate. Update the price table before quoting.');
  const model = base * Math.max(1, t / PRICES.tokensIncluded);
  const safety = agent.guardrail_config ? PRICES.guardrails : 0;
  const privacy = agent.data_storage_setting === 'everything_except_pii' ? PRICES.piiRemoval : 0;
  const web = PRICES.infra + voice + model + safety + privacy;
  return { tokens:t, voice, model:+model.toFixed(4), safety, privacy,
    web:+web.toFixed(3), total:+(web + PRICES.phoneLine).toFixed(3) };
}
