import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';

const T0 = new Date(2026, 11, 21, 10);
const H = 3.6e6;

test('cooldown multiplier', () => {
  const s = L.newState(T0);
  s.stats.str = 10; s.lastTrained.str = '2026-12-16';
  assert.equal(L.effectiveStat(s, 'str', '2026-12-21'), 7); // 5 idle days → 0.7
  s.lastTrained.str = '2026-12-01';
  assert.equal(L.effectiveStat(s, 'str', '2026-12-21'), 5);
  s.lastTrained.str = '2026-12-19';
  assert.equal(L.effectiveStat(s, 'str', '2026-12-21'), 10);
});

test('allocated points not affected by cooldown', () => {
  const s = L.newState(T0);
  s.lastTrained = Object.fromEntries(L.STATS.map(k => [k, '2026-11-01']));
  const base = L.power(s, '2026-12-21');
  s.alloc.str = 4;
  assert.equal(L.power(s, '2026-12-21'), base + 4);
});

test('power formula', () => {
  const s = L.newState(T0); // all 1
  assert.equal(L.power(s, '2026-12-21'), 3 + 1); // 3*1 + 0.5*2
  s.gear.weapon = 2;
  assert.equal(L.power(s, '2026-12-21'), 14);
});

test('offline hunt limited by energy and backwards clock', () => {
  const s = L.newState(T0); s.stats.str = 20; s.energy = 12;
  const p = L.pendingLoot(s, new Date(T0.getTime() + 24 * H));
  assert.equal(p.hours, 12);
  const back = L.pendingLoot(s, new Date(T0.getTime() - H));
  assert.equal(back.gold, 0); assert.equal(back.mana, 0);
});

test('under-powered gate farms at 25%', () => {
  const s = L.newState(T0); s.gate = 'D'; s.energy = 24; // power 4 < 40
  const p = L.pendingLoot(s, new Date(T0.getTime() + 4 * H));
  assert.equal(p.gold, Math.floor(60 * 4 * 0.25));
});

test('rate capped at 1.5x', () => {
  const s = L.newState(T0); s.stats.str = 100; s.energy = 24;
  const p = L.pendingLoot(s, new Date(T0.getTime() + 2 * H));
  assert.equal(p.gold, Math.floor(20 * 2 * 1.5));
});

test('fresh hunter farms E gate at full rate', () => {
  const s = L.newState(T0);
  assert.equal(L.pendingLoot(s, new Date(T0.getTime() + H)).rate, 1);
});

test('collect adds loot and resets timer', () => {
  const s = L.newState(T0); s.energy = 24; // power 4 = E req → rate 1
  const t = new Date(T0.getTime() + 3 * H);
  const r = L.collect(s, t);
  assert.equal(r.state.gold, 60); assert.equal(r.state.mana, 3);
  assert.equal(r.state.lastCollect, t.getTime());
  assert.equal(L.pendingLoot(r.state, t).gold, 0);
});

test('upgrade gear costs and fails without funds', () => {
  const s = L.newState(T0);
  const fail = L.upgradeGear(s, 'weapon');
  assert.equal(fail.ok, false); assert.equal(fail.state, s);
  s.gold = 50; s.mana = 5;
  const ok = L.upgradeGear(s, 'weapon');
  assert.equal(ok.ok, true); assert.equal(ok.state.gear.weapon, 1);
  assert.equal(ok.state.gold, 0); assert.equal(ok.state.mana, 0);
  assert.deepEqual(L.gearCost(1), { gold: 100, mana: 10 });
});

test('allocate spends a point', () => {
  const s = L.newState(T0);
  assert.equal(L.allocate(s, 'str').ok, false);
  s.level = 2; s.points = 3;
  const r = L.allocate(s, 'str');
  assert.equal(r.state.alloc.str, 1); assert.equal(r.state.points, 2);
});

test('setGate switches gate and collects first', () => {
  const s = L.newState(T0); s.energy = 24; s.gate = 'D';
  const r = L.setGate(s, 'E', new Date(T0.getTime() + H));
  assert.equal(r.state.gate, 'E'); assert.equal(r.state.gold, Math.floor(60 * 0.25));
});
