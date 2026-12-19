import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';
import { questArt, pathModel, bossCard, waitingTiles, gateArt, chestArt, shadowArt, gearArt } from '../ui-model.js';

test('questArt maps default quest ids to their drawn icons', () => {
  assert.equal(questArt({ id: 'dumbbell', stat: 'str' }), 'img/q-str.webp');
  assert.equal(questArt({ id: 'eng', stat: 'eng' }), 'img/q-eng.webp');
  assert.equal(questArt({ id: 'fin', stat: 'int' }), 'img/q-fin.webp');
  assert.equal(questArt({ id: 'steps', stat: 'end' }), 'img/q-steps.webp');
  assert.equal(questArt({ id: 'bjj', stat: 'bjj' }), 'img/q-bjj.webp');
  assert.equal(questArt({ id: 'weigh', stat: 'end' }), 'img/q-weigh.webp');
  assert.equal(questArt({ id: 'penalty', stat: 'str' }), 'img/q-penalty.webp');
});

test('questArt falls back to the stat for custom templates', () => {
  assert.equal(questArt({ id: 't1abc', stat: 'int' }), 'img/q-fin.webp');
  assert.equal(questArt({ id: 't2', stat: 'end' }), 'img/q-steps.webp');
  assert.equal(questArt({ id: 't3', stat: 'zzz' }), 'img/q-str.webp');
});

test('pathModel with no quests has zero totals', () => {
  const m = pathModel([], { done: {} });
  assert.deepEqual([m.done, m.total, m.left, m.nodes.length], [0, 0, 0, 0]);
});

test('pathModel counts done and left quests', () => {
  const qs = [{ id: 'dumbbell', title: 'A', stat: 'str' }, { id: 'eng', title: 'B', stat: 'eng' }];
  const m = pathModel(qs, { done: { dumbbell: { xp: 30 } } });
  assert.equal(m.done, 1);
  assert.equal(m.left, 1);
  assert.equal(m.nodes[0].done, true);
  assert.equal(m.nodes[1].done, false);
  assert.equal(m.nodes[1].art, 'img/q-eng.webp');
  assert.equal(m.cleared, false);
});

test('bossCard shows percent, ten segments and hits left', () => {
  const c = bossCard({ name: 'Костяной Страж', hp: 50, maxHp: 100, defeated: false }, '2026-12-16', 30);
  assert.equal(c.pct, 50);
  assert.equal(c.segs.length, 10);
  assert.equal(c.segs.filter(Boolean).length, 5);
  assert.equal(c.hitsLeft, 2);
  assert.equal(c.art, 'img/boss-0.webp');
});

test('bossCard for a defeated boss has no hits left', () => {
  const c = bossCard({ name: 'Королева Роя', hp: 0, maxHp: 100, defeated: true }, '2026-12-16', 30);
  assert.equal(c.defeated, true);
  assert.equal(c.hitsLeft, 0);
  assert.equal(c.pct, 0);
  assert.equal(c.art, 'img/boss-1.webp');
});

test('bossCard days left counts to the end of the week', () => {
  // 2026-12-16 is a Wednesday: Wed..Sun = 5 days
  assert.equal(bossCard({ name: 'x', hp: 1, maxHp: 1 }, '2026-12-16', 30).daysLeft, 5);
});

test('waitingTiles: no chests means chest tile not ready', () => {
  const s = L.newState(new Date(2026, 11, 16, 12));
  const tiles = waitingTiles(s, new Date(2026, 11, 16, 12), '2026-12-16');
  assert.deepEqual(tiles.map(t => t.kind), ['chest', 'loot', 'boss']);
  assert.equal(tiles[0].ready, false);
});

test('waitingTiles: an unopened chest is ready and named by rarity', () => {
  const s = L.newState(new Date(2026, 11, 16, 12));
  s.chests.push({ id: 'day-x', rarity: 'rare', day: '2026-12-16' });
  const t = waitingTiles(s, new Date(2026, 11, 16, 12), '2026-12-16')[0];
  assert.equal(t.ready, true);
  assert.equal(t.art, 'img/chest-rare.webp');
});

test('art path helpers', () => {
  assert.equal(gateArt('C'), 'img/gate-C.webp');
  assert.equal(chestArt('epic'), 'img/chest-epic.webp');
  assert.equal(chestArt('bogus'), 'img/chest-common.webp');
  assert.equal(shadowArt(2), 'img/shadow-2.webp');
  assert.equal(gearArt('armor'), 'img/gear-armor.webp');
});

test('waitingTiles: empty loot says it is still accumulating', () => {
  const now = new Date(2026, 11, 16, 12);
  const s = L.newState(now);
  s.lastCollect = now.getTime();
  const t = waitingTiles(s, now, '2026-12-16')[1];
  assert.equal(t.ready, false);
  assert.equal(t.sub, 'копится во Вратах');
});

test('questArt: workout and minimum use strength, waist uses scales, habits use food', async () => {
  assert.equal(questArt({ id: 'workout', stat: 'str' }), 'img/q-str.webp');
  assert.equal(questArt({ id: 'minimum', stat: 'str' }), 'img/q-str.webp');
  assert.equal(questArt({ id: 'waist', stat: 'end' }), 'img/q-weigh.webp');
  assert.equal(questArt({ id: 'h-sweet', stat: 'end', habit: true }), 'img/q-food.webp');
});

test('weightTrend: moving average over the last 4 weigh-ins', async () => {
  const { weightTrend } = await import('../ui-model.js');
  const t = weightTrend([{ key: 'a', kg: 120 }, { key: 'b', kg: 118 }, { key: 'c', kg: 119 }, { key: 'd', kg: 117 }, { key: 'e', kg: 116 }]);
  assert.deepEqual(t.map(x => x.avg), [120, 119, 119, 118.5, 117.5]);
  assert.deepEqual(weightTrend([]), []);
});
