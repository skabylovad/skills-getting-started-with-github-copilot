// «Система» — чистая игровая логика. Без DOM; время всегда передаётся параметром.
import * as TR from './train.js';
import * as ST from './study.js';

export const STATS = ['str', 'end', 'bjj', 'int', 'eng'];
export const STAT_NAMES = { str: 'Сила', end: 'Выносливость', bjj: 'Бой (БЖЖ)', int: 'Интеллект', eng: 'Язык' };
const DAY_START_HOUR = 4;
const pad = n => String(n).padStart(2, '0');

export function dayKey(date) {
  const d = new Date(date.getTime());
  d.setHours(d.getHours() - DAY_START_HOUR);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function keyToDate(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function nextKey(key) {
  const d = keyToDate(key);
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function daysBetween(a, b) {
  return Math.round((keyToDate(b) - keyToDate(a)) / 864e5);
}

export const xpToNext = level => Math.round(100 * level ** 1.5);

export function rankFor(level) {
  if (level >= 80) return 'S';
  if (level >= 55) return 'A';
  if (level >= 35) return 'B';
  if (level >= 20) return 'C';
  if (level >= 10) return 'D';
  return 'E';
}

// Пищевые привычки: не обязательны для закрытия дня, у каждой своя серия.
export const HABITS = [
  { id: 'h-late', title: 'Не ем после 20:00', stat: 'end', xp: 20, habit: true, optional: true },
  { id: 'h-sweet', title: 'Без сладкого', stat: 'end', xp: 20, habit: true, optional: true },
  { id: 'h-protein', title: 'Белок в каждом приёме', stat: 'end', xp: 20, habit: true, optional: true },
];

export const DEFAULT_TEMPLATES = [
  { id: 'steps', title: 'Шаги', stat: 'end', xp: 30, target: 5000, unit: 'шагов' },
  { id: 'bjj', title: 'Рейд: тренировка БЖЖ', stat: 'bjj', xp: 90, raid: true },
  { id: 'fin', title: 'Фин. анализ: урок дня', stat: 'int', xp: 35, study: 'fin' },
  { id: 'eng', title: 'English: сессия дня', stat: 'eng', xp: 40, study: 'en' },
  ...HABITS,
];

const PENALTY = { id: 'penalty', title: 'Штраф: 30 приседаний', stat: 'str', xp: 10 };
const WEIGH = { id: 'weigh', title: 'Взвешивание', stat: 'end', xp: 20, unit: 'кг', weigh: true };
const WAIST = { id: 'waist', title: 'Замер талии', stat: 'end', xp: 20, unit: 'см', waist: true };
const MINIMUM = { id: 'minimum', title: 'Минимум: 20 приседаний + 20 отжиманий', stat: 'str', xp: 15 };
const TEST_XP = 40;
export const studyReady = (s, key, kind, wd = keyToDate(key).getDay()) =>
  (kind === 'en' ? ST.enPlan(s.study, key, wd) : ST.finPlan(s.study, key, wd)).ready;
const WORKOUT_XP = 60, PR_XP = 25, PR_MAX = 3, MINIMAL_PER_WEEK = 2;
const PROGRAM_NAMES = { A: 'А', B: 'Б' };

// ISO-номер недели: талию меряем в понедельник каждой чётной недели.
export function isoWeek(key) {
  const d = keyToDate(key);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const y = new Date(d.getFullYear(), 0, 4, 12);
  return 1 + Math.round(((d - y) / 864e5 - 3 + ((y.getDay() + 6) % 7)) / 7);
}

export function newState(now) {
  const key = dayKey(now);
  const each = v => Object.fromEntries(STATS.map(k => [k, v]));
  return {
    v: 4, rev: 0, energy: 0, level: 1, xp: 0, totalXp: 0, gold: 0, mana: 0, points: 0,
    stats: each(1), alloc: each(0), lastTrained: each(key),
    streak: 0, best: 0,
    templates: DEFAULT_TEMPLATES.map(t => ({ ...t })),
    bjjDays: [1, 3, 5],
    days: {}, lastDay: key, penalty: false,
    gear: { weapon: 0, armor: 0, acc: 0 },
    gate: 'E', lastCollect: now.getTime(),
    weights: [], startedAt: key,
    chests: [], boss: null, counts: { raids: 0, bosses: 0, clears: 0 }, shop: { ps5: 0 },
    trainDays: [2, 4, 6], workouts: {}, goalKg: null, waist: [], stepsCheck: key,
    rewards: [{ title: 'Скамья', kg: 5, open: false, got: false }],
    study: ST.newStudy(),
  };
}

export function questsForDay(state, key) {
  const wd = keyToDate(key).getDay();
  const day = state.days?.[key];
  if (day?.minimal) {
    // Тяжёлый день: обязателен только минимум; привычки и замеры — по желанию.
    const qs = [{ ...MINIMUM }, ...state.templates.filter(t => t.habit).map(t => ({ ...t }))];
    if (wd === 1) qs.push({ ...WEIGH, optional: true });
    if (wd === 1 && isoWeek(key) % 2 === 0) qs.push({ ...WAIST, optional: true });
    return qs;
  }
  const qs = state.templates.filter(t => !t.raid || state.bjjDays.includes(wd)).map(t => ({ ...t }));
  if ((state.trainDays || []).includes(wd)) {
    const program = state.workouts?.[key]?.program || TR.nextProgram(state.workouts);
    const firstHabit = qs.findIndex(q => q.habit);
    const wq = { id: 'workout', title: 'Тренировка ' + PROGRAM_NAMES[program], stat: 'str', xp: WORKOUT_XP, workout: true, program };
    qs.splice(firstHabit < 0 ? qs.length : firstHabit, 0, wq);
  }
  if (wd === 1) qs.push({ ...WEIGH });
  if (wd === 1 && isoWeek(key) % 2 === 0) qs.push({ ...WAIST });
  if (state.penalty || state.days[key]?.done?.penalty) qs.push({ ...PENALTY });
  return qs;
}

// ---- Квесты, опыт, серии ----

const clone = s => structuredClone(s);

export function levelFromTotal(total) {
  let level = 1, xp = Math.max(0, total);
  while (xp >= xpToNext(level)) { xp -= xpToNext(level); level += 1; }
  return { level, xp };
}

const spentPoints = s => STATS.reduce((a, k) => a + s.alloc[k], 0);

// Уровень и очки всегда выводятся из общего опыта — отмена задания честно откатывает их.
function addXp(s, amount, events) {
  const before = s.level;
  s.totalXp = Math.max(0, s.totalXp + amount);
  Object.assign(s, levelFromTotal(s.totalXp));
  s.points = 3 * (s.level - 1) - spentPoints(s);
  for (let l = before + 1; l <= s.level; l++) events.push({ type: 'level', level: l });
  if (s.level > before && rankFor(s.level) !== rankFor(before)) events.push({ type: 'rank', rank: rankFor(s.level) });
}

export function toggleQuest(state, key, questId, now, value) {
  const s = clone(state);
  const events = [];
  const quest = questsForDay(s, key).find(q => q.id === questId)
    || (questId === 'penalty' && state.days[key]?.done?.penalty ? PENALTY : null);
  if (!quest) return { state, events };
  s.days ||= {};
  const day = s.days[key] ||= { done: {}, cleared: false };
  const prev = day.done[questId];

  if (prev) {
    addXp(s, -prev.xp, []);
    if (prev.record) { addXp(s, -prev.record.xp, []); s.stats.end = Math.max(1, s.stats.end - 1); }
    s.energy = (s.energy || 0) - (prev.energy || 0);
    if (prev.prevWeights) s.weights = prev.prevWeights;
    if (prev.prevRewards) s.rewards = prev.prevRewards;
    if (prev.prevWaist) s.waist = prev.prevWaist;
    if (prev.workout && s.workouts?.[key]) s.workouts[key].done = false;
    s.gold = Math.max(0, s.gold - prev.gold);
    s.mana = Math.max(0, s.mana - prev.mana);
    s.stats[prev.stat] = Math.max(1, s.stats[prev.stat] - prev.gain);
    if (prev.penalty) s.penalty = true;
    if (prev.raid) s.counts.raids = Math.max(0, s.counts.raids - 1);
    if (prev.bossDmg && s.boss) {
      s.boss.hp = Math.min(s.boss.maxHp, s.boss.hp + prev.bossDmg);
      if (prev.bossKill) {
        s.boss.defeated = false;
        s.counts.bosses = Math.max(0, s.counts.bosses - 1);
        s.gold = Math.max(0, s.gold - BOSS_GOLD);
        takeBackChest(s, prev.bossKill);
      }
    }
    delete day.done[questId];
    if (day.cleared && day.clearGrant) {
      addXp(s, -day.clearGrant.xp, []);
      s.streak = day.clearGrant.streakBefore;
      s.best = day.clearGrant.bestBefore;
      s.counts.clears = Math.max(0, s.counts.clears - 1);
      if (day.clearGrant.chest) takeBackChest(s, day.clearGrant.chest);
      day.cleared = false; delete day.clearGrant;
    }
    return { state: s, events: [{ type: 'undo', questId }] };
  }

  if (quest.weigh && !(Number(value) >= 30 && Number(value) <= 300)) {
    return { state, events: [{ type: 'short', questId }] };
  }
  if (quest.waist && !(Number(value) >= 50 && Number(value) <= 200)) {
    return { state, events: [{ type: 'short', questId }] };
  }
  if (quest.workout && !TR.isComplete(s.workouts?.[key])) {
    return { state, events: [{ type: 'short', questId }] };
  }
  const wdq = keyToDate(key).getDay();
  if (quest.study && !studyReady(s, key, quest.study, wdq)) {
    return { state, events: [{ type: 'short', questId }] };
  }
  if (quest.target && !(Number(value) >= quest.target)) {
    return { state, events: [{ type: 'short', questId, need: quest.target }] };
  }
  let gain = quest.raid ? 3 : 1, xp = quest.xp;
  let prs = [];
  const testWin = quest.study === 'en' && wdq === 0 && ST.testResult(s.study, key).win;
  if (testWin) xp += TEST_XP;
  if (quest.workout) {
    prs = TR.newRecords(s.workouts, key).slice(0, PR_MAX);
    xp += PR_XP * prs.length; gain += prs.length;
    s.workouts[key].done = true;
  }
  const grant = { xp, gold: Math.round(quest.xp / 2), mana: quest.raid ? 2 : 0, stat: quest.stat, gain };
  const en0 = s.energy || 0;
  s.energy = Math.min(ENERGY_CAP, en0 + energyFor(quest.xp));
  grant.energy = s.energy - en0;
  if (quest.workout) grant.workout = true;
  if (questId === 'penalty') { grant.penalty = true; s.penalty = false; }
  if (quest.raid) { grant.raid = true; s.counts.raids += 1; }
  if (value !== undefined) grant.value = Number(value);
  day.done[questId] = grant;
  s.gold += grant.gold; s.mana += grant.mana;
  s.stats[quest.stat] += gain;
  s.lastTrained[quest.stat] = key;
  events.push({ type: 'xp', questId, xp: grant.xp, stat: quest.stat, energy: grant.energy });
  if (testWin) events.push({ type: 'testWin', score: ST.testResult(s.study, key).score });
  if (prs.length) events.push({ type: 'pr', ex: prs.map(id => TR.EXERCISES[id].name) });
  addXp(s, grant.xp, events);
  if (quest.waist) {
    grant.prevWaist = structuredClone(s.waist || []);
    s.waist = [...(s.waist || []).filter(w => w.key !== key), { key, cm: Number(value) }].sort((a, b) => (a.key < b.key ? -1 : 1));
  }
  if (quest.weigh) {
    grant.prevWeights = structuredClone(s.weights);
    grant.prevRewards = structuredClone(s.rewards || []);
    const rec = applyWeight(s, key, Number(value), events);
    if (rec) grant.record = rec;
  }
  const boss = currentBoss(s, key);
  if (!boss.defeated) {
    const dmg = Math.min(boss.hp, grant.xp);
    boss.hp -= dmg; grant.bossDmg = dmg;
    events.push({ type: 'hit', dmg, hp: boss.hp, maxHp: boss.maxHp });
    if (boss.hp <= 0) {
      boss.defeated = true;
      s.counts.bosses += 1;
      s.gold += BOSS_GOLD;
      const chest = { id: 'boss-' + boss.week, rarity: 'legendary', day: key };
      s.chests.push(chest);
      grant.bossKill = chest.id;
      events.push({ type: 'bossDown', name: boss.name });
    }
  }

  const required = questsForDay(s, key).filter(q => !q.optional);
  if (!day.cleared && required.every(q => day.done[q.id])) {
    const dayXp = Object.values(day.done).reduce((a, g) => a + g.xp, 0);
    const bonus = Math.round(dayXp / (day.minimal ? 4 : 2));
    day.cleared = true;
    day.clearGrant = { xp: bonus, streakBefore: s.streak, bestBefore: s.best };
    s.streak += 1; s.best = Math.max(s.best, s.streak);
    s.counts.clears += 1;
    const chest = { id: 'day-' + key, rarity: day.minimal ? 'common' : chestRarity(key, s.streak - 1), day: key };
    s.chests.push(chest);
    day.clearGrant.chest = chest.id;
    events.push({ type: 'clear', bonus, streak: s.streak, chest: chest.rarity });
    addXp(s, bonus, events);
  }
  return { state: s, events };
}

export function rollover(state, now) {
  const today = dayKey(now);
  if (state.lastDay >= today) return { state, events: [] };
  const s = clone(state);
  let missed = 0;
  for (let k = s.lastDay; k < today; k = nextKey(k)) {
    if (!s.days[k]?.cleared) missed += 1;
  }
  const events = [];
  if (missed > 0) {
    if (s.streak > 0) events.push({ type: 'streakLost', was: s.streak });
    s.streak = 0;
    s.penalty = true;
    events.push({ type: 'missed', count: missed });
  }
  if (missed >= 2) {
    const slot = Object.keys(s.gear).sort((a, b) => s.gear[b] - s.gear[a])[0];
    if (s.gear[slot] > 0) { s.gear[slot] -= 1; events.push({ type: 'breach', slot, level: s.gear[slot] }); }
  }
  s.lastDay = today;
  adaptSteps(s, today, events);
  const old = s.boss;
  if (old && old.week !== weekKey(today) && !old.defeated) events.push({ type: 'bossEscaped', name: old.name });
  currentBoss(s, today);
  return { state: s, events };
}

// Шаги растут сами: окно 14 дней; ≥11 выполнено → +10%, ≤6 → −10% (шаг 500, 3000–15000).
function adaptSteps(s, today, events) {
  s.stepsCheck ||= s.startedAt || today;
  if (daysBetween(s.stepsCheck, today) < 14) return;
  const t = s.templates.find(x => x.id === 'steps' && x.target);
  s.stepsCheck = today;
  if (!t) return;
  let ok = 0;
  for (let i = 1, k = today; i <= 14; i++) {
    const d = keyToDate(k); d.setDate(d.getDate() - 1);
    k = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    if (s.days[k]?.done?.steps) ok += 1;
  }
  const round = v => Math.min(15000, Math.max(3000, Math.round(v / 500) * 500));
  const to = ok >= 11 ? round(t.target * 1.1) : ok <= 6 ? round(t.target * 0.9) : t.target;
  if (to !== t.target) { events.push({ type: 'steps', from: t.target, to, ok }); t.target = to; }
}

// ---- Привычки и тяжёлый день ----

export function habitStreak(state, id, key) {
  let k = key, n = 0;
  const prevKey = k => { const d = keyToDate(k); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  if (!state.days[k]?.done?.[id]) k = prevKey(k);
  while (state.days[k]?.done?.[id]) { n += 1; k = prevKey(k); }
  return n;
}

export function minimalLeft(state, key) {
  const wk = weekKey(key);
  const used = Object.keys(state.days).filter(k => k !== key && weekKey(k) === wk && state.days[k].minimal).length;
  return Math.max(0, MINIMAL_PER_WEEK - used - (state.days[key]?.minimal ? 1 : 0));
}

export function setMinimal(state, key, on) {
  const day = state.days[key];
  if (on) {
    if (day?.minimal || day?.cleared || minimalLeft(state, key) < 1) return { state, ok: false, events: [] };
  } else if (!day?.minimal || day.done?.minimum) return { state, ok: false, events: [] };
  const s = clone(state);
  const d = s.days[key] ||= { done: {}, cleared: false };
  if (on) d.minimal = true; else delete d.minimal;
  return { state: s, ok: true, events: [] };
}

// ---- Цель веса и награды ----

export function goalProgress(state) {
  const w = state.weights;
  if (!w.length) return null;
  const start = Math.max(...w.map(x => x.kg)), now = w[w.length - 1].kg;
  const goal = isNum(state.goalKg) ? state.goalKg : Math.round(w[0].kg - 10);
  const need = Math.max(0.1, Math.round((start - goal) * 10) / 10);
  const lost = Math.max(0, Math.round((start - now) * 10) / 10);
  return { start, now, goal, need, lost, pct: Math.min(1, lost / need) };
}

function openRewards(s, events) {
  const kg = s.weights.map(w => w.kg);
  if (!kg.length) return;
  const lost = Math.max(...kg) - kg[kg.length - 1];
  for (const r of s.rewards || []) {
    if (!r.open && lost >= r.kg) { r.open = true; events.push({ type: 'reward', title: r.title, kg: r.kg }); }
  }
}

export function claimReward(state, i) {
  const r = state.rewards?.[i];
  if (!r?.open) return state;
  const s = clone(state);
  s.rewards[i].got = !r.got;
  return s;
}

// ---- Idle-фарм, сила, снаряжение ----

export const GATES = [
  { id: 'E', name: 'Врата E: Заброшенный тоннель', req: 4, gold: 20, mana: 1 },
  { id: 'D', name: 'Врата D: Затопленные склады', req: 40, gold: 60, mana: 3 },
  { id: 'C', name: 'Врата C: Каменный лабиринт', req: 100, gold: 150, mana: 8 },
  { id: 'B', name: 'Врата B: Ледяная крепость', req: 220, gold: 350, mana: 18 },
  { id: 'A', name: 'Врата A: Пепельный город', req: 450, gold: 800, mana: 40 },
  { id: 'S', name: 'Врата S: Красный разлом', req: 900, gold: 1800, mana: 90 },
];
export const GEAR_NAMES = { weapon: 'Оружие', armor: 'Броня', acc: 'Амулет' };
export const ENERGY_CAP = 24;
export const energyFor = xp => Math.round(xp / 15 * 2) / 2;

// Вехи: Врата открываются реальными результатами.
const REQ_NAMES = { kg: ['Сбросить', 'кг'], words: ['Выучить слов', ''], grammar: ['Уроков грамматики', ''], fin: ['Уроков финансов', ''], workouts: ['Тренировок', ''], tests: ['Выигранных мини-тестов', ''], cases: ['Кейсов недели', ''], raids: ['Рейдов БЖЖ', ''] };
export const GATE_REQS = {
  D: { kg: 3, words: 30, fin: 5, workouts: 6 },
  C: { kg: 8, words: 100, grammar: 12, fin: 13, workouts: 20 },
  B: { kg: 15, words: 250, grammar: 24, fin: 25, tests: 4, workouts: 40 },
  A: { kg: 22, words: 500, cases: 8, workouts: 70, raids: 30 },
  S: { kg: 30, words: 900, tests: 12, workouts: 100, raids: 60 },
};
export function milestones(s) {
  const kg = s.weights?.length ? Math.max(...s.weights.map(w => w.kg)) - s.weights[s.weights.length - 1].kg : 0;
  const pr = ST.progress(s.study);
  return {
    kg: Math.round(kg * 10) / 10, words: pr.mature, grammar: pr.grammarDone, fin: pr.finDone,
    workouts: Object.values(s.workouts || {}).filter(w => w.done).length,
    tests: pr.tests.filter(t => t.win).length, cases: s.study.fin.cases || 0, raids: s.counts?.raids || 0,
  };
}
export function gateReqs(s, id) {
  const m = milestones(s);
  return Object.entries(GATE_REQS[id] || {}).map(([k, need]) => ({ id: k, name: REQ_NAMES[k][0], unit: REQ_NAMES[k][1], need, have: m[k], ok: m[k] >= need }));
}
export const gateUnlocked = (s, id) => gateReqs(s, id).every(r => r.ok);

export function coolMult(state, stat, key) {
  const idle = daysBetween(state.lastTrained[stat], key);
  if (idle < 3) return 1;
  return Math.max(0.5, Math.round((1 - 0.1 * (idle - 2)) * 100) / 100);
}

export function effectiveStat(state, stat, key) {
  return Math.round(state.stats[stat] * coolMult(state, stat, key) * 100) / 100;
}

export function gearPower(state) {
  return (state.gear.weapon + state.gear.armor + state.gear.acc) * 5;
}

export function power(state, key) {
  const e = k => effectiveStat(state, k, key);
  const alloc = STATS.reduce((a, k) => a + state.alloc[k], 0);
  return Math.round((e('str') + e('end') + e('bjj') + 0.5 * (e('int') + e('eng')) + alloc + gearPower(state)) * 10) / 10;
}

export function gateRate(state, gate, key) {
  const p = power(state, key);
  return p >= gate.req ? Math.min(p / gate.req, 1.5) : 0.25;
}

export function pendingLoot(state, now) {
  const gate = GATES.find(g => g.id === state.gate) || GATES[0];
  const hours = Math.min(Math.max((now.getTime() - state.lastCollect) / 3.6e6, 0), Math.max(0, state.energy || 0));
  const rate = gateRate(state, gate, dayKey(now));
  const mult = 1 + 0.1 * shadows(state).length;
  return { gold: Math.floor(gate.gold * hours * rate * mult), mana: Math.floor(gate.mana * hours * rate * mult), hours, rate: rate * mult, kills: Math.floor(hours * rate * 8) };
}

export function collect(state, now) {
  const loot = pendingLoot(state, now);
  const s = clone(state);
  s.gold += loot.gold; s.mana += loot.mana;
  s.energy = (s.energy || 0) - loot.hours;
  s.lastCollect = Math.max(now.getTime(), state.lastCollect);
  return { state: s, loot };
}

export function setGate(state, id, now) {
  if (!GATES.some(g => g.id === id) || (id !== state.gate && !gateUnlocked(state, id))) return { state, ok: false };
  const { state: s } = collect(state, now);
  s.gate = id;
  return { state: s, ok: true };
}

export const gearCost = lvl => ({ gold: 50 * 2 ** lvl, mana: 5 * 2 ** lvl });

export function upgradeGear(state, slot) {
  const cost = gearCost(state.gear[slot]);
  if (!(slot in state.gear) || state.gold < cost.gold || state.mana < cost.mana) return { state, ok: false };
  const s = clone(state);
  s.gold -= cost.gold; s.mana -= cost.mana; s.gear[slot] += 1;
  return { state: s, ok: true };
}

export function allocate(state, stat) {
  if (state.points < 1 || !STATS.includes(stat)) return { state, ok: false };
  const s = clone(state);
  s.alloc[stat] += 1; s.points = 3 * (s.level - 1) - spentPoints(s);
  return { state: s, ok: true };
}

// ---- Вес, экспорт/импорт ----

function applyWeight(s, key, kg, events) {
  const others = s.weights.filter(w => w.key !== key);
  const min = others.length ? Math.min(...others.map(w => w.kg)) : null;
  s.weights = [...others, { key, kg }].sort((a, b) => (a.key < b.key ? -1 : 1));
  openRewards(s, events);
  if (min !== null && kg < min) {
    s.stats.end += 1;
    events.push({ type: 'record', kg, drop: Math.round((min - kg) * 10) / 10 });
    addXp(s, 100, events);
    return { xp: 100 };
  }
  return null;
}

export function logWeight(state, key, kg) {
  const s = clone(state);
  const events = [];
  applyWeight(s, key, Number(kg), events);
  return { state: s, events };
}

export const exportState = state => JSON.stringify(state);

const isNum = v => typeof v === 'number' && Number.isFinite(v);
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);

function valid(o) {
  for (const k of ['rev', 'level', 'xp', 'totalXp', 'gold', 'mana', 'points', 'streak', 'best', 'lastCollect', 'savedAt'])
    if (k in o && !isNum(o[k])) return false;
  for (const k of ['stats', 'alloc', 'gear'])
    if (k in o && (!isObj(o[k]) || !Object.values(o[k]).every(isNum))) return false;
  for (const k of ['lastDay', 'gate', 'startedAt']) if (k in o && typeof o[k] !== 'string') return false;
  if ('days' in o && (!isObj(o.days) || !Object.values(o.days).every(d => isObj(d) && isObj(d.done)))) return false;
  if ('weights' in o && (!Array.isArray(o.weights) || !o.weights.every(w => isObj(w) && typeof w.key === 'string' && isNum(w.kg)))) return false;
  if ('templates' in o && (!Array.isArray(o.templates) || !o.templates.every(t => isObj(t) && typeof t.title === 'string' && typeof t.id === 'string' && STATS.includes(t.stat) && isNum(t.xp)))) return false;
  for (const k of ['bjjDays', 'trainDays']) if (k in o && (!Array.isArray(o[k]) || !o[k].every(isNum))) return false;
  if ('workouts' in o && (!isObj(o.workouts) || !Object.values(o.workouts).every(w => isObj(w) && isObj(w.sets) && w.program in TR.PROGRAMS))) return false;
  if ('rewards' in o && (!Array.isArray(o.rewards) || !o.rewards.every(r => isObj(r) && typeof r.title === 'string' && isNum(r.kg)))) return false;
  if ('waist' in o && (!Array.isArray(o.waist) || !o.waist.every(w => isObj(w) && typeof w.key === 'string' && isNum(w.cm)))) return false;
  if ('goalKg' in o && o.goalKg !== null && !isNum(o.goalKg)) return false;
  if ('study' in o && !ST.validStudy(o.study)) return false;
  if ('energy' in o && !isNum(o.energy)) return false;
  for (const k of ['counts', 'shop']) if (k in o && (!isObj(o[k]) || !Object.values(o[k]).every(isNum))) return false;
  if ('chests' in o && (!Array.isArray(o.chests) || !o.chests.every(c => isObj(c) && typeof c.id === 'string' && ['common', 'rare', 'epic', 'legendary'].includes(c.rarity)))) return false;
  if (o.boss != null && (!isObj(o.boss) || !isNum(o.boss.hp) || !isNum(o.boss.maxHp) || typeof o.boss.name !== 'string' || typeof o.boss.week !== 'string')) return false;
  return true;
}

export function importState(json) {
  let obj;
  try { obj = typeof json === 'string' ? JSON.parse(json) : json; } catch { return null; }
  if (!isObj(obj) || !isNum(obj.v) || !valid(obj)) return null;
  const base = newState(new Date());
  const out = { ...base, ...obj };
  for (const k of ['stats', 'alloc', 'lastTrained', 'gear', 'counts', 'shop']) out[k] = { ...base[k], ...(isObj(obj[k]) ? obj[k] : {}) };
  if (!Array.isArray(out.chests)) out.chests = [];
  if (!isObj(out.boss)) out.boss = null;
  if (!isNum(obj.totalXp)) {
    let t = out.xp;
    for (let l = 1; l < out.level; l++) t += xpToNext(l);
    out.totalXp = t;
  }
  Object.assign(out, levelFromTotal(out.totalXp));
  out.points = 3 * (out.level - 1) - spentPoints(out);
  return migrate(out);
}

// v1 → v2: «Гантели 10 мин» заменены журналом тренировок; добавлены пищевые привычки.
// v2 → v3: English и фин. анализ стали сессиями Академии.
export function migrate(s) {
  if ((s.v || 1) < 2) {
    s.templates = s.templates.filter(t => t.id !== 'dumbbell');
    for (const h of HABITS) if (!s.templates.some(t => t.id === h.id)) s.templates.push({ ...h });
    s.v = 2;
  }
  if (s.v < 3) {
    const def = Object.fromEntries(DEFAULT_TEMPLATES.filter(t => t.study).map(t => [t.id, t]));
    s.templates = s.templates.map(t => (def[t.id] ? { ...t, ...def[t.id] } : t));
    s.study ||= ST.newStudy();
    s.v = 3;
  }
  if (s.v < 4) { s.energy = isNum(s.energy) ? s.energy : 0; s.v = 4; }
  return s;
}

// Какая копия свежее: облачная побеждает, если локальная не менялась после неё.
export const pickNewer = (local, remote) => ((remote?.rev || 0) >= (local?.rev || 0) ? 'remote' : 'local');

// ---- v2: босс недели, сундуки, тени, титулы, магазин ----

export function weekKey(key) {
  const d = keyToDate(key);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const BOSSES = [
  { name: 'Костяной Страж', color: '#9ad1ff' },
  { name: 'Королева Роя', color: '#5be3a6' },
  { name: 'Железный Колосс', color: '#c9d4e6' },
  { name: 'Ледяной Палач', color: '#7fd0ff' },
  { name: 'Пепельный Лорд', color: '#ff9a5c' },
  { name: 'Багровый Змей', color: '#ff5c7a' },
];
const BOSS_GOLD = 300;

function hash(str) {
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}

export function currentBoss(s, key) {
  const week = weekKey(key);
  if (!s.boss || s.boss.week !== week) {
    let total = 0;
    for (let k = week, i = 0; i < 7; i++, k = nextKey(k)) {
      total += questsForDay({ ...s, penalty: false, days: {} }, k).reduce((a, q) => a + q.xp, 0);
    }
    const maxHp = Math.round(total * 0.7);
    const b = BOSSES[hash(week) % BOSSES.length];
    s.boss = { week, name: b.name, color: b.color, hp: maxHp, maxHp, defeated: false };
  }
  return s.boss;
}

export const RARITIES = ['common', 'rare', 'epic', 'legendary'];
export const RARITY_NAMES = { common: 'Обычный', rare: 'Редкий', epic: 'Эпический', legendary: 'Легендарный' };
const CHEST_LOOT = { common: { gold: 40, mana: 3 }, rare: { gold: 100, mana: 8 }, epic: { gold: 250, mana: 20 }, legendary: { gold: 600, mana: 50 } };

export function chestRarity(key, streak) {
  const roll = hash('chest' + key) % 1000 / 10; // 0..99.9, не зависит от серии
  const st = Math.min(streak, 60);
  if (roll < 2 + st * 0.2) return 'legendary';
  if (roll < 10 + st * 0.5) return 'epic';
  if (roll < 35 + st) return 'rare';
  return 'common';
}

function takeBackChest(s, id) {
  const i = s.chests.findIndex(c => c.id === id);
  if (i >= 0) s.chests.splice(i, 1);
}

export function openChest(state, id) {
  const c = state.chests.find(x => x.id === id);
  if (!c) return { state, ok: false };
  const s = clone(state);
  takeBackChest(s, id);
  const loot = { ...CHEST_LOOT[c.rarity], rarity: c.rarity };
  s.gold += loot.gold; s.mana += loot.mana;
  return { state: s, ok: true, loot };
}

export const SHADOW_LIST = [
  { days: 7, name: 'Тень-страж' },
  { days: 14, name: 'Тень-лучник' },
  { days: 30, name: 'Тень-рыцарь' },
  { days: 60, name: 'Тень-маршал' },
];
export const shadows = s => SHADOW_LIST.filter(x => (s.best || 0) >= x.days);
export const nextShadow = s => SHADOW_LIST.find(x => (s.best || 0) < x.days) || null;

export function titles(s) {
  const kg = s.weights.map(w => w.kg);
  const lost = kg.length ? Math.max(...kg) - kg[kg.length - 1] : 0;
  return [
    { id: 'first', name: 'Пробудившийся', desc: 'Пройти первый ежедневный квест', got: s.counts.clears >= 1 },
    { id: 'streak7', name: 'Несгибаемый', desc: 'Серия 7 дней', got: s.best >= 7 },
    { id: 'raid1', name: 'Возвращение на ковёр', desc: 'Первый рейд БЖЖ', got: s.counts.raids >= 1 },
    { id: 'raids10', name: 'Боец', desc: '10 рейдов БЖЖ', got: s.counts.raids >= 10 },
    { id: 'boss1', name: 'Охотник на боссов', desc: 'Убить босса недели', got: s.counts.bosses >= 1 },
    { id: 'minus5', name: 'Сбросивший оковы', desc: '−5 кг от максимума', got: lost >= 5 },
    { id: 'streak30', name: 'Монарх дисциплины', desc: 'Серия 30 дней', got: s.best >= 30 },
    { id: 'lvl10', name: 'Охотник ранга D', desc: 'Достичь 10 уровня', got: s.level >= 10 },
    { id: 'minus15', name: 'Новое тело', desc: '−15 кг от максимума', got: lost >= 15 },
  ];
}

export const SHOP = { ps5: { name: 'Час PS5', price: 300 } };

export function buy(state, item) {
  const it = SHOP[item];
  if (!it || state.gold < it.price) return { state, ok: false };
  const s = clone(state);
  s.gold -= it.price; s.shop[item] = (s.shop[item] || 0) + 1;
  return { state: s, ok: true };
}
