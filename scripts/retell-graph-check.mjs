#!/usr/bin/env node
// Static check of Retell conversation-flow agent exports (plan step 20).
//
//   node scripts/retell-graph-check.mjs <agent-export.json> [more.json ...] [--json]
//
// Reads `edges`, the singular `edge` on agent-swap / transfer nodes and
// `success_edge` / `failed_edge` on SMS nodes, then reports:
//   errors   - an edge with no destination or a missing destination, a node with
//              no incoming edge, an SMS node with no message, a prompt that
//              references a tool the agent doesn't have, a promise (text,
//              transfer, end call) with no node that can keep it.
//   warnings - unreachable nodes, unfilled placeholders, settings the plan
//              asks to change, swap settings that differ between agents.
// Exit code 1 when any error is found. The exports are copies: fix issues in
// the Retell dashboard, then export again and re-run.

import fs from 'node:fs';
import path from 'node:path';

const EDGE_KEYS = ['edges', 'edge', 'success_edge', 'failed_edge', 'else_edge', 'skip_response_edge', 'always_edge'];
const SWAP_TYPES = new Set(['agent_swap']);
const TRANSFER_TYPES = new Set(['transfer_call', 'agent_swap']);

// Tool names that have appeared in these prompts; any `snake_case` name in
// backticks or after "call/use function" is checked too.
const KNOWN_TOOL_WORDS = ['get_faq_answer', 'send_sms', 'check_availability', 'book_appointment', 'end_call', 'transfer_call'];

const PROMISES = [
  {
    kind: 'text message',
    needs: (types) => types.has('sms'),
    nodeHint: 'an SMS node',
    patterns: [
      /\bsend (?:you |them )?(?:a |the )?(?:text|sms|link|booking link)\b/i,
      /\btext (?:you|them|it|the link)\b/i,
      /\bsms\b/i,
      /문자/,
    ],
  },
  {
    kind: 'transfer',
    needs: (types) => [...TRANSFER_TYPES].some((t) => types.has(t)),
    nodeHint: 'a Transfer Call or Agent Transfer node',
    patterns: [/\btransfer (?:you|the call|them|to)\b/i, /\bconnect you (?:to|with)\b/i, /연결해\s*드리/, /\b(?:will|can|could|try to|let me|going to|shall I|to a person|please) transfer\b/i],
  },
  {
    kind: 'end call',
    needs: (types) => types.has('end'),
    nodeHint: 'an End Call node',
    patterns: [/\bend (?:the )?call\b/i, /\bhang up\b/i, /end_call/],
  },
];

function edgesOf(node) {
  const out = [];
  for (const key of EDGE_KEYS) {
    const v = node[key];
    if (!v) continue;
    for (const e of Array.isArray(v) ? v : [v]) out.push({ key, edge: e });
  }
  return out;
}

function nodeText(node) {
  const parts = [];
  if (node.instruction?.text) parts.push(node.instruction.text);
  for (const { edge } of edgesOf(node)) if (edge?.transition_condition?.prompt) parts.push(edge.transition_condition.prompt);
  return parts.join('\n');
}

function label(node) {
  return `${node.id}${node.name ? ` (${node.type} "${node.name}")` : ` (${node.type})`}`;
}

function short(id) {
  return id ? `…${String(id).slice(-6)}` : '(none)';
}

export function checkFlow(name, flow, { agent = {}, scope = 'flow' } = {}) {
  const errors = [];
  const warnings = [];
  const info = [];
  const nodes = flow.nodes || [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const start = flow.start_node_id;
  const incoming = new Map(nodes.map((n) => [n.id, 0]));
  const adj = new Map(nodes.map((n) => [n.id, []]));

  if (!start || !byId.has(start)) errors.push(`${scope}: start node ${start || '(unset)'} does not exist`);

  for (const node of nodes) {
    for (const { key, edge } of edgesOf(node)) {
      const where = `${label(node)} ${key}${edge?.id ? ` ${edge.id}` : ''}`;
      const cond = edge?.transition_condition?.prompt?.trim();
      const dest = edge?.destination_node_id;
      if (!dest) {
        errors.push(`${where}: edge has no destination${cond ? ` (condition: "${cond.slice(0, 60)}")` : ''}`);
        continue;
      }
      if (!byId.has(dest)) {
        errors.push(`${where}: destination ${dest} does not exist`);
        continue;
      }
      incoming.set(dest, incoming.get(dest) + 1);
      adj.get(node.id).push(dest);
    }
    if (node.type === 'sms' && !node.instruction?.text?.trim()) errors.push(`${label(node)}: SMS node has no message text`);
    if (node.type === 'agent_swap') {
      info.push(
        `${label(node)}: swaps to ${node.agent_id || '(no agent)'} version ${node.agent_version ?? 'latest'}, ` +
          `webhook_setting=${node.webhook_setting}, post_call_analysis_setting=${node.post_call_analysis_setting}`,
      );
      if (!node.agent_id) errors.push(`${label(node)}: agent swap has no destination agent`);
      if (typeof node.agent_version === 'number')
        warnings.push(`${label(node)}: pinned to version ${node.agent_version}; point it at the published version (plan step 17)`);
    }
  }

  for (const node of nodes) {
    if (node.id === start) continue;
    if (node.global_node_setting) continue; // reachable from every step
    if (incoming.get(node.id) === 0) errors.push(`${label(node)}: no incoming edge (orphaned)`);
  }

  // Reachability from the start node.
  const reach = new Set();
  const globals = nodes.filter((n) => n.global_node_setting).map((n) => n.id);
  const stack = start && byId.has(start) ? [start, ...globals] : [];
  while (stack.length) {
    const id = stack.pop();
    if (reach.has(id)) continue;
    reach.add(id);
    for (const d of adj.get(id) || []) stack.push(d);
  }
  for (const node of nodes) {
    if (!reach.has(node.id) && incoming.get(node.id) > 0)
      warnings.push(`${label(node)}: not reachable from the start node`);
  }

  const reachableTypes = new Set(nodes.filter((n) => reach.has(n.id)).map((n) => n.type));
  const toolNames = new Set((flow.tools || []).map((t) => t.name).filter(Boolean));

  const texts = [{ where: `${scope} global prompt`, text: flow.global_prompt || '' }];
  for (const n of nodes) texts.push({ where: label(n), text: nodeText(n), node: n });

  // Tool references.
  const toolRefs = new Map();
  for (const { where, text } of texts) {
    const found = new Set();
    for (const m of text.matchAll(/`([a-z][a-z0-9]*(?:_[a-z0-9]+)+)`/g)) found.add(m[1]);
    for (const m of text.matchAll(/\b(?:call|use|invoke|run)\s+(?:the\s+)?(?:function|tool)\s+`?([a-z][a-z0-9]*(?:_[a-z0-9]+)+)/gi)) found.add(m[1]);
    for (const w of KNOWN_TOOL_WORDS) if (new RegExp(`\\b${w}\\b`).test(text)) found.add(w);
    for (const f of found) {
      if (toolNames.has(f)) continue;
      if (!toolRefs.has(f)) toolRefs.set(f, []);
      toolRefs.get(f).push(where);
    }
  }
  for (const [tool, wheres] of toolRefs) {
    errors.push(`prompt references tool \`${tool}\` but the agent has no such tool (in: ${[...new Set(wheres)].join('; ')})`);
  }

  // Promises the prompts make.
  for (const p of PROMISES) {
    const where = texts.filter(({ text }) => p.patterns.some((re) => re.test(text))).map((t) => t.where);
    if (where.length && !p.needs(reachableTypes)) {
      errors.push(`prompt promises a ${p.kind} but no ${p.nodeHint} is reachable (in: ${where.join('; ')})`);
    }
  }

  // Placeholders.
  const vars = new Set(Object.keys(flow.default_dynamic_variables || {}));
  for (const { where, text } of texts) {
    for (const m of text.matchAll(/\{\{\s*([^}]+?)\s*\}\}/g)) {
      if (!vars.has(m[1]) && !['current_time', 'user_number', 'call_id'].some((v) => m[1].startsWith(v)))
        warnings.push(`${where}: placeholder {{${m[1]}}} has no default value; fill it in or remove it`);
    }
    for (const m of text.matchAll(/\[((?:Standard|Service|Price|Fee|Insert|TBD|Business)[^\]]{0,30})\]/gi))
      warnings.push(`${where}: placeholder [${m[1]}] left in the prompt`);
  }

  // Recording notice must be literal text on the opener (plan step 6).
  const startNode = byId.get(start);
  if (startNode && scope === 'flow') {
    const literal = startNode.instruction?.type === 'static_text';
    const mentionsRecording = /record|녹음/i.test(startNode.instruction?.text || '');
    if (!literal || !mentionsRecording)
      warnings.push(
        `${label(startNode)}: opener is ${startNode.instruction?.type || 'unset'}${mentionsRecording ? '' : ' and does not mention recording'}; ` +
          'make it static_text with the literal recording notice (plan steps 6 and 15)',
      );
  }

  // Any way to end the call at all?
  if (scope === 'flow' && !reachableTypes.has('end')) warnings.push('no reachable End Call node');

  return { name, errors, warnings, info, swaps: nodes.filter((n) => SWAP_TYPES.has(n.type)) };
}

export function checkAgent(file, data) {
  const name = data.agent_name || path.basename(file);
  const flow = data.conversationFlow || data.conversation_flow || data;
  const result = checkFlow(name, flow, { agent: data });

  // Components are graphs of their own.
  for (const c of flow.components || []) {
    const sub = checkFlow(`${name} / ${c.name}`, { ...c, global_prompt: '' }, { scope: `component "${c.name}"` });
    const used = (flow.nodes || []).some((n) => n.type === 'component' && JSON.stringify(n).includes(c.conversation_flow_component_id));
    if (!used) result.warnings.push(`component "${c.name}" is not used by any node; delete it or wire it in`);
    result.errors.push(...sub.errors.map((e) => `[component ${c.name}] ${e}`));
    result.warnings.push(...sub.warnings.map((w) => `[component ${c.name}] ${w}`));
  }

  // Agent-level settings the plan calls out.
  const w = result.warnings;
  if (data.agent_id === '') w.push('agent_id is empty in the export; copy the real id from the dashboard (plan step 3)');
  if (data.webhook_url) {
    let host = data.webhook_url;
    try { host = new URL(data.webhook_url).host; } catch {}
    result.info.push(`webhook_url host: ${host}`);
    if (!/junivoai|vercel\.app|localhost/.test(host)) w.push(`webhook_url points at ${host}; decide whether it stays (plan step 4)`);
  } else {
    w.push('no webhook_url: staff alerts will not fire (plan step 19)');
  }
  if (data.guardrail_config == null) w.push('guardrail_config is null: nothing blocks medical advice (plan step 16)');
  if (data.interruption_sensitivity >= 1) w.push(`interruption_sensitivity is ${data.interruption_sensitivity}; callers can talk over the recording notice (plan step 12)`);
  if (data.max_call_duration_ms > 15 * 60 * 1000) w.push(`max_call_duration_ms is ${Math.round(data.max_call_duration_ms / 60000)} min; plan says 10-15 min`);
  if (!data.end_call_after_silence_ms || data.end_call_after_silence_ms > 30000)
    w.push(`end_call_after_silence_ms is ${data.end_call_after_silence_ms ?? 'unset'}; plan says 30 s`);
  if (data.data_storage_setting === 'everything') w.push('data_storage_setting is "everything"; match the EN agent (plan step 16)');
  if (data.pii_config && Array.isArray(data.pii_config.categories) && data.pii_config.categories.length === 0)
    w.push('pii_config has no categories; choose them explicitly (plan step 12)');
  if (data.natural_filler_words === true || data.enable_colloquial_model === true)
    w.push('filler words / colloquial model are on; plan says turn natural filler words off');
  const fields = (data.post_call_analysis_data || []).map((f) => f.name);
  const missing = ['caller_name', 'callback_number', 'language', 'intent', 'service', 'preferred_times', 'sms_sent', 'needs_staff_followup', 'urgency'].filter(
    (f) => !fields.includes(f),
  );
  if (missing.length) w.push(`post-call analysis fields missing: ${missing.join(', ')} (plan step 13)`);
  if (data.is_published === false) result.info.push(`version ${data.version} is not published`);
  return result;
}

function compareSwaps(results) {
  const swaps = results.flatMap((r) => r.swaps.map((s) => ({ agent: r.name, s })));
  const warnings = [];
  const settings = new Set(swaps.map(({ s }) => `${s.webhook_setting}/${s.post_call_analysis_setting}`));
  if (settings.size > 1) {
    warnings.push(
      'agent swap settings differ between agents, so call paths alert differently (plan step 17): ' +
        swaps.map(({ agent, s }) => `${agent} ${short(s.id)} webhook=${s.webhook_setting} analysis=${s.post_call_analysis_setting}`).join('; '),
    );
  }
  return warnings;
}

function main(argv) {
  const asJson = argv.includes('--json');
  const files = argv.filter((a) => !a.startsWith('--'));
  if (!files.length) {
    console.error('usage: node scripts/retell-graph-check.mjs <agent-export.json> [...] [--json]');
    return 2;
  }
  const results = [];
  for (const file of files) {
    let data;
    try {
      data = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
      console.error(`${file}: cannot read JSON (${e.message})`);
      return 2;
    }
    results.push({ file, ...checkAgent(file, data) });
  }
  const crossWarnings = results.length > 1 ? compareSwaps(results) : [];
  const errorCount = results.reduce((n, r) => n + r.errors.length, 0);

  if (asJson) {
    console.log(JSON.stringify({ results: results.map(({ swaps, ...r }) => r), crossWarnings, errorCount }, null, 2));
  } else {
    for (const r of results) {
      console.log(`\n== ${r.name}  (${path.basename(r.file)})`);
      for (const e of r.errors) console.log(`  ERROR  ${e}`);
      for (const w of r.warnings) console.log(`  WARN   ${w}`);
      for (const i of r.info) console.log(`  info   ${i}`);
      if (!r.errors.length && !r.warnings.length) console.log('  ok');
    }
    if (crossWarnings.length) {
      console.log('\n== across agents');
      for (const w of crossWarnings) console.log(`  WARN   ${w}`);
    }
    console.log(`\n${errorCount} error(s), ${results.reduce((n, r) => n + r.warnings.length, 0) + crossWarnings.length} warning(s)`);
  }
  return errorCount ? 1 : 0;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isMain) process.exitCode = main(process.argv.slice(2));
