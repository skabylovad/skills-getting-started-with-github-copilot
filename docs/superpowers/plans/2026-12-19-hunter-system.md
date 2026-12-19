# «Система» v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Phone-friendly web game where real daily quests (body, BJJ, finance, English) power an idle hunter who farms Gates.

**Architecture:** `hunter-system/logic.js` — pure, deterministic game logic (ES module, no DOM, time passed in), tested with `node --test`. `hunter-system/index.html` — UI that imports `logic.js`, persists state to the artifact `db` (doc `data/users/<id>/state/main`) with localStorage cache. Published as a claude.ai artifact from files.

**Tech Stack:** Vanilla JS ES modules, Node 18+ `node:test`, artifact capabilities `db`, `user`, `ui`.

**Spec:** `docs/superpowers/specs/2026-12-19-hunter-system-design.md`

## Global Constraints
- UI language Russian; dark "System" look; windows titled «[СИСТЕМА]».
- No characters/names/art from any existing anime.
- Day boundary 04:00 local; missed days evaluated lazily on open.
- Level threshold `round(100 * level^1.5)`; ranks E 1–9, D 10–19, C 20–34, B 35–54, A 55–79, S 80+; 3 points per level.
- Cooldown: after 3+ idle days per stat, −10%/day, floor −50%; allocated points unaffected.
- Offline farm cap 12 h; under-powered gate farms at 25%.
- In-game resources never grant XP or stats.
- State must survive reloads; export (copy JSON) / import (paste JSON).

## Review Focus
- Opening after several days away: every missed day counted once, streak 0, only one penalty quest (not one per day).
- Marking quests between 00:00 and 04:00 counts for the previous day.
- Toggling a quest off/on must not farm XP twice.
- Clock moving backwards (now < lastCollect) yields zero loot, never negative.
- Corrupt/older imported JSON: rejected or migrated without wiping the current state.

---

### Task 1: Core state, days, levels, daily quests

**Files:** Create `hunter-system/logic.js`, `hunter-system/test/logic.test.js`, `hunter-system/package.json` (`{"type":"module","scripts":{"test":"node --test test/"}}`)

**Interfaces — Produces:**
- `dayKey(date: Date) -> "YYYY-MM-DD"` (local date of `date − 4h`)
- `xpToNext(level) -> number`, `rankFor(level) -> "E".."S"`
- `STATS = ["str","end","bjj","int","eng"]`
- `newState(now: Date) -> State` with `{v:1, level:1, xp:0, gold:0, mana:0, points:0, stats:{each:1}, alloc:{each:0}, lastTrained:{stat:dayKey}, streak:0, best:0, templates:[...], bjjDays:[1,3,5], days:{}, lastDay, penalty:false, gear:{weapon:0,armor:0,acc:0}, gate:"E", lastCollect:ms, weights:[]}`
- default templates: `{id,title,stat,xp,target?,optional?}` — Гантели 10 мин (str,30), 5000 шагов (end,30,target 5000), Тренировка БЖЖ (bjj,90, raid), Фин. анализ 15 мин (int,30), English 15 мин / 10 слов (eng,30)
- `questsForDay(state, key) -> Quest[]` — BJJ only if weekday of `key` ∈ `bjjDays`; adds `{id:"penalty", title:"Штраф: 30 приседаний", stat:"str", xp:10}` when `state.penalty`; adds `{id:"weigh"...}` on Mondays (stat end, xp 20, needs value).

- [ ] Tests: `dayKey(new Date(2026,11,20,3,59))==="2026-12-19"`, `...4,0)` → `"2026-12-20"`; `xpToNext(1)===100`, `xpToNext(4)===800`; `rankFor(9)==="E"`, `rankFor(10)==="D"`, `rankFor(80)==="S"`; questsForDay on a Monday includes bjj and weigh, on Tuesday neither; with penalty includes "penalty".
- [ ] Run `npm test` → fail; implement; run → pass; commit.

### Task 2: Completing quests, streaks, rollover

**Interfaces — Produces:**
- `toggleQuest(state, key, questId, now, value?) -> {state, events}` — immutable (structuredClone). First completion: +xp (raid quests: ×3 xp shown on template already, +2 mana), +gold = xp/2, `stats[stat] += 1` (raid +3), `lastTrained[stat]=key`. Untoggle reverses exactly what was granted (stored in `days[key].done[questId] = {xp,gold,stat,gain}`). Step quest done only if `value >= target`. When all non-optional quests done and not yet cleared: `+50%` of the day's xp as bonus, `cleared=true`, streak+1, best=max. Clearing a penalty quest sets `penalty=false`.
- Level-up loop: while `xp >= xpToNext(level)`: xp −= threshold, level+1, points+3. Events: `{type:"xp"|"level"|"rank"|"clear", ...}`. Untoggle never lowers level (xp floor 0).
- `rollover(state, now) -> {state, events}` — for each day key after `lastDay` and before today: if not cleared → streak=0, `penalty=true` once; set `lastDay=today`.

- [ ] Tests: toggle on/off/on gives xp of one completion; completing all Monday quests gives clear bonus and streak 1; xp crossing 100 → level 2, points 3; rollover after 3 empty days → streak 0, penalty true, one "missed" event with count 3; quest marked at 02:00 lands on previous key (via dayKey); step quest with value 4000 not done, 6000 done.
- [ ] fail → implement → pass → commit.

### Task 3: Idle farming, power, gear, points

**Interfaces — Produces:**
- `GATES = [{id:"E",req:10,gold:20,mana:1}, {D,40,60,3}, {C,100,150,8}, {B,220,350,18}, {A,450,800,40}, {S,900,1800,90}]` (per hour)
- `effectiveStat(state, stat, key) -> number` — idle = days since `lastTrained[stat]`; if idle≥3: mult = max(0.5, 1 − 0.1*(idle−2)).
- `power(state, key) -> number` = Σ(str,end,bjj eff) + 0.5·Σ(int,eng eff) + Σalloc + gearPower (each gear level ×5).
- `pendingLoot(state, now) -> {gold, mana, hours}` — hours = clamp((now−lastCollect)/3.6e6, 0, 12); rate = power≥req ? min(power/req,1.5) : 0.25.
- `collect(state, now)`, `setGate(state, id)`, `upgradeGear(state, slot) -> {state, ok}` cost gold `50·2^lvl`, mana `5·2^lvl`, `allocate(state, stat)` uses 1 point → alloc+1.

- [ ] Tests: idle 5 days → mult 0.7; idle 20 → 0.5; alloc unaffected; 24 h away → hours 12; now<lastCollect → 0 loot; under-powered gate → 25% rate; upgrade without gold → ok false, state unchanged; collect resets lastCollect and adds loot.
- [ ] fail → implement → pass → commit.

### Task 4: Weight + import/export

**Interfaces — Produces:**
- `logWeight(state, key, kg) -> {state, events}` — stores `{key,kg}` (replace same key); if kg < previous minimum: +100 xp, stats.end+1, event `{type:"record"}`. Monday quest "weigh" completes through `toggleQuest(..., value=kg)` which calls this.
- `exportState(state) -> string`, `importState(json) -> State|null` (null if not object with `v`; fills missing fields from `newState`).

- [ ] Tests: first weigh 120 sets baseline no record; 119 → record; 121 → no penalty; importState("garbage") → null; import of partial object → filled.
- [ ] fail → implement → pass → commit.

### Task 5: UI page

**Files:** Create `hunter-system/index.html`

Screens via bottom tab bar: Статус, Квесты, Врата, Снаряжение, Прогресс, Настройки (templates edit, BJJ weekdays, copy/paste JSON). Event toasts «[СИСТЕМА] …». On load: render from localStorage cache, then `db` (`claude.use("db")`, `user.id()`), apply `rollover`, save debounced (one write at a time) to db + localStorage. Loot counter ticks every second from `pendingLoot`.

- [ ] Local check: serve folder, Playwright at 390×844 — no console errors, complete a quest → XP bar changes, reload keeps it (localStorage path).
- [ ] Commit.

### Task 6: Publish

- [ ] `publish_files` index.html + logic.js, then `declare_capabilities` `{db:{}, user:{}, ui:{claims:"all"}}`; verify with `db_list` after a write.
- [ ] Push branch.
