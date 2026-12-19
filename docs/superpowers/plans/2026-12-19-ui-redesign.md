# UI Redesign («Живая Система», violet) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the 5 tabs of `hunter-system` in the approved violet design, with drawn art and motion, without touching game rules or saves.

**Architecture:** New pure module `ui-model.js` turns state into view models (path nodes, boss card, «Тебя ждёт» tiles, art paths) and is unit-tested with `node --test`. `index.html` keeps its render-function structure; views, CSS and nav are rewritten to consume `ui-model.js`. `logic.js` and `arena.js` behaviour stay unchanged. Art lives in gitignored `hunter-system/img/` and ships in the artifact only.

**Tech Stack:** Vanilla JS ES modules, CSS, canvas (existing), node:test, Playwright (scratchpad scripts), Higgsfield MCP for art.

**Spec:** `docs/superpowers/specs/2026-12-19-ui-redesign-design.md`

## Global Constraints

- Palette vars: `--bg:#07030f; --sys:#9b5cff; --sys2:#d8bbff; --mag:#e05cff; --gold:#ffcc4d; --bad:#ff3b5c; --crim:#c0273a; --done:#e6c8ff`.
- No edits to `logic.js` rules, save format, storage key `hunter-system-v1`, or the 04:00 boundary.
- Caps only in headings and buttons.
- Every image has a fallback (existing SVG/emoji); a missing file never breaks layout.
- All motion off under `prefers-reduced-motion`.
- `hunter-system/img/` stays gitignored; no user likeness in git.
- Commits end with the Co-Authored-By / Claude-Session lines.

## Review Focus

1. Custom quest templates (ids like `t…`) — must get an icon by stat, not crash.
2. Day with 0 quests or all optional — path and «N из M» must not divide by zero.
3. Defeated boss — card shows «Повержен», no «ещё N дел».
4. 320px width — path nodes and «Тебя ждёт» tiles must not overflow.
5. Old save from the blue version loads and renders every tab.

---

### Task 1: View-model module

**Files:**
- Create: `hunter-system/ui-model.js`
- Test: `hunter-system/test/ui-model.test.js`

**Interfaces:**
- Produces:
  - `questArt(q) -> string` — `img/q-<key>.webp`; key from id (`dumbbell→str`, `eng→eng`, `fin→fin`, `steps→steps`, `bjj→bjj`, `weigh→weigh`, `penalty→penalty`), else from stat (`str→str`, `eng→eng`, `int→fin`, `end→steps`, `bjj→bjj`).
  - `pathModel(qs, day) -> { nodes:[{id,title,art,done}], done, total, left, cleared }`.
  - `bossCard(boss, key) -> { name, pct, segs:[bool×10], hitsLeft, daysLeft, defeated, art }`; `hitsLeft = ceil(hp / hitPerQuest)` where hit per quest is read from logic (`L.BOSS_HIT` if exported, else `ceil(maxHp/20)` — ledger the ruling); `art = img/boss-<index in BOSSES>.webp`.
  - `waitingTiles(state, now) -> [{kind:'chest'|'loot'|'boss', title, sub, art, ready}]`.
  - `gateArt(id) -> 'img/gate-<id>.webp'`, `chestArt(rarity)`, `shadowArt(i)`, `gearArt(slot)`.

- [ ] Step 1: Write tests: `questArt` for each default id and for `{id:'t1',stat:'int'}` → `img/q-fin.webp`; `pathModel([],{done:{}})` → total 0, left 0; two quests one done → done 1, left 1; `bossCard` defeated → `hitsLeft 0`, `defeated true`; `pct` of hp 50/100 → 50 and 5 lit segments; `waitingTiles` with no chests → chest tile `ready:false`.
- [ ] Step 2: `npm test` → new tests FAIL (module missing).
- [ ] Step 3: Implement `ui-model.js`.
- [ ] Step 4: `npm test` → all pass (48 old + new).
- [ ] Step 5: Commit `ui-model.js` and its test.

### Task 2: Violet art set

**Files:** `hunter-system/img/*.webp` (gitignored)

- [ ] Step 1: Generate with Higgsfield (seedream, 1 credit, transparent where an object): `q-steps, q-fin, q-bjj, q-weigh, q-penalty` (≈200px), `gate-E…gate-S` (720×400 banners), `boss-1…boss-5` (800×452; boss-0 exists), `chest-common/rare/epic/legendary`, `gear-weapon/armor/acc`, `shadow-0…3`. Copy `q-str, q-eng, bg, chest, boss-0` from the mockup. Original designs only, violet palette.
- [ ] Step 2: Download, convert to webp (`cwebp -q 80`, resized), check with a script that every expected file exists and is >2 KB.
  Expected: list prints all ~32 files, none missing.

### Task 3: Theme, HUD, nav

**Files:** Modify `hunter-system/index.html` (CSS block, `hud()`, `<nav>`)

- [ ] Step 1: Replace `:root` palette with the Global Constraints vars; restyle `.win`, `.wt` (sentence case allowed), `.cta` (violet gradient, pulse keyframe), body background uses `img/bg.webp` with gradient fallback.
- [ ] Step 2: HUD as in mockup: hex rank, «Ур. N», XP bar with shine, coin/gem pills.
- [ ] Step 3: Nav: custom icons from mockup, glowing active tab, badges `#dq` (quests left), `#dc` (chests).
- [ ] Step 4: Run `full.cjs` → 37/37 PASS.

### Task 4: Hunter screen

**Files:** Modify `hunter-system/index.html` (`viewHunter`, `bossBlock`, `startIdle` tint, `announce`)

- [ ] Step 1: Stage 290px with portal, streak flame, power; idle hero canvas with violet tint (`createIdleHero` gets `tint:'#9b5cff'` only if arena.js already supports a filter; otherwise CSS `filter:drop-shadow(…) hue-rotate` on the canvas — ledger which).
- [ ] Step 2: «Дневной путь» window (margin-top −56px) from `pathModel`: diamond nodes with `questArt`, chest at the end, «N из M · ещё K до сундука», timer, «В бой».
- [ ] Step 3: «Тебя ждёт» from `waitingTiles`, captions `#cdbbe8` 12.5px.
- [ ] Step 4: Boss card from `bossCard`: banner art, %, 10 segments, «Ещё N дел до победы» / «Повержен».
- [ ] Step 5: Stats and goals windows kept, restyled.
- [ ] Step 6: Motion: on quest `xp` event the node gets `.lit` (flash) and a light runs along the path; chest node shakes when `cleared` and chest unopened; boss HP chunk flies off on `hit`.
- [ ] Step 7: Screenshot 390 and 320; path + «В бой» visible without scroll at 390×844. `full.cjs` PASS.

### Task 5: Quests screen

**Files:** Modify `viewQuests`

- [ ] Step 1: Mission cards with `questArt`, chips (stat, gold XP), diamond check; inputs for target/weigh quests kept with same ids `v-<id>` and `data-act="q"`.
- [ ] Step 2: Done card: magenta glow + «ВЫПОЛНЕНО» stamp placed top-right of the card body, never over the XP chip.
- [ ] Step 3: `full.cjs` PASS (it toggles quests), screenshot check stamp/XP no overlap.

### Task 6: Gates screen

**Files:** Modify `viewGates`

- [ ] Step 1: Arena window kept (canvas `#arena`, `#loot`, `#lootinfo`, `#collect`).
- [ ] Step 2: Gate list as banner cards with `gateArt`, rank diamond, rate, «Здесь»/«Войти»/«Риск»; locked: grayscale + «Закрыто · не хватает N».
- [ ] Step 3: `full.cjs` PASS.

### Task 7: Arsenal and Chronicle

**Files:** Modify `viewArsenal`, `viewChron`, `chestSvg` callers in overlays

- [ ] Step 1: Chests use `chestArt(rarity)` with `chestSvg` fallback (overlays too); gear rows use `gearArt`; shadows use `shadowArt`.
- [ ] Step 2: Chronicle calendar, chart, titles recoloured to violet.
- [ ] Step 3: `full.cjs` PASS.

### Task 8: Verify, ship

- [ ] Step 1: `npm test`, `full.cjs`, `scroll.cjs`; old-save check: load a saved blue-era state JSON into localStorage and render every tab, no console errors.
  Expected: all pass, 0 console errors, 0 missing images.
- [ ] Step 2: Commit index.html; push branch.
- [ ] Step 3: Publish artifact `8d93afd7-…` with index.html, ui-model.js and new img files.
