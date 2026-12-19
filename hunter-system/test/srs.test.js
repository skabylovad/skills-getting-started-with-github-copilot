import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../srs.js';

const K = '2026-12-19';
const c0 = () => S.newCard('w1', 'en', 'идти', 'go');

test('new card starts unscheduled with default ease', () => {
  const c = c0();
  assert.equal(c.due, null); assert.equal(c.ivl, 0); assert.equal(c.ease, 2.5);
  assert.ok(S.isDue(c, K));
});

test('first Good gives 1 day, first Easy gives 4 days', () => {
  assert.equal(S.review(c0(), 3, K).due, '2026-12-20');
  const e = S.review(c0(), 4, K);
  assert.equal(e.ivl, 4); assert.equal(e.due, '2026-12-23');
});

test('Good multiplies interval by ease; Hard by 1.2 and lowers ease', () => {
  let c = S.review(c0(), 3, K);            // ivl 1
  c = S.review(c, 3, '2026-12-20');        // 1*2.5 → 3 (rounded)
  assert.equal(c.ivl, 3);
  const h = S.review(c, 2, '2026-12-23');
  assert.equal(h.ivl, 4); assert.equal(h.ease, 2.35);
});

test('Again keeps it due today, counts a lapse, ease never below 1.3', () => {
  let c = S.review(c0(), 3, K);
  for (let i = 0; i < 10; i++) c = S.review(c, 1, K);
  assert.equal(c.due, K); assert.equal(c.ivl, 0); assert.equal(c.lapses, 10);
  assert.equal(c.ease, 1.3);
  assert.ok(S.isDue(c, K));
});

test('interval is capped at 365 days', () => {
  let c = { ...c0(), ivl: 300, ease: 2.5, reps: 5, due: K };
  c = S.review(c, 4, K);
  assert.equal(c.ivl, 365);
});

test('dueCards: overdue first, skips future, respects limit', () => {
  const a = { ...c0(), id: 'a', due: '2026-12-10' };
  const b = { ...c0(), id: 'b', due: K };
  const f = { ...c0(), id: 'f', due: '2026-12-25' };
  const n = { ...c0(), id: 'n' };
  assert.deepEqual(S.dueCards([b, f, a, n], K).map(c => c.id), ['a', 'b']);
  assert.deepEqual(S.dueCards([b, a], K, 1).map(c => c.id), ['a']);
  assert.ok(S.isMature({ ...c0(), ivl: 21 })); assert.ok(!S.isMature({ ...c0(), ivl: 20 }));
});
