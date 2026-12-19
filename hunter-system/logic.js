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
