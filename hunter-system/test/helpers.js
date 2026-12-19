import * as L from '../logic.js';

// Старые тесты проверяют общую механику квестов на «fin»/«eng» как на простых квестах по 30 XP.
// Учёбу (гейт по сессии) проверяет academy.test.js; здесь — состояние без гейта.
export function newPlain(now) {
  const s = L.newState(now);
  s.templates = s.templates.map(t => (t.study ? (({ study, ...rest }) => ({ ...rest, xp: 30 }))(t) : t));
  return s;
}
