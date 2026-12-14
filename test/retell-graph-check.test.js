import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAgent } from '../scripts/retell-graph-check.mjs';

const ok = {
  agent_id: 'agent_x',
  webhook_url: 'https://junivoai.com/api/retell-webhook',
  guardrail_config: {},
  interruption_sensitivity: 0.5,
  max_call_duration_ms: 600000,
  end_call_after_silence_ms: 30000,
  post_call_analysis_data: ['caller_name', 'callback_number', 'language', 'intent', 'service', 'preferred_times', 'sms_sent', 'needs_staff_followup', 'urgency'].map((name) => ({ name })),
  conversationFlow: {
    start_node_id: 'start',
    tools: [],
    global_prompt: 'If the caller wants to book, text them the booking link.',
    nodes: [
      { id: 'start', type: 'conversation', instruction: { type: 'static_text', text: 'This call is recorded.' }, edges: [{ id: 'e1', destination_node_id: 'sms', transition_condition: { type: 'prompt', prompt: 'wants to book' } }] },
      { id: 'sms', type: 'sms', instruction: { type: 'prompt', text: 'Send the booking link' }, success_edge: { destination_node_id: 'end' }, failed_edge: { destination_node_id: 'end' } },
      { id: 'end', type: 'end', instruction: { type: 'prompt', text: 'Politely end the call' } },
    ],
  },
};

test('a clean flow has no errors or warnings', () => {
  const r = checkAgent('ok.json', ok);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
});

test('finds dangling edges, orphans, missing tools and broken promises', () => {
  const bad = structuredClone(ok);
  const flow = bad.conversationFlow;
  flow.global_prompt = 'Use `get_faq_answer` for questions. Then transfer you to a manager.';
  flow.nodes[0].edges.push({ id: 'e2', transition_condition: { type: 'prompt', prompt: 'proceed' } });
  flow.nodes.push({ id: 'orphan', type: 'sms', instruction: { type: 'prompt', text: '' }, success_edge: { id: 's' } });
  const r = checkAgent('bad.json', bad);
  const all = r.errors.join('\n');
  assert.match(all, /start .*edges e2: edge has no destination/);
  assert.match(all, /orphan .*success_edge s: edge has no destination/);
  assert.match(all, /orphan .*SMS node has no message text/);
  assert.match(all, /orphan .*no incoming edge/);
  assert.match(all, /tool `get_faq_answer`/);
  assert.match(all, /promises a transfer/);
});
