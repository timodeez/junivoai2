import test from 'node:test';
import assert from 'node:assert/strict';
import { offerDraft, offerReducer } from '../src/pages/offerDrafts.js';

const first = state => offerDraft(state, 'SP01', 'en');
const second = state => offerDraft(state, 'SP02', 'en');
const ko = state => offerDraft(state, 'SP01', 'ko');
const run = (state, ...actions) => actions.reduce(offerReducer, state);

test('switching or reselecting an offer keeps its own delivery cost and target', () => {
  const state = run({},
    {type:'select', code:'SP01'},
    {type:'scenario', code:'SP01', field:'cost', value:'107.50'},
    {type:'scenario', code:'SP01', field:'margin', value:'0'},
    {type:'select', code:'SP01'},
    {type:'select', code:'SP02'},
  );
  assert.equal(second(state).cost, '');
  assert.equal(second(state).margin, '30');
  const back = run(state,
    {type:'scenario', code:'SP02', field:'cost', value:'12'},
    {type:'select', code:'SP01'},
    {type:'language', language:'ko'},
  );
  assert.equal(ko(back).cost, '107.50');
  assert.equal(ko(back).margin, '0');
  assert.equal(second(back).cost, '12');
  assert.equal(second(state).cost, '');
});

test('a pending draft stays attached to its original package and language', () => {
  const key = first({}).key;
  const pending = run({},
    {type:'start', key},
    {type:'language', language:'ko'},
    {type:'select', code:'SP02'},
  );
  assert.equal(pending.pending, key);
  assert.equal(offerReducer(pending, {type:'start', key:second({}).key}), pending);
  assert.equal(offerReducer(pending, {type:'success', key:ko({}).key, intro:'wrong'}), pending);
  const done = offerReducer(pending, {type:'success', key, intro:'English'});
  assert.equal(done.pending, null);
  assert.equal(done.language, 'ko');
  assert.equal(done.code, 'SP02');
  assert.equal(first(done).intro, 'English');
  assert.equal(second(done).intro, '');
  assert.equal(ko(done).intro, '');
});

test('both languages survive template toggles and a failed regeneration', () => {
  const enKey = first({}).key, koKey = ko({}).key;
  const state = run({},
    {type:'start', key:enKey}, {type:'success', key:enKey, intro:'Hello'},
    {type:'start', key:koKey}, {type:'success', key:koKey, intro:'안녕하세요'},
    {type:'toggle', key:enKey},
  );
  assert.equal(first(state).original, true);
  assert.equal(ko(state).original, false);
  const retried = run(state,
    {type:'toggle', key:enKey}, {type:'start', key:enKey},
    {type:'failure', key:enKey, warning:'Try again'},
  );
  assert.equal(retried.pending, null);
  assert.equal(first(retried).original, false);
  assert.equal(first(retried).intro, 'Hello');
  assert.equal(first(retried).warning, 'Try again');
  assert.equal(ko(retried).intro, '안녕하세요');
  assert.equal(ko(retried).warning, '');
  assert.equal(first({}).intro, '');
});
