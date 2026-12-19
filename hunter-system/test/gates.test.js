import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';
import { newPlain } from './helpers.js';

const MON = new Date(2026, 11, 21, 10), KEY = '2026-12-21', H = 3.6e6;

test('energy per quest is XP/15 rounded to half an hour', () => {
  assert.equal(L.energyFor(60), 4); assert.equal(L.energyFor(90), 6); assert.equal(L.energyFor(40), 2.5);
  assert.equal(L.energyFor(35), 2.5); assert.equal(L.energyFor(30), 2); assert.equal(L.energyFor(20), 1.5);
});

test('no energy — the hunter rests, no loot', () => {
  const s = L.newState(MON);
  assert.equal(s.energy, 0);
  const p = L.pendingLoot(s, new Date(MON.getTime() + 5 * H));
  assert.equal(p.gold, 0); assert.equal(p.hours, 0); assert.equal(p.kills, 0);
});

test('a quest gives energy; loot is limited by energy and collect spends it', () => {
  let s = newPlain(MON);
  s = L.toggleQuest(s, KEY, 'fin', MON).state;  // 30 XP → 2 ч
  assert.equal(s.energy, 2);
  const later = new Date(MON.getTime() + 5 * H);
  assert.equal(L.pendingLoot(s, later).hours, 2);
  s = L.collect(s, later).state;
  assert.equal(s.energy, 0);
  assert.equal(L.pendingLoot(s, new Date(later.getTime() + 3 * H)).gold, 0);
});

test('undo takes energy back, even into debt after it was spent', () => {
  let s = newPlain(MON);
  s = L.toggleQuest(s, KEY, 'fin', MON).state;
  s = L.collect(s, new Date(MON.getTime() + 3 * H)).state;
  s = L.toggleQuest(s, KEY, 'fin', MON).state;
  assert.equal(s.energy, -2);
  s = L.toggleQuest(s, KEY, 'fin', MON).state;
  assert.equal(s.energy, 0, 'the next quest pays the debt first');
});

test('energy is capped at 24 hours and undo removes only what was added', () => {
  let s = newPlain(MON); s.energy = 23;
  s = L.toggleQuest(s, KEY, 'bjj', MON).state;
  assert.equal(s.energy, 24);
  s = L.toggleQuest(s, KEY, 'bjj', MON).state;
  assert.equal(s.energy, 23);
});

test('breach: two missed days cost one level of the best gear', () => {
  let s = L.newState(MON); s.gear = { weapon: 3, armor: 1, acc: 0 };
  const r = L.rollover(s, new Date(2026, 11, 23, 10));
  assert.equal(r.state.gear.weapon, 2);
  assert.ok(r.events.some(e => e.type === 'breach' && e.slot === 'weapon'));
  const one = L.rollover(s, new Date(2026, 11, 22, 10));
  assert.equal(one.state.gear.weapon, 3, 'one missed day is not a breach');
});

test('gates unlock only by real milestones', () => {
  let s = L.newState(MON);
  assert.ok(L.gateUnlocked(s, 'E'));
  assert.ok(!L.gateUnlocked(s, 'D'));
  assert.equal(L.setGate(s, 'D', MON).ok, false);
  const req = L.gateReqs(s, 'D');
  assert.deepEqual(req.map(r => r.id), ['kg', 'words', 'fin', 'workouts']);
  s.weights = [{ key: '2026-12-01', kg: 120 }, { key: KEY, kg: 116.5 }];
  s.study.cards = Array.from({ length: 30 }, (_, i) => ({ id: 'w' + i, deck: 'en', front: 'a', back: 'b', ex: '', due: KEY, ivl: 25, ease: 2.5, reps: 4, lapses: 0 }));
  s.study.fin.l = 5;
  s.workouts = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`2026-11-${10 + i}`, { program: 'A', sets: {}, done: true }]));
  assert.ok(L.gateReqs(s, 'D').every(r => r.ok));
  assert.ok(L.gateUnlocked(s, 'D'));
  assert.equal(L.setGate(s, 'D', MON).ok, true);
});

test('an already occupied gate stays even if locked under new rules', () => {
  const s = L.newState(MON); s.gate = 'C';
  assert.equal(L.pendingLoot({ ...s, energy: 1 }, new Date(MON.getTime() + 2 * H)).hours, 1);
});

test('v3 save migrates to v4 with zero energy', () => {
  const v3 = L.newState(MON); delete v3.energy; v3.v = 3;
  const s = L.importState(JSON.stringify(v3));
  assert.equal(s.v, 4); assert.equal(s.energy, 0);
});

import * as S from '../study.js';
test('case of the week is counted once and uncounted if emptied', () => {
  let st = S.newStudy(); st.fin.l = 14;
  const vals = { growth: '1', margin: '1', roe: '1', lev: '1', fcf: '1', pe: '1' }, note = 'x'.repeat(70);
  st = S.saveCase(st, '2026-12-26', vals, note);
  st = S.saveCase(st, '2026-12-26', vals, note);
  assert.equal(st.fin.cases, 1);
  st = S.saveCase(st, '2026-12-26', vals, 'short');
  assert.equal(st.fin.cases, 0);
});
