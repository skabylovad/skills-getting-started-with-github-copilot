import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';
import * as T from '../train.js';

const MON = new Date(2026, 11, 21, 10);
const TUE = new Date(2026, 11, 22, 10), TUEK = '2026-12-22';
const THU = new Date(2026, 11, 24, 10), THUK = '2026-12-24';

function fillWorkout(s, key, set) {
  const program = L.questsForDay(s, key).find(q => q.id === 'workout').program;
  let w = s.workouts;
  for (const id of T.PROGRAMS[program]) w = T.addSet(w, key, program, id, set(id));
  return { ...s, workouts: w };
}
const dbSet = (kg, reps) => id => (T.EXERCISES[id].kind === 'db' ? { kg, reps } : { kg: 0, reps });

// ---- Task 2: тренировка, привычки, миграция ----

test('workout quest appears on training days with its program, not dumbbells', () => {
  const s = L.newState(MON);
  assert.deepEqual(s.trainDays, [2, 4, 6]);
  const q = L.questsForDay(s, TUEK).find(q => q.id === 'workout');
  assert.ok(q); assert.equal(q.title, 'Тренировка А'); assert.equal(q.xp, 60); assert.equal(q.stat, 'str');
  assert.ok(!L.questsForDay(s, '2026-12-21').some(q => q.id === 'workout'));
  assert.ok(!L.questsForDay(s, TUEK).some(q => q.id === 'dumbbell'));
});

test('workout cannot be completed without a set in every exercise', () => {
  const s = L.newState(MON);
  const r = L.toggleQuest(s, TUEK, 'workout', TUE);
  assert.equal(r.state, s);
  assert.equal(r.events[0].type, 'short');
});

test('completed workout grants xp, records count from second session, undo reverts', () => {
  let s = fillWorkout(L.newState(MON), TUEK, dbSet(12, 10));
  s = L.toggleQuest(s, TUEK, 'workout', TUE).state;
  assert.equal(s.totalXp, 60); assert.equal(s.stats.str, 2); assert.ok(s.workouts[TUEK].done);
  // Чт — программа Б; Сб — снова А, с рекордами
  assert.equal(L.questsForDay(s, THUK).find(q => q.id === 'workout').title, 'Тренировка Б');
  s = fillWorkout(s, THUK, dbSet(10, 10));
  s = L.toggleQuest(s, THUK, 'workout', THU).state;
  const SATK = '2026-12-26', SAT = new Date(2026, 11, 26, 10);
  s = fillWorkout(s, SATK, dbSet(12, 11));
  const before = { xp: s.totalXp, str: s.stats.str };
  const r = L.toggleQuest(s, SATK, 'workout', SAT);
  const pr = r.events.find(e => e.type === 'pr');
  assert.ok(pr); assert.equal(pr.ex.length, 3, 'не больше 3 рекордов');
  assert.equal(r.state.totalXp - before.xp, 60 + 75);
  assert.equal(r.state.stats.str - before.str, 1 + 3);
  const u = L.toggleQuest(r.state, SATK, 'workout', SAT).state;
  assert.equal(u.totalXp, before.xp); assert.equal(u.stats.str, before.str);
  assert.ok(!u.workouts[SATK].done); assert.ok(u.workouts[SATK].sets.goblet.length);
});

test('habits exist, are optional, and do not block clearing the day', () => {
  const s = L.newState(MON);
  const hs = L.questsForDay(s, TUEK).filter(q => q.habit);
  assert.deepEqual(hs.map(h => h.title), ['Не ем после 20:00', 'Без сладкого', 'Белок в каждом приёме']);
  assert.ok(hs.every(h => h.optional && h.xp === 20 && h.stat === 'end'));
});

test('habitStreak counts consecutive marked days up to today or yesterday', () => {
  let s = L.newState(MON);
  for (const k of ['2026-12-19', '2026-12-20', '2026-12-21']) s = L.toggleQuest(s, k, 'h-sweet', MON).state;
  assert.equal(L.habitStreak(s, 'h-sweet', '2026-12-21'), 3);
  assert.equal(L.habitStreak(s, 'h-sweet', '2026-12-22'), 3, 'сегодня ещё не отмечено — серия жива');
  assert.equal(L.habitStreak(s, 'h-sweet', '2026-12-23'), 0);
  assert.equal(L.habitStreak(s, 'h-late', '2026-12-21'), 0);
});

test('migration removes dumbbells, adds habits once, keeps custom quests', () => {
  const old = L.newState(MON);
  old.v = 1;
  old.templates = [{ id: 'dumbbell', title: 'Гантели 10 мин', stat: 'str', xp: 30 }, { id: 'tx', title: 'Своё', stat: 'int', xp: 10 }];
  delete old.trainDays; delete old.workouts; delete old.rewards;
  const s = L.importState(JSON.stringify(old));
  assert.ok(!s.templates.some(t => t.id === 'dumbbell'));
  assert.ok(s.templates.some(t => t.id === 'tx'));
  assert.equal(s.templates.filter(t => t.habit).length, 3);
  assert.deepEqual(s.trainDays, [2, 4, 6]);
  assert.deepEqual(s.workouts, {});
  const again = L.importState(JSON.stringify(s));
  assert.equal(again.templates.filter(t => t.habit).length, 3);
});

test('import rejects malformed workouts and rewards', () => {
  assert.equal(L.importState('{"v":2,"workouts":[]}'), null);
  assert.equal(L.importState('{"v":2,"rewards":{}}'), null);
  assert.equal(L.importState('{"v":2,"trainDays":"x"}'), null);
});

// ---- Task 3: тяжёлый день ----

test('hard day: only the minimum is required; streak +1, common chest, half bonus', () => {
  let s = L.newState(MON);
  s = L.toggleQuest(s, TUEK, 'h-late', TUE).state; // 20 XP до включения
  const r0 = L.setMinimal(s, TUEK, true);
  assert.ok(r0.ok); s = r0.state;
  const req = L.questsForDay(s, TUEK).filter(q => !q.optional).map(q => q.id);
  assert.deepEqual(req, ['minimum']);
  const r = L.toggleQuest(s, TUEK, 'minimum', TUE);
  const clear = r.events.find(e => e.type === 'clear');
  assert.ok(clear); assert.equal(clear.chest, 'common');
  assert.equal(clear.bonus, Math.round((20 + 15) / 4));
  assert.equal(r.state.streak, 1);
  assert.equal(L.setMinimal(r.state, TUEK, false).ok, false, 'минимум выполнен — выключить нельзя');
});

test('hard day: at most two per week', () => {
  let s = L.newState(MON);
  s = L.setMinimal(s, '2026-12-21', true).state;
  s = L.setMinimal(s, '2026-12-22', true).state;
  assert.equal(L.minimalLeft(s, '2026-12-23'), 0);
  assert.equal(L.setMinimal(s, '2026-12-23', true).ok, false);
  assert.equal(L.minimalLeft(s, '2026-12-28'), 2, 'новая неделя');
  s = L.setMinimal(s, '2026-12-22', false).state;
  assert.equal(L.minimalLeft(s, '2026-12-23'), 1);
});

test('hard day cannot be switched on for an already cleared day', () => {
  const s = L.newState(MON);
  s.days[TUEK] = { done: {}, cleared: true };
  assert.equal(L.setMinimal(s, TUEK, true).ok, false);
});

// ---- Task 4: вес, талия, награды, шаги ----

test('waist quest on Monday of even ISO week only; stores and undoes cm', () => {
  const s = L.newState(MON);
  assert.ok(L.questsForDay(s, '2026-12-21').some(q => q.id === 'waist')); // ISO-неделя 52
  assert.ok(!L.questsForDay(s, '2026-12-28').some(q => q.id === 'waist')); // 53
  assert.ok(L.questsForDay(s, '2027-01-11').some(q => q.id === 'waist')); // 2
  assert.equal(L.toggleQuest(s, '2026-12-21', 'waist', MON, 30).events[0].type, 'short');
  const d = L.toggleQuest(s, '2026-12-21', 'waist', MON, 118).state;
  assert.deepEqual(d.waist, [{ key: '2026-12-21', cm: 118 }]);
  assert.deepEqual(L.toggleQuest(d, '2026-12-21', 'waist', MON).state.waist, []);
});

test('reward opens once at -5 kg from max; undo of weigh closes it', () => {
  let s = L.newState(MON);
  assert.deepEqual(s.rewards, [{ title: 'Скамья', kg: 5, open: false, got: false }]);
  s = L.logWeight(s, '2026-12-14', 121).state;
  let r = L.toggleQuest(s, '2026-12-21', 'weigh', MON, 116);
  assert.ok(r.events.some(e => e.type === 'reward' && e.title === 'Скамья'));
  assert.ok(r.state.rewards[0].open);
  const u = L.toggleQuest(r.state, '2026-12-21', 'weigh', MON).state;
  assert.equal(u.rewards[0].open, false);
  const again = L.logWeight(r.state, '2026-12-28', 115);
  assert.ok(!again.events.some(e => e.type === 'reward'));
  const c = L.claimReward(r.state, 0);
  assert.equal(c.rewards[0].got, true);
  assert.equal(L.claimReward(u, 0).rewards[0].got, false, 'закрытую не отметить');
});

test('goalProgress: default goal is first weight minus 10', () => {
  let s = L.newState(MON);
  assert.equal(L.goalProgress(s), null);
  s = L.logWeight(s, '2026-12-14', 120).state;
  s = L.logWeight(s, '2026-12-21', 117).state;
  const g = L.goalProgress(s);
  assert.deepEqual({ start: g.start, now: g.now, goal: g.goal, lost: g.lost, need: g.need }, { start: 120, now: 117, goal: 110, lost: 3, need: 10 });
  assert.ok(Math.abs(g.pct - 0.3) < 1e-9);
  s.goalKg = 100;
  assert.equal(L.goalProgress(s).need, 20);
});

function stepsDays(s, from, n, okDays) {
  let k = from;
  for (let i = 0; i < n; i++, k = L.nextKey(k)) {
    s.days[k] = { done: i < okDays ? { steps: { xp: 30, gold: 15, mana: 0, stat: 'end', gain: 1 } } : {}, cleared: true };
  }
  return k;
}

test('steps target rises +10% after 11 of 14 days, falls -10% at 6, once per window', () => {
  let s = L.newState(new Date(2026, 11, 1, 10));
  const end = stepsDays(s, '2026-12-01', 14, 11);
  s.lastDay = '2026-12-14';
  let r = L.rollover(s, new Date(2026, 11, 15, 10));
  assert.equal(r.state.templates.find(t => t.id === 'steps').target, 5500);
  assert.ok(r.events.some(e => e.type === 'steps' && e.to === 5500));
  assert.equal(end, '2026-12-15');
  // на следующий день окно не повторяется
  r.state.days['2026-12-15'] = { done: {}, cleared: true };
  const r2 = L.rollover(r.state, new Date(2026, 11, 16, 10));
  assert.equal(r2.state.templates.find(t => t.id === 'steps').target, 5500);

  let d = L.newState(new Date(2026, 11, 1, 10));
  stepsDays(d, '2026-12-01', 14, 6);
  d.lastDay = '2026-12-14';
  assert.equal(L.rollover(d, new Date(2026, 11, 15, 10)).state.templates.find(t => t.id === 'steps').target, 4500);

  let m = L.newState(new Date(2026, 11, 1, 10));
  stepsDays(m, '2026-12-01', 14, 9);
  m.lastDay = '2026-12-14';
  const rm = L.rollover(m, new Date(2026, 11, 15, 10));
  assert.equal(rm.state.templates.find(t => t.id === 'steps').target, 5000);
  assert.ok(!rm.events.some(e => e.type === 'steps'));
});
