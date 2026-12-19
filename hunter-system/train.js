// «Система» — журнал тренировок: упражнения, подходы, подсказки прогрессии, рекорды.
// Чистые функции без DOM. Хранилище: { [dayKey]: { program, sets: { [exId]: [{ kg, reps }] }, done? } }.
// Вес — на одну гантель; для «sec» поле reps хранит секунды.

export const EXERCISES = {
  goblet: { name: 'Гоблет-присед', kind: 'db', hint: 'одна гантель у груди' },
  floorpress: { name: 'Жим гантелей лёжа на полу', kind: 'db', hint: 'вес одной гантели' },
  row: { name: 'Тяга гантели в наклоне', kind: 'db', hint: 'повторы на каждую руку' },
  rdl: { name: 'Румынская тяга', kind: 'db', hint: 'вес одной гантели' },
  ohp: { name: 'Жим гантелей стоя', kind: 'db', hint: 'вес одной гантели' },
  lunge: { name: 'Выпады назад', kind: 'db', hint: 'на каждую ногу; 0 кг — без гантелей' },
  pushups: { name: 'Отжимания', kind: 'reps', hint: 'можно от стола или с колен' },
  plank: { name: 'Планка', kind: 'sec', hint: 'секунды' },
};
export const PROGRAMS = {
  A: ['goblet', 'floorpress', 'row', 'pushups', 'plank'],
  B: ['rdl', 'ohp', 'lunge', 'pushups', 'plank'],
};
export const SETS = 3;
export const REP_MIN = 8, REP_MAX = 12, KG_STEP = 2.5, KG_MAX = 30;

const keys = w => Object.keys(w || {}).sort();

export function nextProgram(workouts) {
  const last = keys(workouts).reverse().find(k => workouts[k].done);
  return last && workouts[last].program === 'A' ? 'B' : 'A';
}

export function addSet(workouts, key, program, exId, set) {
  const ex = EXERCISES[exId];
  const kg = Number(set?.kg), reps = Number(set?.reps);
  if (!ex || !Number.isFinite(kg) || !Number.isFinite(reps)) return null;
  if (reps <= 0 || reps > 600 || kg < 0 || kg > KG_MAX) return null;
  const w = structuredClone(workouts || {});
  const day = w[key] ||= { program, sets: {} };
  (day.sets[exId] ||= []).push({ kg: ex.kind === 'db' ? kg : 0, reps: Math.round(reps) });
  return w;
}

export function removeSet(workouts, key, exId, i) {
  const w = structuredClone(workouts || {});
  w[key]?.sets?.[exId]?.splice(i, 1);
  return w;
}

export function lastSession(workouts, exId, beforeKey) {
  const k = keys(workouts).reverse().find(k => k < beforeKey && workouts[k].sets?.[exId]?.length);
  return k ? workouts[k].sets[exId] : null;
}

export function suggest(workouts, exId, key) {
  const ex = EXERCISES[exId];
  const last = lastSession(workouts, exId, key);
  if (!last) return { kg: null, reps: null, note: 'Первый раз — подбери вес, с которым 8–12 повторов даются тяжело, но чисто.' };
  const bestReps = Math.max(...last.map(s => s.reps));
  if (ex.kind === 'sec') return { kg: 0, reps: bestReps + 5, note: '+5 секунд к прошлому разу' };
  if (ex.kind === 'reps') return { kg: 0, reps: bestReps + 1, note: '+1 повтор к прошлому разу' };
  const kg = Math.max(...last.map(s => s.kg));
  const atKg = last.filter(s => s.kg === kg);
  const minReps = Math.min(...atKg.map(s => s.reps));
  if (atKg.length >= SETS && minReps >= REP_MAX) {
    if (kg + KG_STEP > KG_MAX) return { kg: KG_MAX, reps: REP_MAX, note: 'Максимум гантелей: делай медленнее, пауза внизу 2 с.' };
    return { kg: kg + KG_STEP, reps: REP_MIN, note: `Все подходы по ${REP_MAX} — пора прибавить вес` };
  }
  return { kg, reps: Math.min(REP_MAX, minReps + 1), note: `Цель: ${Math.min(REP_MAX, minReps + 1)} в каждом подходе` };
}

export function isComplete(workout) {
  if (!workout) return false;
  return PROGRAMS[workout.program].every(id => workout.sets?.[id]?.length > 0);
}

// Сила подхода: гантели — расчётный максимум по Эпли, остальное — повторы/секунды.
export function score(exId, set) {
  return EXERCISES[exId].kind === 'db' ? set.kg * (1 + set.reps / 30) : set.reps;
}

const bestOf = (exId, sets) => Math.max(...sets.map(s => score(exId, s)));

export function newRecords(workouts, key) {
  const day = workouts?.[key];
  if (!day) return [];
  const out = [];
  for (const [exId, sets] of Object.entries(day.sets || {})) {
    if (!sets.length) continue;
    const before = keys(workouts).filter(k => k < key && workouts[k].sets?.[exId]?.length);
    if (!before.length) continue;
    const prev = Math.max(...before.map(k => bestOf(exId, workouts[k].sets[exId])));
    if (bestOf(exId, sets) > prev + 1e-9) out.push(exId);
  }
  return out;
}

export function history(workouts, exId) {
  return keys(workouts).filter(k => workouts[k].sets?.[exId]?.length)
    .map(k => ({ key: k, best: Math.round(bestOf(exId, workouts[k].sets[exId]) * 10) / 10 }));
}
