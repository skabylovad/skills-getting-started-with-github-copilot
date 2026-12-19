// Модели экранов: превращают состояние игры в то, что рисует интерфейс.
// Чистые функции, без DOM — тестируются в node.
import * as L from './logic.js';

const BY_ID = { dumbbell: 'str', workout: 'str', minimum: 'str', eng: 'eng', fin: 'fin', steps: 'steps', bjj: 'bjj', weigh: 'weigh', waist: 'weigh', penalty: 'penalty' };
const BY_STAT = { str: 'str', eng: 'eng', int: 'fin', end: 'steps', bjj: 'bjj' };

export const questArt = q => `img/q-${BY_ID[q.id] || (q.habit ? 'food' : BY_STAT[q.stat]) || 'str'}.webp`;

// Вес скачет день ко дню: показываем скользящее среднее по 4 последним взвешиваниям.
export function weightTrend(weights) {
  return weights.map((w, i) => {
    const win = weights.slice(Math.max(0, i - 3), i + 1);
    return { ...w, avg: Math.round(win.reduce((a, x) => a + x.kg, 0) / win.length * 10) / 10 };
  });
}
export const gateArt = id => `img/gate-${id}.webp`;
export const chestArt = r => `img/chest-${L.RARITIES.includes(r) ? r : 'common'}.webp`;
export const shadowArt = i => `img/shadow-${i}.webp`;
export const gearArt = slot => `img/gear-${slot}.webp`;
export const bossArt = name => `img/boss-${Math.max(0, L.BOSSES.findIndex(b => b.name === name))}.webp`;

export function pathModel(qs, day) {
  const d = day || { done: {} };
  const nodes = qs.map(q => ({ id: q.id, title: q.title, art: questArt(q), done: !!d.done[q.id] }));
  const done = nodes.filter(n => n.done).length;
  return { nodes, done, total: nodes.length, left: nodes.length - done, cleared: !!d.cleared };
}

export function bossCard(boss, key, avgXp = 30) {
  const pct = boss.maxHp > 0 ? Math.max(0, Math.round(boss.hp / boss.maxHp * 100)) : 0;
  const lit = Math.ceil(pct / 10);
  return {
    name: boss.name,
    pct,
    segs: Array.from({ length: 10 }, (_, i) => i < lit),
    hitsLeft: boss.defeated || boss.hp <= 0 ? 0 : Math.ceil(boss.hp / Math.max(1, avgXp)),
    daysLeft: 7 - ((L.keyToDate(key).getDay() + 6) % 7),
    defeated: !!boss.defeated,
    art: bossArt(boss.name),
  };
}

export function waitingTiles(state, now, key) {
  const c = state.chests[0];
  const loot = L.pendingLoot(state, now);
  const boss = L.currentBoss({ ...state }, key);
  const hrs = loot.hours >= 1 ? `${Math.floor(loot.hours)} ч` : `${Math.round(loot.hours * 60)} мин`;
  return [
    c ? { kind: 'chest', title: 'Сундук', sub: `${L.RARITY_NAMES[c.rarity]} · открыть`, art: chestArt(c.rarity), ready: true }
      : { kind: 'chest', title: 'Сундук', sub: 'за весь день', art: chestArt('common'), ready: false },
    { kind: 'loot', title: 'Добыча', sub: loot.gold >= 1 ? `накопилась за ${hrs}` : 'копится во Вратах', gold: Math.floor(loot.gold), ready: loot.gold >= 1 },
    { kind: 'boss', title: 'Босс', sub: boss.defeated ? 'повержен' : `${Math.max(0, Math.round(boss.hp / Math.max(1, boss.maxHp) * 100))}% здоровья`, art: bossArt(boss.name), ready: !boss.defeated },
  ];
}
