import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';
import { newPlain } from './helpers.js';

const MON = new Date(2026, 11, 21, 10);
const KEY = '2026-12-21';

test('toggle on/off/on grants xp of one completion', () => {
  let s = newPlain(MON);
  s = L.toggleQuest(s, KEY, 'fin', MON).state;
  assert.equal(s.xp, 30); assert.equal(s.gold, 15); assert.equal(s.stats.int, 2);
  s = L.toggleQuest(s, KEY, 'fin', MON).state;
  assert.equal(s.xp, 0); assert.equal(s.gold, 0); assert.equal(s.stats.int, 1);
  s = L.toggleQuest(s, KEY, 'fin', MON).state;
  assert.equal(s.xp, 30);
});

test('raid gives +3 stat and mana', () => {
  let s = L.toggleQuest(newPlain(MON), KEY, 'bjj', MON).state;
  assert.equal(s.stats.bjj, 4); assert.equal(s.mana, 2);
});

test('step quest needs target', () => {
  let s = newPlain(MON);
  let r = L.toggleQuest(s, KEY, 'steps', MON, 4000);
  assert.ok(!r.state.days[KEY]?.done?.steps);
  r = L.toggleQuest(s, KEY, 'steps', MON, 6000);
  assert.ok(r.state.days[KEY].done.steps);
});

test('completing all quests clears the day once', () => {
  let s = newPlain(MON);
  const evs = [];
  for (const q of L.questsForDay(s, KEY)) {
    const r = L.toggleQuest(s, KEY, q.id, MON, q.target || (q.weigh ? 120 : q.waist ? 110 : undefined));
    s = r.state; evs.push(...r.events);
  }
  assert.ok(s.days[KEY].cleared);
  assert.equal(s.streak, 1); assert.equal(s.best, 1);
  assert.equal(evs.filter(e => e.type === 'clear').length, 1);
});

test('xp crossing threshold levels up with 3 points', () => {
  let s = newPlain(MON); s.xp = 80; s.totalXp = 80;
  const r = L.toggleQuest(s, KEY, 'fin', MON);
  assert.equal(r.state.level, 2); assert.equal(r.state.xp, 10); assert.equal(r.state.points, 3);
  assert.ok(r.events.some(e => e.type === 'level'));
});

test('rollover after 3 empty days: streak 0, one penalty, one missed event', () => {
  let s = newPlain(MON); s.streak = 5;
  const r = L.rollover(s, new Date(2026, 11, 24, 10));
  assert.equal(r.state.streak, 0); assert.equal(r.state.penalty, true);
  const m = r.events.filter(e => e.type === 'missed');
  assert.equal(m.length, 1); assert.equal(m[0].count, 3);
  assert.equal(r.state.lastDay, '2026-12-24');
  assert.equal(L.questsForDay(r.state, '2026-12-24').filter(q => q.id === 'penalty').length, 1);
});

test('rollover keeps streak when previous day cleared', () => {
  let s = newPlain(MON); s.streak = 2; s.days[KEY] = { done: {}, cleared: true };
  const r = L.rollover(s, new Date(2026, 11, 22, 10));
  assert.equal(r.state.streak, 2); assert.equal(r.state.penalty, false);
});

test('completing penalty quest lifts penalty', () => {
  let s = newPlain(MON); s.penalty = true;
  s = L.toggleQuest(s, KEY, 'penalty', MON).state;
  assert.equal(s.penalty, false);
});
