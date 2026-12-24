// Retell list prices per minute, read from retellai.com/pricing on 2026-12-24. Recheck before quoting a client.
export const PRICES = { checked: '2026-12-24', infra: 0.055, model: { 'gpt-6.1-terra': 0.032 }, voice: { platform: 0.015, elevenlabs: 0.04 }, phoneLine: 0.015, tokensIncluded: 4000 };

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
  const model = PRICES.model[agent.conversationFlow.model_config.primary.model] * Math.max(1, t / PRICES.tokensIncluded);
  return { tokens: t, voice, model: +model.toFixed(4), total: +(PRICES.infra + voice + model + PRICES.phoneLine).toFixed(3) };
}
