// Академия: план сессии дня и прогресс. Чистые функции: принимают и возвращают объект учёбы (state.study).
import * as SR from './srs.js';
import * as D from './drills.js';
import { WORDS, GRAMMAR, SPEAK } from './course-en.js';
import { FIN_LESSONS, CASE_METRICS, MODULES } from './course-fin.js';

export const NEW_PER_DAY = 8, DEBT_LIMIT = 80, REV_CAP = 100, FIN_REV_CAP = 30;
export const PASS_GRAMMAR = 0.8, PASS_FIN = 4, PASS_TEST = 0.7, TEST_MAX = 20;
export const SPEAK_DAYS = [0, 2, 4];
export const B1_HOURS = 200;
const MIN = { words: 5, rev: 7, gram: 8, listen: 10, speak: 10, test: 8 };
const CASE_FROM = 13, MIX_FROM = 2;

export const newStudy = () => ({ cards: [], en: { w: 0, g: 0, days: {} }, fin: { l: 0, days: {} }, packs: { words: [], grammar: [], fin: [] } });

const clone = o => structuredClone(o);
const words = st => [...WORDS, ...(st.packs?.words || [])];
const grammar = st => [...GRAMMAR, ...(st.packs?.grammar || [])];
const lessons = st => [...FIN_LESSONS, ...(st.packs?.fin || [])];
const enDay = (st, key) => st.en.days[key] || {};
export const finDay = (st, key) => st.fin.days[key] || { ans: [] };
const hash = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };

function shuffle(arr, seed) {
  const r = D.rng(seed), a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---- Нормализация ответов ----
export function normAns(t) {
  let s = String(t ?? '').toLowerCase().replace(/[’‘`´]/g, "'").replace(/[.!?,;:]+$/g, '').replace(/\s+/g, ' ').trim();
  s = s.replace(/\bwon't\b/g, 'will not').replace(/\bcan't\b/g, 'can not').replace(/\bcannot\b/g, 'can not')
    .replace(/n't\b/g, ' not').replace(/'m\b/g, ' am').replace(/'re\b/g, ' are').replace(/'s\b/g, ' is')
    .replace(/'ve\b/g, ' have').replace(/'ll\b/g, ' will').replace(/'d\b/g, ' would');
  return s.replace(/…/g, '...').replace(/\s+/g, ' ').trim();
}
// Для слов из теста прощаем артикль/«to» и знаки препинания внутри фразы; в грамматике — строго.
const loose = s => s.replace(/[,.!?;:…"]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(a|an|the|to) /, '');
export const isRight = (item, text) => {
  const u = normAns(text);
  if (!u.length) return false;
  return item.a.some(a => { const n = normAns(a); return n === u || (item.kind === 'word' && loose(n) === loose(u)); });
};

// ---- Карточки ----
export const deckOf = kind => (kind === 'fin' ? ['fin'] : ['en', 'my']);
export const dueFor = (st, key, kind) => SR.dueCards(st.cards.filter(c => deckOf(kind).includes(c.deck)), key, 1000);

export function gradeCard(st, id, grade, key) {
  const s = clone(st);
  const i = s.cards.findIndex(c => c.id === id);
  if (i < 0) return st;
  const c = SR.review(s.cards[i], grade, key);
  s.cards.splice(i, 1);
  if (grade === 1) s.cards.push(c); else s.cards.splice(i, 0, c); // «Снова» — в конец очереди дня
  const kind = c.deck === 'fin' ? 'fin' : 'en';
  const day = (kind === 'fin' ? s.fin.days : s.en.days)[key] ||= kind === 'fin' ? { ans: [] } : {};
  day.rev = (day.rev || 0) + 1;
  if (kind === 'en') {
    const wordsDone = !!day.words || newWords(s, key).length === 0;
    if (wordsDone && (dueFor(s, key, 'en').length === 0 || day.rev >= REV_CAP)) day.revDone = true;
  }
  return s;
}

// ---- Английский ----
export function newWords(st, key) {
  const d = enDay(st, key);
  if (d.words) return [];
  const debt = dueFor(st, key, 'en').length;
  if (debt > DEBT_LIMIT) return [];
  return words(st).slice(st.en.w, st.en.w + NEW_PER_DAY);
}

export function introduceWords(st, key) {
  const batch = newWords(st, key);
  if (enDay(st, key).words) return st;
  const s = clone(st);
  const day = s.en.days[key] ||= {};
  for (const [enw, ru, ex] of batch) {
    const id = 'w:' + enw;
    if (!s.cards.some(c => c.id === id)) s.cards.push({ ...SR.newCard(id, 'en', ru, enw, ex), due: key });
  }
  s.en.w += batch.length;
  day.words = batch.length;
  return s;
}

export function grammarFor(st, key) {
  const d = enDay(st, key), all = grammar(st);
  const i = d.gram?.lesson ?? (st.en.g < all.length ? st.en.g : hash(key) % all.length);
  return { ...all[i], index: i };
}

const gramScore = (g, ans = []) => ans.filter(a => a?.ok).length / g.ex.length;

export function answerGrammar(st, key, i, text) {
  const g = grammarFor(st, key);
  const s = clone(st);
  const day = s.en.days[key] ||= {};
  day.gram ||= { lesson: g.index, ans: [], attempt: 0 };
  day.gram.ans[i] = { text: String(text), ok: isRight(g.ex[i], text) };
  if (gramScore(g, day.gram.ans) >= PASS_GRAMMAR - 1e-9 && !day.gram.passed) {
    day.gram.passed = true;
    if (s.en.g === g.index) s.en.g += 1;
  }
  return s;
}

export function retryGrammar(st, key) {
  const s = clone(st);
  const g = s.en.days[key]?.gram;
  if (!g || g.passed) return st;
  g.ans = []; g.attempt += 1;
  return s;
}

export const enWordCount = t => (String(t).match(/[a-z]+(?:'[a-z]+)?/gi) || []).length;
export function saveListen(st, key, text) {
  const s = clone(st);
  (s.en.days[key] ||= {}).listen = String(text).slice(0, 1000);
  return s;
}

export function saveSpeak(st, key, pairs) {
  const s = clone(st);
  const ok = pairs.map(p => p.map(x => String(x || '').trim())).filter(([w, r]) => w && r).slice(0, 3);
  (s.en.days[key] ||= {}).speak = ok;
  s.cards = s.cards.filter(c => !c.id.startsWith(`m:${key}:`));
  ok.forEach(([w, r], i) => s.cards.push({ ...SR.newCard(`m:${key}:${i}`, 'my', `Исправь: «${w}»`, r), due: SR.addDays(key, 1) }));
  return s;
}

export const speakTopic = key => SPEAK[hash(key) % SPEAK.length];

function learned(st) {
  const g = grammar(st).slice(0, Math.min(st.en.g, grammar(st).length));
  const w = words(st).slice(0, st.en.w).filter(([e]) => !e.includes('…'));
  return { g, w };
}

export function testItems(st, key) {
  const d = enDay(st, key);
  if (d.test?.items) return d.test.items;
  const { g, w } = learned(st);
  const wordItems = shuffle(w, 'tw' + key).slice(0, TEST_MAX / 2).map(([e, ru]) => ({ q: `По-английски: «${ru}» = ___`, a: [e], kind: 'word' }));
  const gramPool = shuffle(g.flatMap(l => l.ex.map(x => ({ q: x.q, a: x.a, kind: 'gram' }))), 'tg' + key);
  return [...wordItems, ...gramPool.slice(0, TEST_MAX - wordItems.length)];
}

export function answerTest(st, key, i, text) {
  const items = testItems(st, key);
  const s = clone(st);
  const day = s.en.days[key] ||= {};
  day.test ||= { items, ans: [] };
  day.test.ans[i] = { text: String(text), ok: isRight(items[i], text) };
  return s;
}

export function testResult(st, key) {
  const t = enDay(st, key).test;
  if (!t) return { done: false, right: 0, total: testItems(st, key).length, score: 0, win: false };
  const total = t.items.length, answered = t.ans.filter(Boolean).length, right = t.ans.filter(a => a?.ok).length;
  const score = total ? Math.round(right / total * 100) : 0;
  return { done: answered === total, right, total, score, win: answered === total && right / total >= PASS_TEST - 1e-9 };
}

const hasTest = st => learned(st).g.length > 0;

export function enPlan(st, key, wd) {
  const d = enDay(st, key);
  const due = dueFor(st, key, 'en').length;
  const nw = d.words ? d.words : newWords(st, key).length;
  const wordsDone = !!d.words || nw === 0;
  const parts = [{ id: 'words', title: 'Новые слова', need: nw, done: wordsDone }];
  parts.push({ id: 'rev', title: 'Повторение', need: due, done: wordsDone && (due === 0 || (d.rev || 0) >= REV_CAP) });
  if (wd === 0 && hasTest(st)) {
    const r = testResult(st, key);
    parts.push({ id: 'test', title: 'Мини-тест недели', done: r.done, win: r.win });
  } else {
    parts.push({ id: 'gram', title: 'Грамматика: ' + grammarFor(st, key).title, done: !!d.gram?.passed });
  }
  parts.push({ id: 'listen', title: 'Аудирование 10 мин', done: enWordCount(d.listen || '') >= 5 });
  if (SPEAK_DAYS.includes(wd)) parts.push({ id: 'speak', title: 'Разговор с Claude', done: (d.speak || []).length >= 3 });
  for (const p of parts) p.min = MIN[p.id];
  return { parts, ready: parts.every(p => p.done) };
}

// ---- Финансы ----
export function finLesson(st, key) {
  const all = lessons(st), d = finDay(st, key);
  const i = d.lesson ?? st.fin.l;
  return i < all.length ? { ...all[i], index: i } : null;
}

function finKind(st, key, wd) {
  const d = finDay(st, key);
  if (d.kind) return d.kind;
  const all = lessons(st).length;
  if (wd === 6 && st.fin.l >= CASE_FROM) return 'case';
  if (st.fin.l >= all) return 'mix';
  if (wd === 0 && st.fin.l >= MIX_FROM) return 'mix';
  return 'lesson';
}

export function finProblems(st, key, wd = new Date(key + 'T12:00').getDay()) {
  const kind = finKind(st, key, wd), d = finDay(st, key), att = d.attempt || 0;
  if (kind === 'lesson') {
    const l = finLesson(st, key);
    return Array.from({ length: 5 }, (_, i) => ({ ...D.make(l.drill, `${key}|${att}|${i}`), mod: l.mod }));
  }
  if (kind === 'mix') {
    const done = lessons(st).slice(0, Math.max(1, Math.min(st.fin.l, lessons(st).length)));
    const pick = shuffle(done, `mix${key}|${att}`);
    return Array.from({ length: 6 }, (_, i) => { const l = pick[i % pick.length]; return { ...D.make(l.drill, `${key}|${att}|m${i}`), mod: l.mod }; });
  }
  return [];
}

function ensureFinDay(s, key) {
  const wd = new Date(key + 'T12:00').getDay();
  const day = s.fin.days[key] ||= { ans: [] };
  day.ans ||= [];
  if (!day.kind) day.kind = finKind(s, key, wd);
  if (day.kind === 'lesson' && day.lesson === undefined) day.lesson = s.fin.l;
  return day;
}

export function readLesson(st, key) {
  const s = clone(st);
  ensureFinDay(s, key).read = true;
  return s;
}

function finPassed(st, key) {
  const d = finDay(st, key);
  return d.ans.filter(a => a?.ok).length >= PASS_FIN;
}

export function answerFin(st, key, i, text) {
  const s = clone(st);
  const day = ensureFinDay(s, key);
  const p = finProblems(s, key)[i];
  if (!p) return st;
  const ok = D.check(p, text);
  if (!day.ans[i]) {
    s.fin.acc ||= {};
    const a = s.fin.acc[p.mod] ||= [0, 0];
    a[1] += 1; if (ok) a[0] += 1;
  }
  day.ans[i] = { text: String(text), ok };
  if (day.kind === 'lesson' && day.read && finPassed(s, key) && !day.passed) completeLesson(s, key, day);
  return s;
}

function completeLesson(s, key, day) {
  day.passed = true;
  const l = lessons(s)[day.lesson];
  if (s.fin.l === day.lesson) s.fin.l += 1;
  l.terms.forEach(([ru, en, def], i) => {
    const id = `t:${l.id}:${i}`;
    if (!s.cards.some(c => c.id === id)) s.cards.push({ ...SR.newCard(id, 'fin', ru, en, def), due: SR.addDays(key, 1) });
  });
}

export function retryFin(st, key) {
  const s = clone(st);
  const day = ensureFinDay(s, key);
  if (day.passed) return st;
  day.ans = []; day.attempt = (day.attempt || 0) + 1;
  return s;
}

export function saveCase(st, key, values, note, company = '') {
  const s = clone(st);
  const day = ensureFinDay(s, key);
  day.vals = Object.fromEntries(CASE_METRICS.map(m => [m.id, String(values?.[m.id] ?? '').trim()]));
  day.note = String(note || '').slice(0, 2000);
  day.company = String(company || '').slice(0, 80);
  const done = caseDone(day);
  if (done !== !!day.counted) { s.fin.cases = Math.max(0, (s.fin.cases || 0) + (done ? 1 : -1)); day.counted = done; }
  return s;
}

const caseDone = d => CASE_METRICS.every(m => Number.isFinite(D.parseNum(d.vals?.[m.id]))) && (d.note || '').trim().length >= 60;

export function finPlan(st, key, wd) {
  const kind = finKind(st, key, wd), d = finDay(st, key);
  const due = dueFor(st, key, 'fin').length;
  const parts = [];
  if (due > 0 || (d.rev || 0) > 0) parts.push({ id: 'terms', title: 'Термины RU/EN', need: due, done: due === 0 || (d.rev || 0) >= FIN_REV_CAP });
  if (kind === 'lesson') parts.push({ id: 'lesson', title: 'Урок: ' + finLesson(st, key).title, done: !!d.passed });
  else if (kind === 'mix') parts.push({ id: 'mix', title: 'Смешанная практика', done: finPassed(st, key) });
  else parts.push({ id: 'case', title: 'Кейс недели', done: caseDone(d) });
  return { kind, parts, ready: parts.every(p => p.done) };
}

// ---- Прогресс ----
// Минуты засчитываются только за законченные части.
function dayMin(key, d) {
  const wd = new Date(key + 'T12:00').getDay();
  let m = 0;
  if (d.revDone) m += MIN.rev + (d.words ? MIN.words : 0);
  if (d.gram?.passed) m += MIN.gram;
  if (d.test && d.test.ans.filter(Boolean).length === d.test.items.length) m += MIN.test;
  if (enWordCount(d.listen || '') >= 5) m += MIN.listen;
  if ((d.speak || []).length >= 3 && SPEAK_DAYS.includes(wd)) m += MIN.speak;
  return m;
}

// Старые дни удаляются, но их минуты и итоги тестов остаются в архиве.
export function pruneStudy(st, keep = 120) {
  const ks = Object.keys(st.en.days).sort(), drop = ks.slice(0, Math.max(0, ks.length - keep));
  const fks = Object.keys(st.fin.days).sort(), fdrop = fks.slice(0, Math.max(0, fks.length - keep));
  if (!drop.length && !fdrop.length) return st;
  const s = clone(st);
  s.en.minArch ||= 0; s.en.testLog ||= [];
  for (const k of drop) {
    s.en.minArch += dayMin(k, s.en.days[k]);
    const r = testResult(s, k);
    if (s.en.days[k].test && r.done) s.en.testLog.push({ key: k, ...r });
    delete s.en.days[k];
  }
  for (const k of fdrop) delete s.fin.days[k];
  return s;
}

export function progress(st) {
  let enMin = st.en.minArch || 0;
  for (const [key, d] of Object.entries(st.en.days)) enMin += dayMin(key, d);
  const en = st.cards.filter(c => c.deck === 'en');
  const tests = [...(st.en.testLog || []), ...Object.entries(st.en.days).filter(([, d]) => d.test).map(([key]) => ({ key, ...testResult(st, key) })).filter(t => t.done)];
  const finAcc = Object.fromEntries(Object.entries(st.fin.acc || {}).map(([m, [r, t]]) => [m, t ? Math.round(r / t * 100) : 0]));
  return {
    enMin, b1Pct: Math.min(100, Math.round(enMin / 60 / B1_HOURS * 100)),
    words: en.length, mature: en.filter(SR.isMature).length, mine: st.cards.filter(c => c.deck === 'my').length,
    grammarDone: Math.min(st.en.g, grammar(st).length), grammarAll: grammar(st).length, wordsAll: words(st).length,
    tests, finDone: Math.min(st.fin.l, lessons(st).length), finAll: lessons(st).length, finAcc,
  };
}

// ---- Валидация и пакеты ----
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const str = v => typeof v === 'string';
export function validStudy(o) {
  if (!isObj(o) || !Array.isArray(o.cards) || !isObj(o.en) || !isObj(o.fin)) return false;
  if (!o.cards.every(c => isObj(c) && str(c.id) && str(c.deck) && str(c.front) && str(c.back) && (c.due === null || str(c.due)) && Number.isFinite(c.ivl) && Number.isFinite(c.ease))) return false;
  if (!Number.isFinite(o.en.w) || !Number.isFinite(o.en.g) || !isObj(o.en.days)) return false;
  if (!Number.isFinite(o.fin.l) || !isObj(o.fin.days)) return false;
  if ('packs' in o && !(isObj(o.packs) && ['words', 'grammar', 'fin'].every(k => !(k in o.packs) || Array.isArray(o.packs[k])))) return false;
  if ('minArch' in o.en && !Number.isFinite(o.en.minArch)) return false;
  if ('testLog' in o.en && !Array.isArray(o.en.testLog)) return false;
  if ('acc' in o.fin && !(isObj(o.fin.acc) && Object.values(o.fin.acc).every(a => Array.isArray(a) && a.length === 2 && a.every(Number.isFinite)))) return false;
  for (const d of Object.values(o.en.days)) {
    if (!isObj(d)) return false;
    if ('test' in d && !(isObj(d.test) && Array.isArray(d.test.items) && Array.isArray(d.test.ans))) return false;
    if ('gram' in d && !(isObj(d.gram) && Array.isArray(d.gram.ans))) return false;
    if ('speak' in d && !Array.isArray(d.speak)) return false;
  }
  for (const d of Object.values(o.fin.days)) if (!isObj(d) || ('ans' in d && !Array.isArray(d.ans))) return false;
  return true;
}

// Пакет от Claude: { "type": "en-words" | "en-grammar" | "fin-lessons", "items": [...] }.
export function importPack(st, json) {
  let p;
  try { p = typeof json === 'string' ? JSON.parse(json) : json; } catch { return { st, error: 'Это не JSON' }; }
  if (!isObj(p) || !Array.isArray(p.items) || !p.items.length) return { st, error: 'Нет items' };
  const s = clone(st);
  s.packs ||= { words: [], grammar: [], fin: [] };
  if (p.type === 'en-words') {
    const have = new Set(words(s).map(w => w[0].toLowerCase()));
    const ok = p.items.filter(w => Array.isArray(w) && w.length === 3 && w.every(str) && !have.has(w[0].toLowerCase()));
    if (!ok.length) return { st, error: 'Новых слов нет' };
    s.packs.words.push(...ok);
    return { st: s, added: ok.length };
  }
  if (p.type === 'en-grammar') {
    const ids = new Set(grammar(s).map(g => g.id));
    const ok = p.items.filter(g => isObj(g) && str(g.id) && !ids.has(g.id) && str(g.title) && str(g.rule) && Array.isArray(g.examples) && g.examples.every(str)
      && Array.isArray(g.ex) && g.ex.length >= 3 && g.ex.every(x => isObj(x) && str(x.q) && x.q.includes('___') && Array.isArray(x.a) && x.a.length && x.a.every(str)));
    if (!ok.length) return { st, error: 'Уроки не подошли по формату' };
    s.packs.grammar.push(...ok);
    return { st: s, added: ok.length };
  }
  if (p.type === 'fin-lessons') {
    const ids = new Set(lessons(s).map(l => l.id));
    const ok = p.items.filter(l => isObj(l) && str(l.id) && !ids.has(l.id) && str(l.title) && str(l.theory) && str(l.example) && str(l.drill) && Object.hasOwn(D.DRILLS, l.drill)
      && MODULES.some(m => m.id === l.mod) && Array.isArray(l.terms) && l.terms.every(t => Array.isArray(t) && t.length === 3 && t.every(str)));
    if (!ok.length) return { st, error: 'Уроки не подошли по формату' };
    s.packs.fin.push(...ok.map(l => ({ deeper: '', ...l })));
    return { st: s, added: ok.length };
  }
  return { st, error: 'Неизвестный type' };
}
