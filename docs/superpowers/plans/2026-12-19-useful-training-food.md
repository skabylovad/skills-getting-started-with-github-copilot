# Полезный спорт и еда — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** журнал тренировок с весом/повторами и прогрессией, пищевые привычки, «тяжёлый день», тренд веса с целью и наградами, талия, адаптивные шаги.

**Architecture:** новая чистая логика тренировок в `hunter-system/train.js`; интеграция в `logic.js` (квесты, миграция, rollover); UI в `index.html`. Всё время передаётся параметром, DOM только в `index.html`.

**Tech Stack:** vanilla JS ES modules, `node --test`, Playwright-проверки из scratchpad.

**Spec:** `docs/superpowers/specs/2026-12-19-useful-training-food-design.md`

## Global Constraints
- Вес вводится на одну гантель; шаг 2,5 кг; потолок 30 кг.
- Диапазон гантельных упражнений 8–12; планка в секундах (+5 с), отжимания +1.
- Тренировка 60 XP (Сила); рекорд +25 XP и +1 Сила, максимум 3 за тренировку; первая запись упражнения рекордом не считается.
- Привычки 20 XP (Выносливость), не обязательны для закрытия дня.
- Тяжёлый день ≤ 2 за неделю пн–вс; минимум 15 XP; бонус дня половинный; сундук common.
- Талия: понедельник чётной ISO-недели. Цель веса по умолчанию: первый вес −10.
- Награда по умолчанию: «Скамья», 5 кг. Шаги: окно 14 дней, ≥11 → +10%, ≤6 → −10%, округление 500, границы 3000–15000.
- Сохранить совместимость: старое состояние импортируется и мигрирует (убрать `dumbbell`, добавить привычки).

## Review Focus
1. Отмена квеста тренировки после рекордов — XP/Сила откатываются ровно, записи подходов остаются.
2. Миграция старого сохранения: шаблон `dumbbell` удалён, привычки добавлены один раз (повторный импорт не дублирует).
3. Тяжёлый день, включённый после частично выполненных квестов, — день закрывается по минимуму, не по старым требованиям.
4. Шаги: адаптация не срабатывает дважды за одно окно и при пропуске многих дней.
5. Пустой/ноль/отрицательный ввод веса и повторов в подходе отклоняется.

---

### Task 1: `train.js` — упражнения, подходы, подсказки, рекорды
**Files:** Create `hunter-system/train.js`, `hunter-system/test/train.test.js`
**Interfaces — Produces:**
- `EXERCISES: {[id]: {name, kind: 'db'|'reps'|'sec'}}`, `PROGRAMS: {A: string[], B: string[]}`, `SETS = 3`
- `nextProgram(workouts) -> 'A'|'B'` (по последней завершённой)
- `addSet(workouts, key, program, exId, {kg, reps}) -> workouts | null` (null при неверном вводе)
- `removeSet(workouts, key, exId, i) -> workouts`
- `lastSession(workouts, exId, beforeKey) -> sets[] | null`
- `suggest(workouts, exId, key) -> {kg, reps, note}`
- `score(exId, set) -> number`; `isComplete(workout) -> bool`
- `newRecords(workouts, key) -> exId[]` (сравнение с лучшим до key)
- `history(workouts, exId) -> [{key, best}]`
- Хранилище: `state.workouts = { [key]: { program, sets: { [exId]: [{kg, reps}] }, done?: bool } }`

- [ ] Тесты: `nextProgram` A→B→A; `addSet` отклоняет reps≤0, kg<0, kg>30; `suggest` 3×12@12 → 14.5кг/8, 3×10@12 → 12кг/11, 30кг потолок → note; отжимания 15 → 16; планка 40 → 45; `isComplete` требует подход в каждом упражнении; `newRecords` пусто для первой записи, есть при улучшении Эпли.
- [ ] Запустить → FAIL; реализовать; → PASS; коммит.

### Task 2: интеграция в `logic.js` — квест тренировки, привычки, миграция
**Files:** Modify `hunter-system/logic.js`; Test `hunter-system/test/useful.test.js`
**Consumes:** Task 1. **Produces:** `migrate(state)`, `habitStreak(state, id, key)`, поля `trainDays`, `workouts`, `goalKg`, `rewards`, `waist`, `minimal`, `stepsCheck`.
- [ ] Тесты: в Вт по умолчанию есть квест `workout` с title «Тренировка А»; `toggleQuest('workout')` без полной тренировки → `short`; с полной → +60 XP, рекорды (+25, +1 Сила, ≤3), workout.done=true; отмена откатывает XP/Силу/done, подходы на месте; привычки не обязательны для `cleared`; `habitStreak` считает подряд; `migrate` удаляет `dumbbell`, добавляет 3 привычки, идемпотентна; `importState` вызывает миграцию.
- [ ] FAIL → реализация → PASS (весь `npm test`) → коммит.

### Task 3: тяжёлый день
**Files:** Modify `logic.js`; Test `test/useful.test.js`
**Produces:** `setMinimal(state, key, on) -> {state, ok, events}`, `minimalLeft(state, key) -> number`.
- [ ] Тесты: при включении `questsForDay` = только `minimum` (+ привычки, необязательные); закрытие даёт серию +1, сундук `common`, бонус половинный; 3-й раз за неделю → ok:false; выключить после выполнения минимума нельзя.
- [ ] FAIL → реализация → PASS → коммит.

### Task 4: вес, талия, награды, шаги
**Files:** Modify `logic.js`, `ui-model.js`; Tests `test/useful.test.js`, `test/ui-model.test.js`
**Produces:** `weightTrend(weights) -> [{key, kg, avg}]` (ui-model), `goalProgress(state) -> {start, now, goal, lost, need, pct}`, квест `waist` (cm 50–200), событие `reward` из `toggleQuest('weigh')`/`logWeight`, `claimReward(state, i)`, адаптация шагов в `rollover` (событие `steps`).
- [ ] Тесты: тренд — скользящее среднее по 4; талия только в понедельник чётной ISO-недели, сохраняется в `state.waist`; награда открывается при −5 от максимума, событие один раз; шаги +10% при 11/14, −10% при 6/14, окно не повторяется раньше 14 дней.
- [ ] FAIL → реализация → PASS → коммит.

### Task 5: UI
**Files:** Modify `hunter-system/index.html`
- [ ] Карточка тренировки на экране квестов: упражнения, подходы с полями (заполнены подсказкой), ✓ подхода, «Завершить тренировку»; подсказка и прошлый раз.
- [ ] Привычки: чип «🔥 N дн.»; кнопка «Тяжёлый день (осталось N)».
- [ ] Хроники: тренд веса + цель + полоса, талия, награды (отметить «получено»), прогресс упражнений (спарклайны).
- [ ] Настройки: дни тренировок, цель веса, список наград.
- [ ] Проверка: npm test, full.cjs, scroll.cjs, motion.cjs, shots (390/320), новый сценарий тренировки в браузере; коммит, пуш, публикация.
