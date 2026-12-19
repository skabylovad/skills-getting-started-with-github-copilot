import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';
import { newPlain } from './helpers.js';

const MON = new Date(2026, 11, 21, 10);
const KEY = '2026-12-21';

test('weigh toggle cannot farm record rewards', () => {
  let s = L.logWeight(newPlain(MON), '2026-12-14', 121).state;
  s = L.toggleQuest(s, KEY, 'weigh', MON, 120).state;
  const after1 = { lv: s.level, xp: s.xp, end: s.stats.end };
  for (let i = 0; i < 3; i++) {
    s = L.toggleQuest(s, KEY, 'weigh', MON).state;
    s = L.toggleQuest(s, KEY, 'weigh', MON, 120).state;
  }
  assert.deepEqual({ lv: s.level, xp: s.xp, end: s.stats.end }, after1);
  s = L.toggleQuest(s, KEY, 'weigh', MON).state;
  assert.equal(s.weights.length, 1);
});

test('undo across level boundary reverts level and points', () => {
  let s = newPlain(MON); s = L.toggleQuest(s, KEY, 'fin', MON).state; // 30
  s = L.toggleQuest(s, KEY, 'eng', MON).state; // 60
  s = L.toggleQuest(s, KEY, 'steps', MON, 6000).state; // 90
  const before = { level: s.level, xp: s.xp, points: s.points };
  s = L.toggleQuest(s, KEY, 'bjj', MON).state; // +90 → level 2
  assert.equal(s.level, 2); assert.equal(s.points, 3);
  s = L.toggleQuest(s, KEY, 'bjj', MON).state;
  assert.deepEqual({ level: s.level, xp: s.xp, points: s.points }, before);
});

test('allocated points survive as debt, not as free points', () => {
  let s = newPlain(MON); s = L.toggleQuest(s, KEY, 'bjj', MON).state; s = L.toggleQuest(s, KEY, 'fin', MON).state; // 120 → lvl2
  s = L.allocate(s, 'str').state;
  assert.equal(s.points, 2);
  s = L.toggleQuest(s, KEY, 'bjj', MON).state; // back to level 1
  assert.equal(s.level, 1);
  assert.equal(L.allocate(s, 'str').ok, false);
  s = L.toggleQuest(s, KEY, 'bjj', MON).state;
  assert.equal(s.points, 2);
});

test('import rejects bad types and empty states', () => {
  assert.equal(L.importState('{"v":1,"gold":"5"}'), null);
  assert.equal(L.importState('{"v":1,"days":{"2026-12-21":{}}}'), null);
  assert.equal(L.importState('{"v":1,"weights":[{"key":"2026-12-21","kg":"<img>"}]}'), null);
  assert.equal(L.importState('{"v":1,"templates":[{"title":"x","stat":"zzz","xp":10}]}'), null);
  assert.equal(L.importState('{"v":1,"level":"<b>"}'), null);
  const ok = L.importState(L.exportState(L.toggleQuest(newPlain(MON), KEY, 'fin', MON).state));
  assert.equal(ok.xp, 30);
});

test('old export without totalXp migrates', () => {
  const s = L.importState('{"v":1,"level":3,"xp":10}');
  assert.equal(s.level, 3); assert.equal(s.xp, 10);
  assert.equal(s.totalXp, 100 + 283 + 10);
});

test('completed penalty quest stays listed and can be undone', () => {
  let s = newPlain(MON); s.penalty = true;
  s = L.toggleQuest(s, KEY, 'penalty', MON).state;
  assert.ok(L.questsForDay(s, KEY).some(q => q.id === 'penalty'));
  s = L.toggleQuest(s, KEY, 'penalty', MON).state;
  assert.equal(s.penalty, true);
});

test('newer() prefers remote unless local changed after remote', () => {
  assert.equal(L.pickNewer({ rev: 5 }, { rev: 7 }), 'remote');
  assert.equal(L.pickNewer({ rev: 9 }, { rev: 7 }), 'local');
});
