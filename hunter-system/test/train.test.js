import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../train.js';

const full = (program, set) => {
  const sets = {};
  for (const id of T.PROGRAMS[program]) sets[id] = Array.from({ length: T.SETS }, () => ({ ...set(id) }));
  return { program, sets };
};
const dbSet = (kg, reps) => id => (T.EXERCISES[id].kind === 'db' ? { kg, reps } : { kg: 0, reps });

test('programs alternate A → B → A by last finished workout', () => {
  assert.equal(T.nextProgram({}), 'A');
  assert.equal(T.nextProgram({ '2026-12-22': { ...full('A', dbSet(10, 10)), done: true } }), 'B');
  assert.equal(T.nextProgram({ '2026-12-22': { ...full('A', dbSet(10, 10)), done: true }, '2026-12-24': { ...full('B', dbSet(10, 10)), done: true } }), 'A');
  // незавершённая тренировка не переключает программу
  assert.equal(T.nextProgram({ '2026-12-22': full('A', dbSet(10, 10)) }), 'A');
});

test('every exercise has a known kind and programs use known exercises', () => {
  for (const p of ['A', 'B']) for (const id of T.PROGRAMS[p]) assert.ok(['db', 'reps', 'sec'].includes(T.EXERCISES[id]?.kind), id);
});

test('addSet validates input and stores the set', () => {
  const k = '2026-12-22';
  assert.equal(T.addSet({}, k, 'A', 'goblet', { kg: 12, reps: 0 }), null);
  assert.equal(T.addSet({}, k, 'A', 'goblet', { kg: -1, reps: 10 }), null);
  assert.equal(T.addSet({}, k, 'A', 'goblet', { kg: 31, reps: 10 }), null);
  assert.equal(T.addSet({}, k, 'A', 'goblet', { kg: NaN, reps: 10 }), null);
  assert.equal(T.addSet({}, k, 'A', 'nope', { kg: 10, reps: 10 }), null);
  const w = T.addSet({}, k, 'A', 'goblet', { kg: 12, reps: 10 });
  assert.deepEqual(w[k].sets.goblet, [{ kg: 12, reps: 10 }]);
  assert.equal(w[k].program, 'A');
  const w2 = T.removeSet(w, k, 'goblet', 0);
  assert.deepEqual(w2[k].sets.goblet, []);
  assert.deepEqual(w[k].sets.goblet, [{ kg: 12, reps: 10 }], 'immutable');
});

test('suggest: double progression for dumbbell exercises', () => {
  const top = { '2026-12-22': full('A', dbSet(12, 12)) };
  assert.deepEqual(pick(T.suggest(top, 'goblet', '2026-12-24')), { kg: 14.5, reps: 8 });
  const mid = { '2026-12-22': full('A', dbSet(12, 10)) };
  assert.deepEqual(pick(T.suggest(mid, 'goblet', '2026-12-24')), { kg: 12, reps: 11 });
  const cap = { '2026-12-22': full('A', dbSet(30, 12)) };
  const s = T.suggest(cap, 'goblet', '2026-12-24');
  assert.deepEqual(pick(s), { kg: 30, reps: 12 });
  assert.ok(s.note);
});

test('suggest: bodyweight reps +1, plank +5 s, nothing before first log', () => {
  const w = { '2026-12-22': full('A', id => (id === 'plank' ? { kg: 0, reps: 40 } : { kg: 0, reps: 15 })) };
  assert.equal(T.suggest(w, 'pushups', '2026-12-24').reps, 16);
  assert.equal(T.suggest(w, 'plank', '2026-12-24').reps, 45);
  assert.equal(T.suggest({}, 'goblet', '2026-12-24').reps, null);
});

test('suggest ignores the workout of the same day', () => {
  const w = { '2026-12-22': full('A', dbSet(12, 10)), '2026-12-24': full('A', dbSet(12, 12)) };
  assert.equal(T.suggest(w, 'goblet', '2026-12-24').reps, 11);
});

test('isComplete needs at least one set in every exercise', () => {
  const w = full('A', dbSet(10, 10));
  assert.ok(T.isComplete(w));
  w.sets.plank = [];
  assert.ok(!T.isComplete(w));
  assert.ok(!T.isComplete(undefined));
});

test('newRecords: none on first log, Epley improvement counts', () => {
  const a = { '2026-12-22': full('A', dbSet(12, 10)) };
  assert.deepEqual(T.newRecords(a, '2026-12-22'), []);
  const b = { ...a, '2026-12-24': full('A', dbSet(12, 10)) };
  b['2026-12-24'].sets.goblet = [{ kg: 12, reps: 11 }];
  b['2026-12-24'].sets.pushups = [{ kg: 0, reps: 20 }];
  assert.deepEqual(T.newRecords(b, '2026-12-24').sort(), ['goblet', 'pushups']);
});

test('score and history', () => {
  assert.equal(T.score('goblet', { kg: 30, reps: 0 }), 30);
  assert.ok(Math.abs(T.score('goblet', { kg: 12, reps: 10 }) - 16) < 1e-9);
  assert.equal(T.score('pushups', { kg: 0, reps: 20 }), 20);
  const w = { '2026-12-24': full('A', dbSet(12, 11)), '2026-12-22': full('A', dbSet(12, 10)) };
  const h = T.history(w, 'pushups');
  assert.deepEqual(h.map(x => x.key), ['2026-12-22', '2026-12-24']);
  assert.deepEqual(h.map(x => x.best), [10, 11]);
});

function pick(s) { return { kg: s.kg, reps: s.reps }; }
