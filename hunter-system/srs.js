// Интервальное повторение: упрощённый SM-2. Оценки: 1 Снова, 2 Трудно, 3 Хорошо, 4 Легко.
const pad = n => String(n).padStart(2, '0');
export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(y, m - 1, d + n, 12);
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
}

export const MAX_IVL = 365, MIN_EASE = 1.3, MATURE = 21;

export const newCard = (id, deck, front, back, ex = '') =>
  ({ id, deck, front, back, ex, due: null, ivl: 0, ease: 2.5, reps: 0, lapses: 0 });

const r2 = x => Math.round(x * 100) / 100;

export function review(card, grade, key) {
  const c = { ...card };
  if (grade === 1) {
    c.ivl = 0; c.lapses += 1; c.ease = Math.max(MIN_EASE, r2(c.ease - 0.2)); c.due = key;
    c.reps = 0;
    return c;
  }
  let ivl;
  if (c.reps === 0 || c.ivl === 0) ivl = grade === 4 ? 4 : 1;
  else if (grade === 2) { ivl = c.ivl * 1.2; c.ease = Math.max(MIN_EASE, r2(c.ease - 0.15)); }
  else if (grade === 3) ivl = c.ivl * c.ease;
  else { ivl = c.ivl * c.ease * 1.3; c.ease = r2(c.ease + 0.15); }
  if (c.reps > 0 && c.ivl > 0) ivl = Math.max(c.ivl + (grade === 2 ? 0 : 1), ivl);
  c.ivl = Math.min(MAX_IVL, Math.round(ivl));
  c.reps += 1;
  c.due = addDays(key, c.ivl);
  return c;
}

export const isDue = (c, key) => c.due === null || c.due <= key;
export const isMature = c => c.ivl >= MATURE;

// Только уже запланированные карточки (новые вводятся отдельно).
export function dueCards(cards, key, limit = 100) {
  return cards.filter(c => c.due !== null && c.due <= key)
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0))
    .slice(0, limit);
}
