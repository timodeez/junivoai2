import test from 'node:test';
import assert from 'node:assert/strict';
import { applyChange, emptyRecords, currentUpdates } from '../api/_lib/portalRecords.js';

const config = { offers: [{ code: 'A' }, { code: 'B' }] };
const now = Date.UTC(2026, 6, 1, 6, 59); // June 30 at 11:59 pm in California
const status = { campaign: '', stage: 'New', revenue: 0, resolved: false };
const manual = { type: 'manual', channel: 'Instagram', lang: 'KO', ...status };
const paid = { campaign: 'A', stage: 'Paid', revenue: 29.99, resolved: true };
const retell = 'r_' + 'a'.repeat(24);
const update = { type: 'update', id: retell, ...paid };
const entry = { date: '2026-06-30', code: 'A', spend: 100.01, inquiries: 10,
  booked: 6, showed: 4, paid: 3, revenue: 330.3 };
const ledger = (...entries) => ({ type: 'ledger', entries });
const apply = (change, previous = emptyRecords()) => applyChange(previous, change, config, now);
const reject = change => assert.throws(() => apply(change), /Invalid portal change/);

test('a later SMS request reopens a completed thread while preserving other desk fields', () => {
  const { updates } = apply(update);
  const saved = updates[retell];
  assert.equal(saved.resolvedAt, now);
  for (const requestedAt of [undefined, now - 1, now]) {
    assert.deepEqual(currentUpdates(updates, [{ id: retell, requestedAt }]), updates);
  }
  const reopened = currentUpdates(updates, [{ id: retell, requestedAt: now + 1 }]);
  assert.deepEqual(reopened[retell], { ...saved, resolved: false });
  assert.equal(saved.resolved, true);
});

test('manual rows get server timestamps and distinct opaque identifiers', () => {
  const initial = emptyRecords();
  const first = apply(manual, initial);
  const next = apply({ ...manual, channel: 'Facebook', lang: '-', ...paid }, first);
  assert.deepEqual(initial, { revision: 0, manual: [], updates: {}, ledger: [] });
  assert.equal(first.manual.length, 1);
  const [one, two] = next.manual;
  assert.match(one.id, /^m_[a-f0-9]{24}$/);
  assert.notEqual(one.id, two.id);
  assert.deepEqual(one, { id: one.id, at: now, reason: 'Inquiry', review: true, link: false,
    channel: 'Instagram', lang: 'KO', ...status });
  assert.equal(two.revenue, paid.revenue);
  assert.equal(next.revision, 2);
});

test('status changes overlay known manual and opaque feed records independently', () => {
  const first = apply(manual);
  const id = first.manual[0].id;
  const second = apply({ ...update, id }, first);
  const third = apply({ ...update, ...status }, second);
  assert.deepEqual(first.updates, {});
  assert.deepEqual(second.updates, { [id]: paid });
  assert.deepEqual(third.updates, { [id]: paid, [retell]: status });
  assert.deepEqual(third.manual, first.manual);
  assert.equal(third.revision, 3);
  reject({ ...update, id }); // unknown in the empty store
  for (const bad of ['__proto__', 'r_abc', retell + '1', [retell], null]) reject({ ...update, id: bad });
});

test('strict input prevents text, extra properties and fabricated timestamps', () => {
  for (const invalid of [null, {}, [], { type: 'delete' }, { ...manual, at: now },
    { ...manual, id: retell }, { ...manual, channel: 'Call' }, { ...manual, lang: 'Other' },
    { ...update, notes: 'text' }, { ...manual, reason: 'text' },
    { ...ledger(entry), memo: 'text' }, ledger({ ...entry, notes: 'text' }),
    JSON.parse(JSON.stringify(manual).replace('{', '{"__proto__":{},'))]) reject(invalid);
  const { resolved, ...missing } = manual;
  reject(missing);
});

test('only recognized stages, offer codes and numeric payments are accepted', () => {
  for (const stage of ['New', 'Contacted', 'Link sent', 'Booked', 'Showed', 'Paid', 'Closed']) {
    assert.equal(apply({ ...manual, stage, lang: 'EN' }).manual[0].stage, stage);
  }
  for (const invalid of [{ campaign: 'Other' }, { stage: 'confirmed' }, { resolved: 'false' },
    { stage: 'Booked', revenue: 1 }, { revenue: -1 }, { revenue: 3.141 }, { revenue: 1000000 },
    { revenue: NaN }, { revenue: '9' }, { revenue: null }, { revenue: Infinity }]) {
    reject({ ...update, ...invalid });
    reject({ ...manual, ...invalid });
  }
});

test('ledger upserts only matching dates and campaigns, once per batch', () => {
  const other = { ...entry, code: 'B' };
  const first = apply(ledger(entry, other));
  const patch = { ...entry, paid: 0, revenue: 0 };
  const second = apply(ledger(patch), first);
  assert.deepEqual(first.ledger, [entry, other]);
  assert.deepEqual(second.ledger, [patch, other]);
  assert.equal(second.revision, 2);
  assert.throws(() => apply(ledger(patch, entry), first));
  assert.throws(() => apply(ledger(patch, { ...other, paid: 7 }), first));
  assert.deepEqual(first.ledger, [entry, other]);
});

test('ledger validates actual calendar dates using Pacific midnight including daylight saving', () => {
  const july = ledger({ ...entry, date: '2026-07-01' });
  reject(july);
  assert.equal(applyChange(emptyRecords(), july, config, now + 60000).ledger.length, 1);
  for (const date of ['2026-02-29', '2026-04-31', '2026-6-1', '2025-22-01', ['2026-01-01']]) {
    reject(ledger({ ...entry, date }));
  }
});

test('aggregate metrics require legitimate funnel counts, spend, revenue and campaigns', () => {
  for (const invalid of [{ inquiries: -1 }, { inquiries: 1e6 }, { booked: 1.5 }, { showed: '3' },
    { paid: 5 }, { showed: 7 }, { booked: 11 }, { paid: null }, { spend: 1.234 },
    { revenue: -0.01 }, { revenue: 1000000 }, { code: '' }, { code: 'C' }]) {
    reject(ledger({ ...entry, ...invalid }));
  }
});

test('ledger accepts 1 through 90 aggregate rows per operation', () => {
  const batch = Array.from({ length: 90 }, (_, i) => ({ ...entry,
    date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10) }));
  assert.equal(apply(ledger(...batch)).ledger.length, 90);
  reject(ledger(...batch, entry));
  reject(ledger());
  reject({ type: 'ledger', entries: {} });
});
