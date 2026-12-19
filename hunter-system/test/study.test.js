import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../study.js';
import { GRAMMAR, WORDS } from '../course-en.js';
import { FIN_LESSONS } from '../course-fin.js';

const MON = '2026-12-21', TUE = '2026-12-22', SAT = '2026-12-26', SUN = '2026-12-27';
const wdOf = k => new Date(k + 'T12:00').getDay();
const en = (st, k) => S.enPlan(st, k, wdOf(k));
const fin = (st, k) => S.finPlan(st, k, wdOf(k));
const part = (plan, id) => plan.parts.find(p => p.id === id);

function reviewAll(st, k, grade = 3) {
  for (let i = 0; i < 300; i++) {
    const c = S.dueFor(st, k, 'en')[0];
    if (!c) break;
    st = S.gradeCard(st, c.id, grade, k);
  }
  return st;
}
function passGrammar(st, k) {
  const g = S.grammarFor(st, k);
  g.ex.forEach((x, i) => { st = S.answerGrammar(st, k, i, x.a[0]); });
  return st;
}
function passFin(st, k) {
  st = S.readLesson(st, k);
  S.finProblems(st, k).forEach((p, i) => { st = S.answerFin(st, k, i, String(p.a)); });
  return st;
}

test('Monday English plan: words, reviews, grammar, listening; no speaking or test', () => {
  const p = en(S.newStudy(), MON);
  assert.deepEqual(p.parts.map(x => x.id), ['words', 'rev', 'gram', 'listen']);
  assert.ok(!part(p, 'rev').done, 'reviews are not done before today\'s words are introduced');
  assert.ok(!p.ready);
  const t = en(S.newStudy(), TUE);
  assert.ok(part(t, 'speak'), 'Tuesday has speaking');
});

test('introducing words makes 8 cards due today; reviews part done after grading all', () => {
  let st = S.introduceWords(S.newStudy(), MON);
  assert.equal(st.cards.length, 8);
  assert.equal(st.cards[0].front, WORDS[0][1]);
  assert.equal(S.dueFor(st, MON, 'en').length, 8);
  assert.ok(part(en(st, MON), 'words').done);
  assert.ok(!part(en(st, MON), 'rev').done);
  st = reviewAll(st, MON);
  assert.ok(part(en(st, MON), 'rev').done);
  // повторный ввод в тот же день ничего не добавляет
  assert.equal(S.introduceWords(st, MON).cards.length, 8);
});

test('no new words when review debt is above 80', () => {
  let st = S.newStudy();
  st.cards = Array.from({ length: 81 }, (_, i) => ({ id: 'x' + i, deck: 'en', front: 'a', back: 'b', ex: '', due: '2026-12-01', ivl: 3, ease: 2.5, reps: 2, lapses: 0 }));
  const w = part(en(st, MON), 'words');
  assert.equal(w.need, 0); assert.ok(w.done);
  assert.equal(S.introduceWords(st, MON).cards.length, 81);
});

test('reviews part is done after 100 reviews even if more are due', () => {
  let st = S.newStudy();
  st.cards = Array.from({ length: 150 }, (_, i) => ({ id: 'x' + i, deck: 'en', front: 'a', back: 'b', ex: '', due: '2026-12-01', ivl: 3, ease: 2.5, reps: 2, lapses: 0 }));
  for (let i = 0; i < 100; i++) st = S.gradeCard(st, 'x' + i, 3, MON);
  // долг упал до 50 — новые слова снова доступны; после них повторение закрыто по лимиту дня
  assert.ok(!part(en(st, MON), 'words').done);
  st = S.introduceWords(st, MON);
  assert.ok(S.dueFor(st, MON, 'en').length > 0);
  assert.ok(part(en(st, MON), 'rev').done);
});

test('grammar: 80% passes and advances once; below 80% can retry', () => {
  let st = S.newStudy();
  const g = S.grammarFor(st, MON);
  assert.equal(g.id, GRAMMAR[0].id);
  for (let i = 0; i < 6; i++) st = S.answerGrammar(st, MON, i, i < 4 ? g.ex[i].a[0] : 'zzz');
  assert.ok(!part(en(st, MON), 'gram').done);
  assert.equal(st.en.g, 0);
  st = S.retryGrammar(st, MON);
  st = passGrammar(st, MON);
  assert.ok(part(en(st, MON), 'gram').done);
  assert.equal(st.en.g, 1);
  assert.equal(S.grammarFor(st, MON).id, GRAMMAR[0].id, 'today stays on the same lesson');
  assert.equal(S.grammarFor(st, TUE).id, GRAMMAR[1].id);
});

test('normAns accepts curly apostrophes, contractions and trailing punctuation', () => {
  assert.equal(S.normAns("Don’t eat."), S.normAns('do not eat'));
  assert.equal(S.normAns("  I'M  "), S.normAns('i am'));
  assert.equal(S.normAns("won't"), S.normAns('will not'));
  assert.equal(S.normAns("can't"), S.normAns('cannot'));
  assert.ok(S.isRight({ a: ["'s", 'is'] }, 'is'));
  assert.ok(!S.isRight({ a: ['went'] }, 'goed'));
});

test('listening needs a sentence of at least 5 English words', () => {
  let st = S.saveListen(S.newStudy(), MON, 'очень интересно');
  assert.ok(!part(en(st, MON), 'listen').done);
  st = S.saveListen(st, MON, 'They talked about healthy food habits.');
  assert.ok(part(en(st, MON), 'listen').done);
});

test('speaking turns 3 mistakes into my-deck cards, resaving replaces them', () => {
  const pairs = [['I go yesterday', 'I went yesterday'], ['He work', 'He works'], ['I am agree', 'I agree']];
  let st = S.saveSpeak(S.newStudy(), TUE, pairs.slice(0, 2));
  assert.ok(!part(en(st, TUE), 'speak').done);
  st = S.saveSpeak(st, TUE, pairs);
  assert.ok(part(en(st, TUE), 'speak').done);
  assert.equal(st.cards.filter(c => c.deck === 'my').length, 3);
  st = S.saveSpeak(st, TUE, pairs);
  assert.equal(st.cards.filter(c => c.deck === 'my').length, 3);
  assert.equal(S.dueFor(st, TUE, 'en').length, 0, 'mistake cards do not reopen today\'s reviews');
  assert.equal(S.dueFor(st, '2026-12-23', 'en').length, 3, 'they come back tomorrow in the English queue');
});

test('Sunday mini-test replaces grammar after something was learned; 70% wins', () => {
  let st = S.newStudy();
  assert.ok(part(en(st, SUN), 'gram'), 'first Sunday with nothing learned is a normal lesson');
  st = passGrammar(S.introduceWords(st, MON), MON);
  const p = en(st, SUN);
  assert.ok(part(p, 'test') && !part(p, 'gram'));
  const items = S.testItems(st, SUN);
  assert.equal(items.length, 14, '6 grammar items of lesson 1 + 8 words, no repeats');
  assert.equal(new Set(items.map(i => i.q)).size, 14);
  assert.deepEqual(S.testItems(st, SUN), items, 'same items on reopen');
  items.forEach((it, i) => { st = S.answerTest(st, SUN, i, i < 10 ? it.a[0] : 'zzz'); });
  assert.ok(part(en(st, SUN), 'test').done);
  assert.deepEqual(S.testResult(st, SUN), { done: true, right: 10, total: 14, score: 71, win: true });
  st = S.answerTest(st, SUN, 0, 'zzz');
  assert.equal(S.testResult(st, SUN).win, false, '9 of 14 is below 70%');
});

test('finance lesson: read + 4 of 5 correct; advances once and adds term cards', () => {
  let st = S.newStudy();
  assert.equal(fin(st, MON).kind, 'lesson');
  assert.equal(S.finLesson(st, MON).id, FIN_LESSONS[0].id);
  const probs = S.finProblems(st, MON);
  assert.equal(probs.length, 5);
  assert.deepEqual(S.finProblems(st, MON).map(p => p.q), probs.map(p => p.q), 'same problems on reopen');
  st = S.readLesson(st, MON);
  probs.forEach((p, i) => { st = S.answerFin(st, MON, i, i === 0 ? '-1' : String(p.a).replace('.', ',')); });
  assert.ok(part(fin(st, MON), 'lesson').done);
  assert.equal(st.fin.l, 1);
  assert.equal(st.cards.filter(c => c.deck === 'fin').length, FIN_LESSONS[0].terms.length);
  st = S.answerFin(st, MON, 0, String(probs[0].a));
  assert.equal(st.fin.l, 1, 'answer change does not advance again');
});

test('finance: 3 of 5 fails; retry gives new numbers', () => {
  let st = S.readLesson(S.newStudy(), MON);
  const probs = S.finProblems(st, MON);
  probs.forEach((p, i) => { st = S.answerFin(st, MON, i, i < 3 ? String(p.a) : '0'); });
  assert.ok(!part(fin(st, MON), 'lesson').done);
  st = S.retryFin(st, MON);
  assert.notDeepEqual(S.finProblems(st, MON).map(p => p.q), probs.map(p => p.q));
  assert.equal(S.finDay(st, MON).ans.length, 0);
});

test('finance weekends: Saturday case and Sunday mix only after enough lessons', () => {
  let st = S.newStudy();
  assert.equal(fin(st, SAT).kind, 'lesson');
  assert.equal(fin(st, SUN).kind, 'lesson');
  st.fin.l = 14;
  assert.equal(fin(st, SAT).kind, 'case');
  assert.equal(fin(st, SUN).kind, 'mix');
  assert.equal(S.finProblems(st, SUN).length, 6);
  st = S.saveCase(st, SAT, { growth: '12', margin: '40', roe: '35', lev: '0,5', fcf: '500' }, 'Short.');
  assert.ok(!part(fin(st, SAT), 'case').done);
  st = S.saveCase(st, SAT, { growth: '12', margin: '40', roe: '35', lev: '0,5', fcf: '500', pe: '9' }, 'Kaspi grows fast and keeps high margins. Debt is low, so risk is moderate.', 'Kaspi.kz');
  assert.ok(part(fin(st, SAT), 'case').done);
});

test('after the whole finance course weekdays become mixed practice', () => {
  const st = S.newStudy(); st.fin.l = FIN_LESSONS.length;
  assert.equal(fin(st, MON).kind, 'mix');
  assert.equal(S.finProblems(st, MON).length, 6);
});

test('finance terms due today are part of the finance session', () => {
  let st = passFin(S.newStudy(), MON);
  assert.ok(fin(st, MON).ready, 'new terms are not due on the day they are added');
  const p = fin(st, TUE);
  assert.ok(!part(p, 'terms').done);
  for (const c of S.dueFor(st, TUE, 'fin')) st = S.gradeCard(st, c.id, 3, TUE);
  assert.ok(part(fin(st, TUE), 'terms').done);
});

test('progress: hours from finished parts, mature words, module accuracy', () => {
  let st = S.introduceWords(S.newStudy(), MON);
  st = reviewAll(st, MON);
  st = passGrammar(st, MON);
  st = S.saveListen(st, MON, 'I listened to a story about money.');
  assert.ok(en(st, MON).ready);
  st = passFin(st, MON);
  st.cards[0].ivl = 30;
  const pr = S.progress(st);
  assert.equal(pr.enMin, 30);
  assert.equal(pr.words, 8); assert.equal(pr.mature, 1);
  assert.equal(pr.grammarDone, 1); assert.equal(pr.finDone, 1);
  assert.equal(pr.finAcc.m1, 100);
  assert.equal(pr.b1Pct, Math.round(30 / 60 / 200 * 100));
});

test('validStudy rejects broken data and accepts a fresh one', () => {
  assert.ok(S.validStudy(S.newStudy()));
  assert.ok(!S.validStudy({ cards: 'x' }));
  assert.ok(!S.validStudy({ ...S.newStudy(), cards: [{ id: 1 }] }));
});

test('importPack adds new words and lessons, rejects junk and duplicates', () => {
  let st = S.newStudy();
  assert.ok(S.importPack(st, 'nope').error);
  assert.ok(S.importPack(st, { type: 'en-words', items: [['go to work', 'x', 'y']] }).error, 'duplicate of course word');
  let r = S.importPack(st, { type: 'en-words', items: [['carry out', 'проводить', 'We carried out due diligence.'], ['bad']] });
  assert.equal(r.added, 1); st = r.st;
  assert.equal(S.progress(st).wordsAll, 241);
  r = S.importPack(st, { type: 'fin-lessons', items: [{ id: 'f26', mod: 'm5', title: 'Waterfall', theory: 't', example: 'e', drill: 'moic', terms: [['a', 'b', 'c']] }, { id: 'f27', drill: 'nope' }] });
  assert.equal(r.added, 1); st = r.st;
  st.fin.l = 25;
  assert.equal(S.finLesson(st, MON).id, 'f26');
  r = S.importPack(st, { type: 'en-grammar', items: [{ id: 'g25', title: 'Used to', rule: 'r', examples: ['a'], ex: [{ q: 'I ___ be', a: ['used to'] }, { q: '___', a: ['a'] }, { q: '___ b', a: ['b'] }] }] });
  assert.equal(r.added, 1);
});
