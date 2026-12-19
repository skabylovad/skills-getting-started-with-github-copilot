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
    v: 1, level: 1, xp: 0, gold: 0, mana: 0, points: 0,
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
  if (state.penalty) qs.push({ ...PENALTY });
  return qs;
}

// ---- Квесты, опыт, серии ----

const clone = s => structuredClone(s);

function addXp(s, amount, events) {
  const rankBefore = rankFor(s.level);
  s.xp += amount;
  while (s.xp >= xpToNext(s.level)) {
    s.xp -= xpToNext(s.level);
    s.level += 1;
    s.points += 3;
    events.push({ type: 'level', level: s.level });
  }
  if (s.xp < 0) s.xp = 0;
  const rank = rankFor(s.level);
  if (rank !== rankBefore) events.push({ type: 'rank', rank });
}

export function toggleQuest(state, key, questId, now, value) {
  const s = clone(state);
  const events = [];
  const quest = questsForDay(s, key).find(q => q.id === questId)
    || (questId === 'penalty' && state.days[key]?.done?.penalty ? PENALTY : null);
  if (!quest) return { state, events };
  const day = s.days[key] ||= { done: {}, cleared: false };
  const prev = day.done[questId];

  if (prev) {
    s.xp = Math.max(0, s.xp - prev.xp);
    s.gold = Math.max(0, s.gold - prev.gold);
    s.mana = Math.max(0, s.mana - prev.mana);
    s.stats[prev.stat] = Math.max(1, s.stats[prev.stat] - prev.gain);
    if (prev.penalty) s.penalty = true;
    delete day.done[questId];
    if (day.cleared && day.clearGrant) {
      s.xp = Math.max(0, s.xp - day.clearGrant.xp);
      s.streak = day.clearGrant.streakBefore;
      s.best = day.clearGrant.bestBefore;
      day.cleared = false; delete day.clearGrant;
    }
    return { state: s, events: [{ type: 'undo', questId }] };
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
