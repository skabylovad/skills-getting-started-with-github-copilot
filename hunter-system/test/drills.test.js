import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../drills.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);

test('rng is deterministic per seed', () => {
  const a = D.rng('x'), b = D.rng('x'), c = D.rng('y');
  const s1 = [a(), a(), a()], s2 = [b(), b(), b()];
  assert.deepEqual(s1, s2);
  assert.notDeepEqual(s1, [c(), c(), c()]);
  assert.ok(s1.every(v => v >= 0 && v < 1));
});

test('formulas match textbook values', () => {
  near(D.F.fv(100, 0.1, 2), 121);
  near(D.F.pv(121, 0.1, 2), 100);
  near(D.F.ear(0.12, 12), 0.1268250301);
  near(D.F.annuity(100, 0.1, 3), 248.6851991);
  near(D.F.gordon(10, 0.1, 0.05), 200);
  near(D.F.npv(0.1, [-100, 60, 60]), 4.132231405);
  near(D.F.npv(D.F.irr([-100, 60, 60]), [-100, 60, 60]), 0, 1e-6);
  near(D.F.wacc(60, 40, 0.12, 0.08, 0.2), 0.0976);
  near(D.F.capm(0.04, 1.2, 0.06), 0.112);
  near(D.F.cagr(2.5, 5), 0.2011244864);
});

test('every drill is deterministic, finite and accepts its own answer', () => {
  for (const id of Object.keys(D.DRILLS)) {
    for (const seed of ['a', 'b', 'c', 'd']) {
      const p = D.make(id, seed), p2 = D.make(id, seed);
      assert.equal(p.q, p2.q, id);
      assert.ok(Number.isFinite(p.a), `${id} answer finite`);
      assert.ok(p.q.length > 20 && p.hint.length > 5, id);
      assert.ok(D.check(p, String(p.a)), `${id} accepts own answer`);
      assert.ok(!D.check(p, String(p.a + Math.max(1, Math.abs(p.a) * 0.05))), `${id} rejects 5% off`);
    }
  }
  assert.ok(Object.keys(D.DRILLS).length >= 25);
});

test('parseNum accepts comma, spaces, %, currency and minus sign', () => {
  assert.equal(D.parseNum('12,5'), 12.5);
  assert.equal(D.parseNum(' 1 250,75 '), 1250.75);
  assert.equal(D.parseNum('9.8%'), 9.8);
  assert.equal(D.parseNum('$300'), 300);
  assert.equal(D.parseNum('2,1x'), 2.1);
  assert.equal(D.parseNum('−4'), -4);
  assert.ok(Number.isNaN(D.parseNum('abc')));
  assert.ok(Number.isNaN(D.parseNum('')));
});

test('check uses 1% relative tolerance with 0.01 floor', () => {
  const p = { a: 100 };
  assert.ok(D.check(p, '100,9')); assert.ok(!D.check(p, '101.5'));
  assert.ok(D.check({ a: 0.5 }, '0.51')); assert.ok(!D.check({ a: 0.5 }, '0.52'));
});
