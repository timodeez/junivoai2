import { randomBytes } from 'node:crypto';

const stages = ['New', 'Contacted', 'Link sent', 'Booked', 'Showed', 'Paid', 'Closed'];
const columns = ['date', 'code', 'spend', 'inquiries', 'booked', 'showed', 'paid', 'revenue'];
const fields = ['campaign', 'stage', 'revenue', 'resolved'];
const dayIn = (timeZone = 'America/Los_Angeles') => new Intl.DateTimeFormat('sv-SE', { timeZone });

export function emptyRecords() {
  return { revision: 0, manual: [], updates: {}, ledger: [] };
}

function check(valid) {
  if (!valid) throw new TypeError('Invalid portal change');
}

// Only accept known fields, never free text or client-provided timestamps.
function exact(obj, keys) {
  check(obj && Object.getPrototypeOf(obj) === Object.prototype &&
    Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj, k)));
}

function money(value) {
  return typeof value === 'number' && /^\d{1,6}(?:\.\d{1,2})?$/.test(String(value));
}

function key(row) {
  return row.date + '/' + row.code;
}

function mergeLedger(ledger, entries, codes, now, timeZone) {
  check(Array.isArray(entries) && entries.length >= 1 && entries.length <= 90);
  const today = dayIn(timeZone).format(now);
  const seen = new Set();
  const rows = new Map(ledger.map(row => [key(row), row]));
  for (const row of entries) {
    exact(row, columns);
    const { date, code, spend, inquiries, booked, showed, paid, revenue } = row;
    check(typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date &&
      date <= today && codes.has(code));
    check(money(spend) && money(revenue));
    check([inquiries, booked, showed, paid].every(n => Number.isInteger(n) && n >= 0 && n <= 999999));
    check(inquiries >= booked && booked >= showed && showed >= paid);
    const id = key(row);
    check(!seen.has(id));
    seen.add(id);
    rows.set(id, { date, code, spend, inquiries, booked, showed, paid, revenue });
  }
  return [...rows.values()];
}

export function applyChange(previous, change, config, now = Date.now()) {
  check(Number.isSafeInteger(now) && now >= 0 && Number.isSafeInteger(previous.revision + 1));
  const codes = new Set(config.offers.map(o => o.code).filter(code => typeof code === 'string' && code));
  const next = { ...previous, revision: previous.revision + 1 };
  if (change?.type === 'ledger') {
    exact(change, ['type', 'entries']);
    next.ledger = mergeLedger(previous.ledger, change.entries, codes, now, config.timeZone);
    return next;
  }
  const manual = change?.type === 'manual';
  check(manual || change?.type === 'update');
  // Already-open desks without a campaign selector omitted this field on the wire.
  if (!codes.size && !Object.hasOwn(change, 'campaign') && Object.getPrototypeOf(change) === Object.prototype) {
    change = { ...change, campaign: '' };
  }
  exact(change, manual ? ['type', 'channel', 'lang', ...fields] : ['type', 'id', ...fields]);
  const { campaign, stage, revenue, resolved } = change;
  check((campaign === '' || codes.has(campaign)) && stages.includes(stage));
  check(typeof resolved === 'boolean' && money(revenue) && (revenue === 0 || stage === 'Paid'));
  const status = { campaign, stage, revenue, resolved };
  if (manual) {
    const { channel, lang } = change;
    check(['Instagram', 'Facebook'].includes(channel) && ['EN', 'KO', '-'].includes(lang));
    const id = 'm_' + randomBytes(12).toString('hex');
    next.manual = [...previous.manual, { id, at: now, channel, lang, reason: 'Inquiry',
      review: true, link: false, ...status }];
  } else {
    const { id } = change;
    check(typeof id === 'string' && /^[rm]_[0-9a-f]{24}$/.test(id));
    if (id.startsWith('m_')) check(previous.manual.some(row => row.id === id));
    if (id.startsWith('r_') && resolved) status.resolvedAt = now;
    next.updates = { ...previous.updates, [id]: status };
  }
  return next;
}

// A later handoff on an existing conversation reopens follow-up without
// resetting its campaign, stage or collected revenue.
export function currentUpdates(updates, items) {
  const result = { ...updates };
  for (const item of items) {
    const saved = result[item.id];
    if (saved?.resolved && item.requestedAt > (saved.resolvedAt ?? 0)) {
      result[item.id] = { ...saved, resolved: false };
    }
  }
  return result;
}
