import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';

const MON = new Date(2026, 11, 21, 10);

test('weight baseline, record, gain', () => {
  let s = L.newState(MON);
  let r = L.logWeight(s, '2026-12-21', 120);
  assert.ok(!r.events.some(e => e.type === 'record'));
  assert.equal(r.state.weights.length, 1);
  r = L.logWeight(r.state, '2026-12-28', 119);
  assert.ok(r.events.some(e => e.type === 'record'));
  assert.equal(r.state.stats.end, 2); assert.equal(r.state.level, 2); assert.equal(r.state.xp, 0);
  const before = r.state;
  r = L.logWeight(before, '2027-01-04', 121);
  assert.equal(r.state.xp, before.xp); assert.equal(r.state.stats.end, before.stats.end);
});

test('same-day weigh replaces entry', () => {
  let s = L.logWeight(L.newState(MON), '2026-12-21', 120).state;
  s = L.logWeight(s, '2026-12-21', 119.5).state;
  assert.equal(s.weights.length, 1); assert.equal(s.weights[0].kg, 119.5);
});

test('weigh quest logs weight', () => {
  const s = L.toggleQuest(L.newState(MON), '2026-12-21', 'weigh', MON, 120).state;
  assert.equal(s.weights[0].kg, 120);
  assert.ok(s.days['2026-12-21'].done.weigh);
});

test('weigh quest rejects empty/invalid value', () => {
  const s = L.newState(MON);
  const r = L.toggleQuest(s, '2026-12-21', 'weigh', MON, '');
  assert.ok(!r.state.days['2026-12-21']?.done?.weigh);
});

test('import/export', () => {
  const s = L.newState(MON); s.gold = 77;
  assert.equal(L.importState(L.exportState(s)).gold, 77);
  assert.equal(L.importState('garbage'), null);
  assert.equal(L.importState('[1,2]'), null);
  assert.equal(L.importState('{"x":1}'), null);
  const partial = L.importState('{"v":1,"gold":5}');
  assert.equal(partial.gold, 5); assert.equal(partial.stats.str, 1);
  assert.ok(Array.isArray(partial.templates));
});
