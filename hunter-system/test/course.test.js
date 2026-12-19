import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../course-en.js';
import * as C from '../course-fin.js';
import { DRILLS } from '../drills.js';

const filled = s => typeof s === 'string' && s.trim().length > 0;

test('English words: 240 unique phrases with translation and example', () => {
  assert.equal(E.WORDS.length, 240);
  const seen = new Set();
  for (const [en, ru, ex] of E.WORDS) {
    assert.ok(filled(en) && filled(ru) && filled(ex), en);
    assert.ok(!seen.has(en.toLowerCase()), 'duplicate ' + en); seen.add(en.toLowerCase());
    assert.ok(/[a-z]/i.test(ex), 'example is English: ' + en);
  }
});

test('Grammar: 24 lessons, 6 exercises each with accepted answers', () => {
  assert.equal(E.GRAMMAR.length, 24);
  const ids = new Set();
  for (const g of E.GRAMMAR) {
    assert.ok(!ids.has(g.id)); ids.add(g.id);
    assert.ok(filled(g.title) && filled(g.rule) && g.examples.length >= 2, g.id);
    assert.equal(g.ex.length, 6, g.id);
    for (const x of g.ex) {
      assert.ok(filled(x.q) && x.q.includes('___'), `${g.id}: ${x.q}`);
      assert.ok(Array.isArray(x.a) && x.a.length >= 1 && x.a.every(filled), `${g.id}: ${x.q}`);
    }
  }
  assert.ok(E.LISTEN.length >= 2 && E.LISTEN.every(l => l.url.startsWith('https://')));
  assert.ok(E.SPEAK.length >= 12 && E.SPEAK.every(filled));
  assert.ok(E.TUTOR_PROMPT.includes('{topic}'));
});

test('Finance: 25 lessons in 5 modules, each with a real drill and terms', () => {
  assert.equal(C.FIN_LESSONS.length, 25);
  assert.equal(C.MODULES.length, 5);
  const ids = new Set();
  for (const l of C.FIN_LESSONS) {
    assert.ok(!ids.has(l.id)); ids.add(l.id);
    assert.ok(C.MODULES.some(m => m.id === l.mod), l.id);
    assert.ok(filled(l.title) && l.theory.length > 150 && filled(l.example) && filled(l.deeper), l.id);
    assert.ok(l.drill in DRILLS, `${l.id}: drill ${l.drill}`);
    assert.ok(l.terms.length >= 2 && l.terms.every(t => t.length === 3 && t.every(filled)), l.id);
  }
  assert.equal(C.CASE_METRICS.length, 6);
});
