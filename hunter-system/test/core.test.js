import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';

test('dayKey uses 04:00 boundary', () => {
  assert.equal(L.dayKey(new Date(2026, 11, 20, 3, 59)), '2026-12-19');
  assert.equal(L.dayKey(new Date(2026, 11, 20, 4, 0)), '2026-12-20');
});

test('levels and ranks', () => {
  assert.equal(L.xpToNext(1), 100);
  assert.equal(L.xpToNext(4), 800);
  assert.equal(L.rankFor(9), 'E');
  assert.equal(L.rankFor(10), 'D');
  assert.equal(L.rankFor(80), 'S');
});

test('newState has all stats at 1', () => {
  const s = L.newState(new Date(2026, 11, 21, 10));
  for (const k of L.STATS) { assert.equal(s.stats[k], 1); assert.equal(s.alloc[k], 0); }
  assert.equal(s.level, 1);
  assert.equal(s.lastDay, '2026-12-21');
});

test('questsForDay: BJJ and weigh on Monday, not Tuesday; penalty', () => {
  const s = L.newState(new Date(2026, 11, 21, 10)); // Monday
  const mon = L.questsForDay(s, '2026-12-21').map(q => q.id);
  assert.ok(mon.includes('bjj')); assert.ok(mon.includes('weigh'));
  const tue = L.questsForDay(s, '2026-12-22').map(q => q.id);
  assert.ok(!tue.includes('bjj')); assert.ok(!tue.includes('weigh'));
  s.penalty = true;
  assert.ok(L.questsForDay(s, '2026-12-22').some(q => q.id === 'penalty'));
});
