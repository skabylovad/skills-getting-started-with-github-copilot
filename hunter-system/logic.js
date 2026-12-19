// «Система» — чистая игровая логика. Без DOM; время всегда передаётся параметром.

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

export const DEFAULT_TEMPLATES = [
  { id: 'dumbbell', title: 'Гантели 10 мин', stat: 'str', xp: 30 },
  { id: 'steps', title: 'Шаги', stat: 'end', xp: 30, target: 5000, unit: 'шагов' },
  { id: 'bjj', title: 'Рейд: тренировка БЖЖ', stat: 'bjj', xp: 90, raid: true },
  { id: 'fin', title: 'Фин. анализ 15 мин', stat: 'int', xp: 30 },
  { id: 'eng', title: 'English 15 мин / 10 слов', stat: 'eng', xp: 30 },
];

const PENALTY = { id: 'penalty', title: 'Штраф: 30 приседаний', stat: 'str', xp: 10 };
const WEIGH = { id: 'weigh', title: 'Взвешивание', stat: 'end', xp: 20, unit: 'кг', weigh: true };

export function newState(now) {
  const key = dayKey(now);
  const each = v => Object.fromEntries(STATS.map(k => [k, v]));
  return {
    v: 1, rev: 0, level: 1, xp: 0, totalXp: 0, gold: 0, mana: 0, points: 0,
    stats: each(1), alloc: each(0), lastTrained: each(key),
    streak: 0, best: 0,
    templates: DEFAULT_TEMPLATES.map(t => ({ ...t })),
    bjjDays: [1, 3, 5],
    days: {}, lastDay: key, penalty: false,
    gear: { weapon: 0, armor: 0, acc: 0 },
    gate: 'E', lastCollect: now.getTime(),
    weights: [], startedAt: key,
  };
}

export function questsForDay(state, key) {
  const wd = keyToDate(key).getDay();
  const qs = state.templates.filter(t => !t.raid || state.bjjDays.includes(wd)).map(t => ({ ...t }));
  if (wd === 1) qs.push({ ...WEIGH });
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
    if (prev.prevWeights) s.weights = prev.prevWeights;
    s.gold = Math.max(0, s.gold - prev.gold);
    s.mana = Math.max(0, s.mana - prev.mana);
    s.stats[prev.stat] = Math.max(1, s.stats[prev.stat] - prev.gain);
    if (prev.penalty) s.penalty = true;
    delete day.done[questId];
    if (day.cleared && day.clearGrant) {
      addXp(s, -day.clearGrant.xp, []);
      s.streak = day.clearGrant.streakBefore;
      s.best = day.clearGrant.bestBefore;
      day.cleared = false; delete day.clearGrant;
    }
    return { state: s, events: [{ type: 'undo', questId }] };
  }

  if (quest.weigh && !(Number(value) >= 30 && Number(value) <= 300)) {
    return { state, events: [{ type: 'short', questId }] };
  }
  if (quest.target && !(Number(value) >= quest.target)) {
    return { state, events: [{ type: 'short', questId, need: quest.target }] };
  }
  const gain = quest.raid ? 3 : 1;
  const grant = { xp: quest.xp, gold: Math.round(quest.xp / 2), mana: quest.raid ? 2 : 0, stat: quest.stat, gain };
  if (questId === 'penalty') { grant.penalty = true; s.penalty = false; }
  if (value !== undefined) grant.value = Number(value);
  day.done[questId] = grant;
  s.gold += grant.gold; s.mana += grant.mana;
  s.stats[quest.stat] += gain;
  s.lastTrained[quest.stat] = key;
  events.push({ type: 'xp', questId, xp: grant.xp, stat: quest.stat });
  addXp(s, grant.xp, events);
  if (quest.weigh) {
    grant.prevWeights = structuredClone(s.weights);
    const rec = applyWeight(s, key, Number(value), events);
    if (rec) grant.record = rec;
  }

  const required = questsForDay(s, key).filter(q => !q.optional);
  if (!day.cleared && required.every(q => day.done[q.id])) {
    const dayXp = Object.values(day.done).reduce((a, g) => a + g.xp, 0);
    const bonus = Math.round(dayXp / 2);
    day.cleared = true;
    day.clearGrant = { xp: bonus, streakBefore: s.streak, bestBefore: s.best };
    s.streak += 1; s.best = Math.max(s.best, s.streak);
    events.push({ type: 'clear', bonus, streak: s.streak });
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
  s.lastDay = today;
  return { state: s, events };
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
const OFFLINE_CAP_H = 12;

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
  const hours = Math.min(Math.max((now.getTime() - state.lastCollect) / 3.6e6, 0), OFFLINE_CAP_H);
  const rate = gateRate(state, gate, dayKey(now));
  return { gold: Math.floor(gate.gold * hours * rate), mana: Math.floor(gate.mana * hours * rate), hours, rate };
}

export function collect(state, now) {
  const loot = pendingLoot(state, now);
  const s = clone(state);
  s.gold += loot.gold; s.mana += loot.mana;
  s.lastCollect = Math.max(now.getTime(), state.lastCollect);
  return { state: s, loot };
}

export function setGate(state, id, now) {
  if (!GATES.some(g => g.id === id)) return { state, ok: false };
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
  if ('bjjDays' in o && (!Array.isArray(o.bjjDays) || !o.bjjDays.every(isNum))) return false;
  return true;
}

export function importState(json) {
  let obj;
  try { obj = typeof json === 'string' ? JSON.parse(json) : json; } catch { return null; }
  if (!isObj(obj) || !isNum(obj.v) || !valid(obj)) return null;
  const base = newState(new Date());
  const out = { ...base, ...obj };
  for (const k of ['stats', 'alloc', 'lastTrained', 'gear']) out[k] = { ...base[k], ...(obj[k] || {}) };
  if (!isNum(obj.totalXp)) {
    let t = out.xp;
    for (let l = 1; l < out.level; l++) t += xpToNext(l);
    out.totalXp = t;
  }
  Object.assign(out, levelFromTotal(out.totalXp));
  out.points = 3 * (out.level - 1) - spentPoints(out);
  return out;
}

// Какая копия свежее: облачная побеждает, если локальная не менялась после неё.
export const pickNewer = (local, remote) => ((remote?.rev || 0) >= (local?.rev || 0) ? 'remote' : 'local');
