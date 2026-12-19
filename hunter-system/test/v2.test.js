import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';
import { newPlain } from './helpers.js';

const MON = new Date(2026, 11, 21, 10);
const KEY = '2026-12-21';
const H = 3.6e6;

test('weekKey is Monday', () => {
  assert.equal(L.weekKey('2026-12-27'), '2026-12-21');
  assert.equal(L.weekKey('2026-12-21'), '2026-12-21');
  assert.equal(L.weekKey('2026-12-28'), '2026-12-28');
});

test('boss spawns with hp ~70% of week xp and takes quest damage; undo heals', () => {
  let s = newPlain(MON);
  const b = L.currentBoss(s, KEY);
  assert.equal(b.hp, b.maxHp);
  assert.ok(b.maxHp > 300 && b.maxHp < 1500);
  s = L.toggleQuest(s, KEY, 'fin', MON).state;
  assert.equal(L.currentBoss(s, KEY).hp, b.maxHp - 30);
  s = L.toggleQuest(s, KEY, 'fin', MON).state;
  assert.equal(L.currentBoss(s, KEY).hp, b.maxHp);
});

test('killing boss gives reward once, undo reverts', () => {
  let s = newPlain(MON);
  L.currentBoss(s, KEY);
  s = L.toggleQuest(s, KEY, 'fin', MON).state;
  s.boss.hp = 10;
  const g = s.gold;
  const r = L.toggleQuest(s, KEY, 'eng', MON);
  assert.ok(r.events.some(e => e.type === 'bossDown'));
  assert.equal(r.state.boss.defeated, true);
  assert.equal(r.state.counts.bosses, 1);
  assert.equal(r.state.gold, g + 15 + 300);
  assert.equal(r.state.chests.filter(c => c.rarity === 'legendary').length, 1);
  const u = L.toggleQuest(r.state, KEY, 'eng', MON).state;
  assert.equal(u.boss.defeated, false); assert.equal(u.counts.bosses, 0);
  assert.equal(u.gold, g); assert.equal(u.chests.length, 0);
});

test('new week brings new boss, escaped event if alive', () => {
  let s = newPlain(MON);
  s = L.toggleQuest(s, KEY, 'fin', MON).state;
  const r = L.rollover(s, new Date(2026, 11, 28, 10));
  assert.ok(r.events.some(e => e.type === 'bossEscaped'));
  assert.equal(r.state.boss.week, '2026-12-28');
});

test('daily clear gives one chest; undo removes it; rarity deterministic', () => {
  let s = newPlain(MON);
  for (const q of L.questsForDay(s, KEY)) s = L.toggleQuest(s, KEY, q.id, MON, q.target || (q.weigh ? 120 : q.waist ? 110 : undefined)).state;
  assert.equal(s.chests.length, 1);
  assert.equal(s.chests[0].rarity, L.chestRarity(KEY, 0));
  assert.equal(s.counts.clears, 1);
  const u = L.toggleQuest(s, KEY, 'fin', MON).state;
  assert.equal(u.chests.length, 0); assert.equal(u.counts.clears, 0);
});

test('longer streak never lowers chest odds', () => {
  const rank = { common: 0, rare: 1, epic: 2, legendary: 3 };
  for (const k of ['2026-12-21', '2027-01-05', '2027-03-14', '2027-06-01']) {
    assert.ok(rank[L.chestRarity(k, 30)] >= rank[L.chestRarity(k, 0)]);
  }
});

test('open chest gives loot once', () => {
  let s = newPlain(MON);
  s.chests = [{ id: 'c1', rarity: 'epic', day: KEY }];
  const r = L.openChest(s, 'c1');
  assert.equal(r.state.gold, 250); assert.equal(r.state.mana, 20);
  assert.equal(r.state.chests.length, 0);
  assert.equal(L.openChest(r.state, 'c1').ok, false);
});

test('raids counted and undone', () => {
  let s = L.toggleQuest(newPlain(MON), KEY, 'bjj', MON).state;
  assert.equal(s.counts.raids, 1);
  s = L.toggleQuest(s, KEY, 'bjj', MON).state;
  assert.equal(s.counts.raids, 0);
});

test('shadows unlock by best streak and boost farm', () => {
  const s = newPlain(MON);
  assert.equal(L.shadows(s).length, 0);
  const base = L.pendingLoot(s, new Date(MON.getTime() + 10 * H)).gold;
  s.best = 14;
  assert.equal(L.shadows(s).length, 2);
  assert.equal(L.nextShadow(s).days, 30);
  assert.equal(L.pendingLoot(s, new Date(MON.getTime() + 10 * H)).gold, Math.floor(base * 1.2));
});

test('titles reflect real milestones', () => {
  const s = newPlain(MON);
  assert.ok(L.titles(s).every(t => !t.got));
  s.counts.clears = 1; s.best = 7; s.counts.raids = 10;
  s.weights = [{ key: '2026-12-01', kg: 120 }, { key: '2026-12-21', kg: 114.5 }];
  const got = L.titles(s).filter(t => t.got).map(t => t.id);
  for (const id of ['first', 'streak7', 'raids10', 'minus5']) assert.ok(got.includes(id), id);
});

test('shop: buy PS5 hour', () => {
  let s = newPlain(MON);
  assert.equal(L.buy(s, 'ps5').ok, false);
  s.gold = 350;
  const r = L.buy(s, 'ps5');
  assert.equal(r.ok, true); assert.equal(r.state.gold, 50); assert.equal(r.state.shop.ps5, 1);
});

test('old saves without v2 fields import fine', () => {
  const s = L.importState('{"v":1,"level":2,"xp":5}');
  assert.deepEqual(s.chests, []);
  assert.equal(s.counts.raids, 0);
});

test('import rejects malformed v2 fields', () => {
  assert.equal(L.importState('{"v":1,"chests":[{"id":"x","rarity":"<img>"}]}'), null);
  assert.equal(L.importState('{"v":1,"counts":{"raids":"a"}}'), null);
  assert.equal(L.importState('{"v":1,"boss":{"hp":"1"}}'), null);
});
