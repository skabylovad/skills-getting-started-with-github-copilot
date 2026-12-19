import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../study.js';
import * as D from '../drills.js';
import { GRAMMAR } from '../course-en.js';

const MON = '2026-12-21';
const card = (id, due) => ({ id, deck: 'en', front: 'a', back: 'b', ex: '', due, ivl: 3, ease: 2.5, reps: 2, lapses: 0 });

test('Again sends the card to the back of today\'s queue', () => {
  let st = S.newStudy(); st.cards = [card('a', MON), card('b', MON), card('c', MON)];
  st = S.gradeCard(st, 'a', 1, MON);
  assert.deepEqual(S.dueFor(st, MON, 'en').map(c => c.id), ['b', 'c', 'a']);
});

test('grammar check does not strip "to" or articles; word test does', () => {
  assert.ok(!S.isRight({ a: ['to study'] }, 'study'));
  assert.ok(S.isRight({ a: ['to study'] }, 'to study'));
  assert.ok(S.isRight({ a: ['a colleague'], kind: 'word' }, 'colleague'));
  assert.ok(S.isRight({ a: ['Sorry, I didn’t catch that'], kind: 'word' }, 'sorry i didnt catch that') || S.isRight({ a: ['Sorry, I didn’t catch that'], kind: 'word' }, "sorry i didn't catch that"));
  const g13 = GRAMMAR.find(g => g.id === 'g13').ex[1];
  assert.ok(!S.isRight(g13, 'is'), '"She is already finished" must not pass');
  assert.ok(S.isRight(g13, 'has'));
});

test('content fixes: alternative correct answers accepted; no trivial item', () => {
  const ex = (id, n) => GRAMMAR.find(g => g.id === id).ex[n];
  assert.ok(S.isRight(ex('g14', 5), 'had been'));
  assert.ok(S.isRight(ex('g10', 5), "couldn't"));
  assert.ok(S.isRight(ex('g20', 2), 'in which'));
  const g9 = ex('g09', 5);
  assert.ok(!g9.a.some(a => g9.q.includes(`(${a})`)), 'answer is not just the given word');
});

test('packs: inherited names are not drills; module must exist; examples strings', () => {
  const base = { id: 'f99', mod: 'm5', title: 't', theory: 't', example: 'e', terms: [['a', 'b', 'c']] };
  assert.ok(S.importPack(S.newStudy(), { type: 'fin-lessons', items: [{ ...base, drill: 'toString' }] }).error);
  assert.ok(S.importPack(S.newStudy(), { type: 'fin-lessons', items: [{ ...base, drill: 'moic', mod: 'zz' }] }).error);
  assert.ok(S.importPack(S.newStudy(), { type: 'en-grammar', items: [{ id: 'gx', title: 't', rule: 'r', examples: [5], ex: [{ q: '___', a: ['a'] }, { q: '___', a: ['a'] }, { q: '___', a: ['a'] }] }] }).error);
});

test('parseNum understands thousands separators', () => {
  assert.equal(D.parseNum('1,331'), 1331);
  assert.equal(D.parseNum('1,000.5'), 1000.5);
  assert.equal(D.parseNum('1.250,75'), 1250.75);
  assert.equal(D.parseNum('12,5'), 12.5);
  assert.equal(D.parseNum('0,125'), 0.125);
  assert.equal(D.parseNum('2 399,69'), 2399.69);
});

test('ratios and years accept 1-decimal rounding', () => {
  assert.ok(D.check({ a: 1.37, unit: 'x' }, '1,4'));
  assert.ok(D.check({ a: 2.38, unit: 'лет' }, '2,4'));
  assert.ok(!D.check({ a: 1.37, unit: 'x' }, '1,5'));
  assert.ok(!D.check({ a: 12.68, unit: '%' }, '12,5'));
});

test('Saturday case stays after the whole course is done', () => {
  const st = S.newStudy(); st.fin.l = 25;
  assert.equal(S.finPlan(st, '2026-12-26', 6).kind, 'case');
  assert.equal(S.finPlan(st, MON, 1).kind, 'mix');
});

test('enWordCount is shared and counts contractions as one word', () => {
  assert.equal(S.enWordCount("It's a talk, isn't"), 4);
});

test('minutes: one graded card or a word list alone is not a finished part', () => {
  let st = S.newStudy(); st.cards = [card('a', MON), card('b', MON)];
  st = S.gradeCard(st, 'a', 3, MON);
  assert.equal(S.progress(st).enMin, 0);
  st = S.gradeCard(st, 'b', 3, MON);
  st = S.introduceWords(st, MON);
  assert.equal(S.progress(st).enMin, 0, 'words introduced but not reviewed yet');
  for (let i = 0; i < 50; i++) { const c = S.dueFor(st, MON, 'en')[0]; if (!c) break; st = S.gradeCard(st, c.id, 3, MON); }
  assert.equal(S.progress(st).enMin, 12, 'words 5 + reviews 7');
});

test('pruning old days keeps hours and test history', () => {
  let st = S.newStudy();
  for (let i = 0; i < 130; i++) {
    const d = new Date(2026, 0, 1 + i, 12), k = d.toISOString().slice(0, 10);
    st.en.days[k] = { listen: 'one two three four five six' };
  }
  st.en.days['2026-01-04'].test = { items: [{ q: '___', a: ['a'] }], ans: [{ text: 'a', ok: true }] };
  const before = S.progress(st);
  st = S.pruneStudy(st, 120);
  assert.equal(Object.keys(st.en.days).length, 120);
  const after = S.progress(st);
  assert.equal(after.enMin, before.enMin);
  assert.equal(after.tests.length, before.tests.length);
  assert.ok(S.validStudy(st));
});

test('validStudy rejects bad packs and day shapes', () => {
  assert.ok(!S.validStudy({ ...S.newStudy(), packs: { words: {}, grammar: [], fin: [] } }));
  const st = S.newStudy(); st.en.days.x = { test: { items: 5, ans: [] } };
  assert.ok(!S.validStudy(st));
  const st2 = S.newStudy(); st2.en.days.x = 'zzz';
  assert.ok(!S.validStudy(st2));
});
