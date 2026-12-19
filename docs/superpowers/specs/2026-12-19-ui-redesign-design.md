# Hunter System — UI redesign («Живая Система», violet)

Approved by the user on 2026-12-19 from mockup v2
(artifact «Макет: новый дизайн Системы», version 1797685493-ccc5) plus the
six corrections listed under "Corrections".

## Intent

The app is the user's own life-as-a-game tracker with an idle hero. The old
UI felt "too simple". The goal is a screen the user *wants to come back to*:
it must read as a game, show today's tasks at a glance and make every
finished task feel like a hit.

## Goals

- Violet palette (lavender mist, magenta glow, red accents) across all 5 tabs.
- Main screen shows hero, today's path, timer and «В бой» without scrolling on
  a 390×844 phone.
- Daily path: diamond nodes with each quest's icon, lit when done, ending in a
  chest; «N из M · ещё K до сундука»; countdown to 04:00.
- «Тебя ждёт» block: chest (state), accumulated loot, boss — each with a dot
  when there is something to collect.
- Boss card: portrait banner, % HP, segmented HP bar, «Ещё N дел до победы».
- Quests: mission cards with drawn icon art; done cards glow magenta with a
  «ВЫПОЛНЕНО» stamp that does not overlap the XP chip.
- Gates: banner card per gate with its own violet art; locked ones
  desaturated with «ЗАКРЫТО · НЕ ХВАТАЕТ N».
- Bottom nav with custom icons, glowing active tab and count badges.
- Less all-caps: caps only in headings and buttons.
- Motion: path node lights up and light runs along the path when a quest is
  marked; chest shakes when it can be opened; «В бой» pulses; boss HP chunk
  flies off on damage. All respect `prefers-reduced-motion`.

## Corrections over mockup v2

1. Finance and steps icons drawn in the same style as dumbbell/tome.
2. «ВЫПОЛНЕНО» stamp moved so it never covers «+30 XP».
3. Hero gets a violet tint/glow in code (no new hero art).
4. Gate banners drawn directly in violet (no hue-rotate).
5. «Тебя ждёт» captions lighter and larger.
6. Motion as listed above.

## Non-goals / anti-goals

- No change to game rules in `logic.js`, save format, storage keys or the
  04:00 day boundary. Existing saves must load unchanged.
- The canvas battle engine (`arena.js`) keeps its behaviour; only colours may
  change.
- No characters, names or art from existing anime; the reference image was a
  palette reference only.
- No user likeness in the public repo: `hunter-system/img/` stays gitignored
  and ships only in the artifact.

## Assets (Higgsfield, ~1 credit each, ~25 total)

Quest icons (steps, fin, bjj, weigh, penalty), 6 gate banners, 6 boss
portraits (Костяной Страж exists), 4 chest rarities, 3 gear items, 4 shadows.
All original, violet palette, webp in `hunter-system/img/`.
If an asset is missing the UI falls back to the current SVG/emoji.

## Approaches considered

- **Restyle existing markup with CSS only** — cheapest, but cannot give the
  path, «Тебя ждёт» and banner cards. Rejected.
- **Rewrite the UI layer of `index.html`, keep `logic.js` and `arena.js`**
  — chosen: new markup/CSS/render functions over the same state.
- **Framework rewrite** — no gain for a single-file app; rejected.

## Verification

`npm test` (logic), `full.cjs` browser checks, `scroll.cjs` iPhone scroll
checks, screenshots of each tab at 390px and 320px, no console errors,
no missing images.

## Left to the builder

Exact spacing, animation timings, icon prompts, and which tabs get badges
(quests left today, unclaimed arsenal items).
