import test from 'node:test';
import assert from 'node:assert/strict';
import {deskState, filterDesk} from '../src/pages/deskState.js';
import {changeDraft, isStale} from '../src/pages/ledgerDrafts.js';

const rows=[
  {channel:'SMS', lang:'KO', stage:'New', review:true},
  {channel:'SMS', lang:'KO', stage:'Paid', review:true, resolved:true},
  {channel:'Call', lang:'EN', stage:'Paid', review:true},
];

test('stage counts include other segments but do not collapse when a stage is selected',()=>{
  const state=deskState({view:'pipeline',channel:'SMS',language:'KO',stage:'Paid'});
  const {counts,filtered}=filterDesk(rows,state);
  assert.equal(counts.Paid,1);
  assert.equal(counts.New,1);
  assert.deepEqual(filtered,[rows[1]]);
  const open=filterDesk(rows,{...state,review:true});
  assert.equal(open.counts.Paid,0);assert.equal(open.counts.New,1);assert.deepEqual(open.filtered,[]);
});

test('history restores only recognized views, ranges and filters',()=>{
  const state={view:'inbox',days:14,channel:'SMS',language:'-',review:true,stage:'Link sent'};
  assert.deepEqual(deskState({...state,rowId:'private',customer:'private'}),state);
  assert.deepEqual(deskState({...state,view:'ads'}),deskState({view:'ads',days:14}));
  assert.deepEqual(deskState({view:'invalid',channel:'private',days:-1}),deskState());
  assert.deepEqual(deskState(null),deskState());
});

test('ledger changes stay separate across campaigns, revert cleanly and detect new data',()=>{
  const a='2026-04-21/SP01',b='2026-04-21/SP02';
  const initial={spend:7,booked:1};
  const draft=changeDraft({},a,initial,'spend','19.45');
  const both=changeDraft(draft,b,undefined,'spend','4');
  assert.equal(both[a].values.spend,'19.45');assert.equal(both[b].values.spend,'4');
  assert.equal(isStale(both[a],initial),false);
  assert.equal(isStale(both[a],{...initial,spend:18}),true);
  assert.equal(isStale(both[b],{spend:7}),true);
  assert.deepEqual(changeDraft(both,b,undefined,'spend','0'),draft);
  assert.deepEqual(changeDraft(draft,a,initial,'spend','7'),{});
});
