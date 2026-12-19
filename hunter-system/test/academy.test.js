import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';
import * as S from '../study.js';

const MON = new Date(2026, 11, 21, 10), MONK = '2026-12-21';
const SUN = new Date(2026, 11, 27, 10), SUNK = '2026-12-27';

function finishEnglish(st, key) {
  st = S.introduceWords(st, key);
  for (let i = 0; i < 300; i++) { const c = S.dueFor(st, key, 'en')[0]; if (!c) break; st = S.gradeCard(st, c.id, 3, key); }
  const wd = new Date(key + 'T12:00').getDay();
  if (S.enPlan(st, key, wd).parts.some(p => p.id === 'gram')) S.grammarFor(st, key).ex.forEach((x, i) => { st = S.answerGrammar(st, key, i, x.a[0]); });
  if (S.enPlan(st, key, wd).parts.some(p => p.id === 'test')) S.testItems(st, key).forEach((x, i) => { st = S.answerTest(st, key, i, x.a[0]); });
  st = S.saveListen(st, key, 'I listened to a short story about work.');
  if (S.enPlan(st, key, wd).parts.some(p => p.id === 'speak')) st = S.saveSpeak(st, key, [['a1', 'b1'], ['a2', 'b2'], ['a3', 'b3']]);
  return st;
}

test('new state is v3 with study and study quests', () => {
  const s = L.newState(MON);
  assert.equal(s.v, 3);
  assert.ok(S.validStudy(s.study));
  const qs = L.questsForDay(s, MONK);
  const eng = qs.find(q => q.id === 'eng'), fin = qs.find(q => q.id === 'fin');
  assert.equal(eng.study, 'en'); assert.equal(eng.xp, 40); assert.equal(eng.title, 'English: сессия дня');
  assert.equal(fin.study, 'fin'); assert.equal(fin.xp, 35); assert.equal(fin.title, 'Фин. анализ: урок дня');
});

test('study quests cannot be checked until the session is ready', () => {
  let s = L.newState(MON);
  let r = L.toggleQuest(s, MONK, 'eng', MON);
  assert.equal(r.events[0].type, 'short');
  assert.ok(!r.state.days[MONK]?.done?.eng);
  s = { ...s, study: finishEnglish(s.study, MONK) };
  r = L.toggleQuest(s, MONK, 'eng', MON);
  assert.equal(r.state.days[MONK].done.eng.xp, 40);
  assert.equal(r.state.stats.eng, 2);
  const u = L.toggleQuest(r.state, MONK, 'eng', MON);
  assert.ok(!u.state.days[MONK].done.eng);
  assert.equal(u.state.totalXp, s.totalXp);
});

test('finance quest needs a passed lesson', () => {
  let s = L.newState(MON);
  assert.equal(L.toggleQuest(s, MONK, 'fin', MON).events[0].type, 'short');
  let st = S.readLesson(s.study, MONK);
  S.finProblems(st, MONK).forEach((p, i) => { st = S.answerFin(st, MONK, i, String(p.a)); });
  s = { ...s, study: st };
  const r = L.toggleQuest(s, MONK, 'fin', MON);
  assert.equal(r.state.days[MONK].done.fin.xp, 35);
  assert.equal(r.state.stats.int, 2);
});

test('a won Sunday test adds 40 bonus XP to the English quest', () => {
  let s = L.newState(MON);
  s = { ...s, study: finishEnglish(s.study, MONK) };
  s = { ...s, study: finishEnglish(s.study, SUNK) };
  assert.ok(S.testResult(s.study, SUNK).win);
  const r = L.toggleQuest(s, SUNK, 'eng', SUN);
  assert.equal(r.state.days[SUNK].done.eng.xp, 80);
  assert.ok(r.events.some(e => e.type === 'testWin' && e.score === 100));
});

test('v2 save migrates to v3 with fresh study and study quests', () => {
  const v2 = L.newState(MON);
  delete v2.study; v2.v = 2;
  v2.templates = v2.templates.map(t => (t.id === 'eng' ? { id: 'eng', title: 'English 15 мин / 10 слов', stat: 'eng', xp: 30 } : t.id === 'fin' ? { id: 'fin', title: 'Фин. анализ 15 мин', stat: 'int', xp: 30 } : t));
  const s = L.importState(JSON.stringify(v2));
  assert.equal(s.v, 3);
  assert.ok(S.validStudy(s.study));
  assert.equal(s.templates.find(t => t.id === 'eng').study, 'en');
  assert.equal(s.templates.find(t => t.id === 'fin').title, 'Фин. анализ: урок дня');
});

test('import rejects a broken study object', () => {
  const s = L.newState(MON);
  assert.equal(L.importState(JSON.stringify({ ...s, study: { cards: 5 } })), null);
  assert.ok(L.importState(JSON.stringify(s)));
});

test('hard day keeps study optional', () => {
  const s = L.setMinimal(L.newState(MON), MONK, true).state;
  assert.ok(!L.questsForDay(s, MONK).some(q => q.study && !q.optional));
});
