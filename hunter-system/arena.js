// Бой во Вратах и «живой» герой: canvas-анимация без внешних библиотек.
// Картинки деформируются полосами (дыхание, плащ, наклон в ударе), поверх — эффекты.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - (1 - t) * (1 - t);
const easeIn = t => t * t;

function loadImage(src, fallback) {
  if (!src) return Promise.resolve(null);
  return new Promise(res => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => {
      if (!fallback) return res(null);
      const f = new Image();
      f.onload = () => res(f);
      f.onerror = () => res(null);
      f.src = fallback;
    };
    im.src = src;
  });
}

// Готовим спрайт нужного размера со свечением; размеры в CSS-пикселях.
function makeSprite(img, w, h, dpr, glow, filter) {
  const pad = 14;
  const c = document.createElement('canvas');
  c.width = Math.ceil((w + pad * 2) * dpr); c.height = Math.ceil((h + pad * 2) * dpr);
  const x = c.getContext('2d');
  x.scale(dpr, dpr);
  if (filter && 'filter' in x) x.filter = filter;
  if (glow) { x.shadowColor = glow; x.shadowBlur = 12; }
  x.drawImage(img, pad, pad, w, h);
  return { c, w: w + pad * 2, h: h + pad * 2, pad };
}
function tinted(s, color) {
  const c = document.createElement('canvas');
  c.width = s.c.width; c.height = s.c.height;
  const x = c.getContext('2d');
  x.drawImage(s.c, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  return c;
}

// Рисуем спрайт полосами: каждая полоса сдвигается и растягивается отдельно.
// cx — центр, by — линия земли. o: lean, breath, sway, t, sx, sy, alpha, src
function drawWarp(ctx, s, cx, by, o) {
  const src = o.src || s.c;
  // полупрозрачные наложения (вспышка, блок, призраки) не видно в деталях — им хватает меньше полос
  const N = (o.alpha ?? 1) < 1 ? 12 : 28, sw = src.width, sh = src.height;
  const Wd = s.w * (o.sx || 1), Hd = s.h * (o.sy || 1);
  const br = o.breath || 0, lean = o.lean || 0, sway = o.sway || 0, t = o.t || 0;
  const base = by + s.pad * (o.sy || 1); // нижний отступ спрайта уходит под землю
  const yAt = v => base - Hd * (1 - v) - Hd * br * (1 - v) * (1 - v);
  const dxAt = v => lean * Hd * (1 - v) + sway * (Math.sin(t * 2.3 + v * 6) * v * v * 5 + Math.sin(t * 1.7) * (1 - v) * 1.5);
  ctx.globalAlpha = o.alpha ?? 1;
  const sh1 = sh / N;
  const ov = (o.alpha ?? 1) < 1 ? 0 : 1; // перекрытие полос только для непрозрачного рисунка
  // Каждая полоса — аффинное преобразование: верх и низ полосы стыкуются без ступенек.
  for (let i = 0; i < N; i++) {
    const v0 = i / N, v1 = (i + 1) / N, vm = (v0 + v1) / 2;
    const w = Wd * (1 + br * 0.7 * Math.exp(-(((vm - 0.32) / 0.14) ** 2)));
    const y0 = yAt(v0), y1 = yAt(v1), d0 = dxAt(v0), d1 = dxAt(v1);
    ctx.save();
    ctx.transform(w / sw, 0, (d1 - d0) / sh1, (y1 - y0) / sh1, cx + d0 - w / 2, y0);
    const hh = Math.min(sh1 + ov, sh - v0 * sh);
    ctx.drawImage(src, 0, v0 * sh, sw, hh, 0, 0, sw, hh);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// ---------- Живой герой на главном экране ----------
export function createIdleHero(canvas, opts) {
  const ctx = canvas.getContext('2d');
  let alive = true, raf = 0, spr = null, W = 0, H = 0, dpr = 1, img = null;
  const t0 = performance.now();
  function fit() {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    if (img) {
      const h = H - 20, w = h * img.naturalWidth / img.naturalHeight;
      spr = makeSprite(img, w, h, dpr, 'rgba(170,92,255,.6)', opts.dim ? 'brightness(.7) saturate(.55)' : '');
    }
  }
  function frame(now) {
    if (!alive || !canvas.isConnected) return;
    const t = (now - t0) / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (spr) drawWarp(ctx, spr, W / 2, H - 4, { t, breath: 0.012 + 0.012 * Math.sin(t * 2), sway: 1, lean: Math.sin(t * 0.9) * 0.006 });
    if (!opts.reduce) raf = requestAnimationFrame(frame);
  }
  const ro = new ResizeObserver(() => { fit(); if (opts.reduce) frame(performance.now()); });
  loadImage(opts.src, opts.fallback).then(i => { img = i; fit(); raf = requestAnimationFrame(frame); });
  ro.observe(canvas);
  return { destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); } };
}

// ---------- Бой ----------
export function createArena(canvas, opts) {
  const ctx = canvas.getContext('2d');
  const color = opts.color || '#9b5cff';
  let alive = true, raf = 0, W = 0, H = 0, dpr = 1, ground = 0;
  let heroImg = null, mobImg = null;
  const poseImg = {}; // windup / strike / hurt: отдельные кадры героя, если есть
  const S = {};
  let points = []; // точки монстра для распада
  let bg = null;

  const hero = { x: 0, x0: 0, y: 0, lean: 0, st: 'idle', tm: 0.6, combo: 0, n: 0, ghosts: [], special: false, block: 0 };
  const mob = { x: 0, x0: 0, lean: 0, kb: 0, flash: 0, squash: 0, hp: 1, max: 1, chip: 1, st: 'idle', tm: 4 + Math.random() * 2, alpha: 1, rise: 0, warn: 0 };
  let kills = 0, hitstop = 0, shake = 0, flashScr = 0, skillCd = 0, tapped = false;
  let slow = 0, zoom = 0, scroll = 0, scrollX = 0, combo = 0, comboT = 0, banner = null;
  let ruins = null;
  const parts = [], texts = [], slashes = [], rings = [];
  const embers = Array.from({ length: 22 }, (_, i) => ({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 1.6, v: 6 + Math.random() * 14, ph: i }));

  const mobMax = () => Math.max(10, opts.power * (3 + Math.random() * 1.8));
  mob.max = mob.hp = mob.chip = mobMax();

  function layout() {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ground = H - 28;
    hero.x0 = hero.x = W * 0.24;
    mob.x0 = mob.x = W * 0.72;
    if (heroImg) {
      const ar = heroImg.naturalWidth / heroImg.naturalHeight;
      const h = Math.min(H * 0.7, W * 0.34 / ar), w = h * ar;
      S.hero = makeSprite(heroImg, w, h, dpr, 'rgba(170,92,255,.65)');
      S.heroW = tinted(S.hero, '#ffffff');
      S.heroG = tinted(S.hero, '#c08bff');
      // Позы нарисованы в одном масштабе: замах (самый высокий) ≈ 97% роста героя.
      const ref = poseImg.windup ? poseImg.windup.naturalHeight : 0;
      S.pose = {};
      for (const [k, im] of Object.entries(poseImg)) {
        if (!im || !ref) continue;
        const ph = h * 0.97 * im.naturalHeight / ref, pw = ph * im.naturalWidth / im.naturalHeight;
        const sp = makeSprite(im, pw, ph, dpr, 'rgba(170,92,255,.65)');
        sp.g = tinted(sp, '#c08bff');
        S.pose[k] = sp;
      }
    }
    if (mobImg) {
      let w = Math.min(W * 0.42, 170), h = w * mobImg.naturalHeight / mobImg.naturalWidth;
      if (h > H * 0.62) { h = H * 0.62; w = h * mobImg.naturalWidth / mobImg.naturalHeight; }
      S.mob = makeSprite(mobImg, w, h, dpr, 'rgba(255,60,90,.45)');
      S.mobW = tinted(S.mob, '#ffffff');
      S.mobR = tinted(S.mob, '#ff2a4a');
      sample(w, h);
    }
    bg = drawBg(); sceneAt = NaN;
  }

  // Точки силуэта монстра: из них он рассыпается при смерти.
  function sample(w, h) {
    points = [];
    try {
      const c = document.createElement('canvas');
      const step = 7; // ~вдвое меньше частиц: монстры гибнут часто
      c.width = Math.ceil(w); c.height = Math.ceil(h);
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(mobImg, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      for (let yy = 0; yy < c.height; yy += step) for (let xx = 0; xx < c.width; xx += step) {
        const k = (yy * c.width + xx) * 4;
        if (d[k + 3] > 140) points.push({ dx: xx - w / 2, dy: yy - h, c: `rgb(${d[k]},${d[k + 1]},${d[k + 2]})` });
      }
    } catch { points = []; }
  }

  // фон с запасом 8px по краям (для тряски) и ровно в пиксели экрана: копия 1:1 без пересэмплирования
  const PAD = 8;
  function drawBg() {
    const c = document.createElement('canvas');
    c.width = (W + PAD * 2) * dpr; c.height = (H + PAD * 2) * dpr;
    const x = c.getContext('2d');
    x.scale(dpr, dpr); x.translate(PAD, PAD);
    let g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#07030f'); g.addColorStop(0.7, '#1a0b30'); g.addColorStop(1, '#050210');
    x.fillStyle = g; x.fillRect(-PAD, -PAD, W + PAD * 2, H + PAD * 2);
    g = x.createRadialGradient(W * 0.72, H * 0.55, 10, W * 0.72, H * 0.55, W * 0.6);
    g.addColorStop(0, color + '55'); g.addColorStop(1, 'transparent');
    x.fillStyle = g; x.fillRect(-PAD, -PAD, W + PAD * 2, H + PAD * 2);
    // пол
    g = x.createLinearGradient(0, ground, 0, H);
    g.addColorStop(0, '#1e0d3a'); g.addColorStop(1, '#050210');
    x.fillStyle = g; x.fillRect(-PAD, ground, W + PAD * 2, H - ground + PAD);
    // далёкие руины — отдельным слоем: он едет, когда охотник бежит
    const RB = Math.min(ground, 140);
    ruins = [0, 1].map(layer => {
      const rc = document.createElement('canvas');
      // слой хранит только полосу с руинами, а не всё небо: меньше пикселей на кадр бега
      rc.width = W * dpr; rc.height = (RB + 2) * dpr;
      const y = rc.getContext('2d'); y.scale(dpr, dpr); y.translate(0, RB - ground);
      const r = seeded((opts.seed || 7) + layer * 13);
      y.fillStyle = layer ? 'rgba(24,10,44,.95)' : 'rgba(40,18,64,.7)';
      y.beginPath(); y.moveTo(0, ground);
      let px = 0;
      while (px < W) {
        const w = 14 + r() * 40, h = (layer ? 30 : 55) + r() * (layer ? 50 : 70);
        y.lineTo(px, ground - h * (r() < 0.3 ? 0.4 : 1)); y.lineTo(px + w * 0.15, ground - h - 6 * r());
        y.lineTo(px + w * 0.85, ground - h); y.lineTo(Math.min(W, px + w), ground - h * 0.3);
        px += w + r() * 12;
      }
      y.lineTo(W, ground); y.closePath(); y.fill();
      return rc;
    });
    return c;
  }
  // сцена (небо, руины, пол) кешируется: перерисовывается, только когда фон едет
  let scene = null, sceneAt = NaN, lastSx = 0;
  function paintScene(x, sx) {
    x.drawImage(bg, -PAD, -PAD, W + PAD * 2, H + PAD * 2);
    ruins.forEach((rc, i) => {
      const off = Math.round((sx * (i ? 0.55 : 0.25)) % W);
      const h = rc.height / dpr, top = ground - h + 2;
      x.drawImage(rc, -off, top, W, h);
      if (off) x.drawImage(rc, W - off, top, W, h);
    });
    // перспективная сетка пола одним контуром; едет вместе с бегом
    x.strokeStyle = color + '33'; x.lineWidth = 1;
    const off = sx % 18;
    x.beginPath();
    for (let i = -14; i <= 14; i++) { const t = i * 18 - off; x.moveTo(W / 2 + t, ground); x.lineTo(W / 2 + t * 70 / 18, H); }
    for (let i = 1; i < 5; i++) { const y = ground + (H - ground) * (i / 5) ** 1.6; x.moveTo(0, y); x.lineTo(W, y); }
    x.stroke();
    x.strokeStyle = color + '88'; x.beginPath(); x.moveTo(0, ground); x.lineTo(W, ground); x.stroke();
  }
  // свечение текста обводкой: shadowBlur на телефоне слишком дорог для каждого кадра
  function glowText(str, x, y, col, glow) {
    const a = ctx.globalAlpha;
    ctx.lineJoin = 'round'; ctx.strokeStyle = glow;
    ctx.globalAlpha = a * 0.22; ctx.lineWidth = 8; ctx.strokeText(str, x, y);
    ctx.globalAlpha = a * 0.45; ctx.lineWidth = 4; ctx.strokeText(str, x, y);
    ctx.globalAlpha = a; ctx.fillStyle = col; ctx.fillText(str, x, y);
  }
  function drawScene() {
    if (!bg || !ruins) return;
    if (!scene || scene.width !== (W + PAD * 2) * dpr || scene.height !== (H + PAD * 2) * dpr) {
      scene = document.createElement('canvas'); scene.width = (W + PAD * 2) * dpr; scene.height = (H + PAD * 2) * dpr; sceneAt = NaN;
    }
    const sx = Math.round(scrollX);
    // пока фон едет — рисуем прямо на экран; встал — один раз в кеш и дальше копия
    if (sx !== lastSx) { lastSx = sx; sceneAt = NaN; paintScene(ctx, sx); return; }
    if (sx !== sceneAt) {
      const x = scene.getContext('2d');
      x.setTransform(dpr, 0, 0, dpr, PAD * dpr, PAD * dpr);
      paintScene(x, sx); sceneAt = sx;
    }
    ctx.drawImage(scene, -PAD, -PAD, W + PAD * 2, H + PAD * 2);
  }


  // ---------- эффекты ----------
  function burst(x, y, n, col, speed = 220, life = 0.5, g = 500) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = speed * (0.3 + Math.random());
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, life, max: life, s: 1.5 + Math.random() * 2.5, c: col, g, add: true });
    }
  }
  function text(x, y, s, kind) {
    for (const o of texts) if (o.t < 0.45 && Math.abs(o.x - x) < 70 && Math.abs(o.y - y) < 24) y = Math.min(y, o.y - 24);
    texts.push({ x, y, s, kind, t: 0 });
  }
  function slash(x, y, dir, big, col) { slashes.push({ x, y, dir, big, col, t: 0 }); }

  function hitMob(mult, label) {
    const crit = Math.random() < 0.15;
    const dmg = Math.max(1, Math.round(opts.power * (0.8 + Math.random() * 0.5) * (crit ? 2 : 1) * mult));
    mob.hp -= dmg;
    mob.flash = 1; mob.kb = 16 * mult; mob.squash = 0.09; mob.lean = 0.12 * mult;
    combo++; comboT = 1.6;
    hitstop = crit || mult > 1 ? 0.11 : 0.06;
    shake = crit || mult > 1 ? 9 : 4;
    const hy = ground - (S.mob ? (S.mob.h - S.mob.pad * 2) * 0.55 : 60);
    burst(mob.x - 10, hy, crit ? 26 : 16, crit ? '#ffd76a' : '#e0c4ff');
    rings.push({ x: mob.x - 10, y: hy, t: 0, max: 0.3, r: crit ? 46 : 30, c: crit ? '#ffd76a' : '#efe0ff' });
    text(mob.x + (Math.random() * 30 - 15), hy - 30, (label ? label + ' ' : crit ? 'КРИТ ' : '') + dmg, label ? 'skill' : crit ? 'crit' : '');
    opts.sound?.(crit || label ? 'crit' : 'hit');
    if (mob.hp <= 0) die();
  }

  function die() {
    mob.st = 'die'; mob.tm = 0.55; mob.hp = 0;
    kills++;
    opts.sound?.('kill');
    const sh = S.mob ? S.mob.h - S.mob.pad * 2 : 120;
    for (const p of points) {
      parts.push({ x: mob.x + p.dx, y: ground + p.dy * (sh / (sh || 1)), vx: (Math.random() - 0.3) * 60 + p.dx * 0.6, vy: -40 - Math.random() * 120, life: 0.7 + Math.random() * 0.7, max: 1.4, s: 3.2, c: p.c, g: -60, sq: true });
    }
    if (!points.length) burst(mob.x, ground - 60, 40, '#ff6b8a', 260, 0.8);
    for (let i = 0; i < 8; i++) parts.push({ x: mob.x, y: ground - 60, vx: (Math.random() - 0.5) * 220, vy: -200 - Math.random() * 160, life: 1, max: 1, s: 4, c: '#ffcc4d', g: 600, coin: true, add: true });
    banner = { s: 'ПОВЕРЖЕН', t: 0 };
    flashScr = 0.35; shake = 10; hitstop = 0.05; slow = 0.35; zoom = 1;
  }

  // ---------- логика героя ----------
  const period = opts.fast ? 1.15 : 2.1;
  function heroUpdate(dt) {
    hero.tm -= dt;
    const reach = (S.mob ? (S.mob.w - S.mob.pad * 2) * 0.42 : 50) + (S.hero ? (S.hero.w - S.hero.pad * 2) * 0.35 : 30);
    const target = mob.x - reach;
    switch (hero.st) {
      case 'idle': {
        const run = mob.st === 'die' || mob.st === 'enter';
        hero.lean = lerp(hero.lean, run ? 0.14 : 0, dt * 8);
        hero.y = run ? -Math.abs(Math.sin(T * 13)) * 6 : lerp(hero.y, 0, dt * 12);
        if (run && Math.random() < 0.3) parts.push({ x: hero.x - 10, y: ground - 2, vx: -60 - Math.random() * 60, vy: -20 - Math.random() * 30, life: 0.4, max: 0.4, s: 2.5, c: '#a596c4', g: 120 });
        if (hero.tm <= 0 && mob.st === 'idle') {
          hero.n++;
          hero.special = tapped || hero.n % 6 === 0;
          tapped = false;
          hero.st = 'dash'; hero.tm = hero.special ? 0.3 : 0.17; hero.from = hero.x;
          opts.sound?.('dash');
        } else if (hero.tm <= 0) hero.tm = 0.2;
        break;
      }
      case 'dash': {
        const d = hero.special ? 0.3 : 0.17, k = easeIn(1 - hero.tm / d);
        hero.x = lerp(hero.from, target, k);
        hero.y = hero.special ? -Math.sin(k * Math.PI) * 60 : 0;
        hero.lean = lerp(hero.lean, 0.16, dt * 14);
        if (Math.random() < 0.9) hero.ghosts.push({ x: hero.x, y: hero.y, lean: hero.lean, a: 0.5, sp: heroFrame() });
        if (hero.tm <= 0) { hero.st = 'wind'; hero.tm = hero.special ? 0.14 : 0.07; hero.x = target; }
        break;
      }
      case 'wind':
        hero.lean = lerp(hero.lean, -0.13, dt * 20);
        hero.y = hero.special ? lerp(hero.y, -70, dt * 10) : 0;
        if (hero.tm <= 0) {
          if (S.pose?.windup) hero.ghosts.push({ x: hero.x - 8, y: hero.y, lean: 0, a: 0.9, sp: S.pose.windup });
          hero.st = 'strike'; hero.tm = 0.13;
          const hy = ground - (S.mob ? (S.mob.h - S.mob.pad * 2) * 0.55 : 60);
          if (hero.special) {
            slash(mob.x - 6, hy, 1, true, '#ead6ff');
            rings.push({ x: mob.x, y: ground, t: 0, max: 0.45, r: 90, c: '#c08bff', flat: true });
            flashScr = 0.5; hitMob(3, 'НАВЫК');
          } else {
            slash(mob.x - 6, hy, hero.combo % 2 ? -1 : 1, false, '#efe0ff');
            hitMob(1);
          }
        }
        break;
      case 'strike':
        hero.lean = lerp(hero.lean, 0.26, dt * 26);
        hero.y = lerp(hero.y, 0, dt * 18);
        if (hero.tm <= 0) {
          if (!hero.special && hero.combo < 3 && mob.st === 'idle') { hero.combo++; hero.st = 'wind'; hero.tm = 0.1 + Math.random() * 0.08; }
          else { hero.combo = 0; hero.st = 'back'; hero.tm = 0.28; hero.from = hero.x; }
        }
        break;
      case 'back': {
        const k = easeOut(1 - hero.tm / 0.28);
        hero.x = lerp(hero.from, hero.x0, k);
        hero.y = -Math.sin(k * Math.PI) * 14;
        hero.lean = lerp(hero.lean, -0.05, dt * 10);
        if (hero.tm <= 0) { hero.st = 'idle'; hero.x = hero.x0; hero.y = 0; hero.tm = Math.max(0.25, period - 0.85) + Math.random() * 0.2; }
        break;
      }
      case 'dodge': {
        const k = easeOut(1 - hero.tm / 0.3);
        hero.x = lerp(hero.from, hero.x0 - 26, Math.sin(k * Math.PI));
        hero.lean = -0.12 * Math.sin(k * Math.PI);
        hero.ghosts.push({ x: hero.x, y: 0, lean: hero.lean, a: 0.4, sp: heroFrame() });
        if (hero.tm <= 0) { hero.st = 'idle'; hero.x = hero.x0; hero.tm = 0.4; }
        break;
      }
    }
    hero.block = Math.max(0, hero.block - dt * 2.5);
    for (const g of hero.ghosts) g.a -= dt * 2.2;
    hero.ghosts = hero.ghosts.filter(g => g.a > 0).slice(-8);
  }

  // Какой кадр героя показывать сейчас.
  function heroFrame() {
    const P = S.pose || {};
    if ((hero.st === 'dodge' || hero.block > 0.35) && P.hurt) return P.hurt;
    if (hero.st === 'wind' && P.windup) return P.windup;
    if ((hero.st === 'strike' || (hero.st === 'back' && hero.tm > 0.17)) && P.strike) return P.strike;
    return S.hero;
  }

  // ---------- логика монстра ----------
  function mobUpdate(dt) {
    mob.flash = Math.max(0, mob.flash - dt * 6);
    mob.kb = lerp(mob.kb, 0, dt * 10);
    mob.squash = lerp(mob.squash, 0, dt * 12);
    mob.chip = mob.chip > mob.hp ? Math.max(mob.hp, mob.chip - mob.max * dt * 0.9) : mob.hp;
    mob.tm -= dt;
    switch (mob.st) {
      case 'idle':
        mob.lean = lerp(mob.lean, 0, dt * 6);
        if (mob.tm <= 0 && hero.st === 'idle') { mob.st = 'wind'; mob.tm = 0.45; opts.sound?.('warn'); }
        break;
      case 'wind':
        mob.lean = lerp(mob.lean, 0.1, dt * 8);
        mob.warn = 1 - mob.tm / 0.45;
        if (mob.tm <= 0) { mob.st = 'lunge'; mob.tm = 0.14; mob.from = mob.x; mob.warn = 0; }
        break;
      case 'lunge': {
        const k = easeIn(1 - mob.tm / 0.14);
        mob.x = lerp(mob.from, mob.x0 - (mob.x0 - hero.x0) * 0.42, k);
        mob.lean = lerp(mob.lean, -0.2, dt * 20);
        if (mob.tm <= 0) {
          const hy = ground - (S.hero ? (S.hero.h - S.hero.pad * 2) * 0.55 : 70);
          slash(hero.x + 24, hy, -1, false, '#ff5a7a');
          if (Math.random() < 0.55) {
            hero.st = 'dodge'; hero.tm = 0.3; hero.from = hero.x;
            text(hero.x, hy - 40, 'УКЛОН', 'info');
          } else {
            hero.block = 1;
            rings.push({ x: hero.x + 20, y: hy, t: 0, max: 0.35, r: 40, c: '#c08bff' });
            burst(hero.x + 24, hy, 12, '#c08bff', 180, 0.35);
            text(hero.x, hy - 40, 'БЛОК', 'info');
            shake = 5; hitstop = 0.05;
          }
          opts.sound?.('clash');
          mob.st = 'ret'; mob.tm = 0.35; mob.from = mob.x;
        }
        break;
      }
      case 'ret': {
        const k = easeOut(1 - mob.tm / 0.35);
        mob.x = lerp(mob.from, mob.x0, k);
        mob.lean = lerp(mob.lean, 0, dt * 8);
        if (mob.tm <= 0) { mob.st = 'idle'; mob.x = mob.x0; mob.tm = 3.5 + Math.random() * 3; }
        break;
      }
      case 'die':
        mob.alpha = Math.max(0, mob.alpha - dt * 9);
        if (mob.tm <= 0) {
          mob.st = 'enter'; mob.tm = 0.6; mob.alpha = 1; mob.rise = 0;
          mob.max = mob.hp = mob.chip = mobMax(); mob.x = W + 90;
        }
        break;
      case 'enter': {
        const k = easeOut(1 - mob.tm / 0.6);
        mob.x = lerp(W + 90, mob.x0, k);
        mob.lean = -0.08 * (1 - k);
        if (mob.tm <= 0) {
          mob.st = 'idle'; mob.x = mob.x0; mob.lean = 0; mob.tm = 1 + Math.random() * 1.2;
          burst(mob.x0, ground, 14, '#a596c4', 120, 0.5, 200);
          rings.push({ x: mob.x0, y: ground, t: 0, max: 0.5, r: 60, c: color, flat: true });
          shake = 3;
        }
        break;
      }
    }
  }

  // ---------- кадр ----------
  let last = performance.now(), T = 0;
  function update(dt) {
    T += dt;
    skillCd = Math.max(0, skillCd - dt);
    const raw = dt;
    if (hitstop > 0) { hitstop -= dt; dt *= 0.05; }
    else if (slow > 0) { slow -= raw; dt *= 0.3; }
    zoom = Math.max(0, zoom - raw * 2.2);
    const running = mob.st === 'die' || mob.st === 'enter';
    scroll = lerp(scroll, running ? 320 : 0, raw * 5); if (!running && scroll < 4) scroll = 0;
    scrollX += scroll * raw;
    comboT -= raw; if (comboT <= 0) combo = 0;
    if (banner) { banner.t += raw; if (banner.t > 1.1) banner = null; }
    heroUpdate(dt); mobUpdate(dt);
    for (const p of parts) {
      p.life -= dt; p.vy += (p.g || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.coin && p.y > ground - 4 && p.vy > 0) { p.y = ground - 4; p.vy *= -0.35; p.vx *= 0.6; }
    }
    for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1);
    for (const o of texts) o.t += dt;
    for (const o of slashes) o.t += dt;
    for (const o of rings) o.t += dt;
    for (let i = texts.length - 1; i >= 0; i--) if (texts[i].t > 1) texts.splice(i, 1);
    for (let i = slashes.length - 1; i >= 0; i--) if (slashes[i].t > (slashes[i].big ? 0.35 : 0.22)) slashes.splice(i, 1);
    for (let i = rings.length - 1; i >= 0; i--) if (rings[i].t > rings[i].max) rings.splice(i, 1);
    shake = Math.max(0, shake - dt * 40);
    flashScr = Math.max(0, flashScr - dt * 2.5);
    for (const e of embers) { e.y -= e.v * dt / H; if (e.y < -0.05) { e.y = 1; e.x = Math.random(); } }
  }

  function shadow(x, w, a) {
    const g = ctx.createRadialGradient(x, ground + 2, 2, x, ground + 2, w);
    g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.save(); ctx.translate(0, ground + 2); ctx.scale(1, 0.22); ctx.translate(0, -(ground + 2));
    ctx.fillRect(x - w, ground - w, w * 2, w * 2); ctx.restore();
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // тряска по целым пикселям экрана — копии фона и спрайтов остаются 1:1
    const sx = Math.round((Math.random() - 0.5) * shake * dpr) / dpr, sy = Math.round((Math.random() - 0.5) * shake * dpr) / dpr;
    ctx.translate(sx, sy);
    if (zoom > 0) { const z = 1 + 0.09 * easeOut(zoom), fx = mob.x0, fy = ground - 60; ctx.translate(fx, fy); ctx.scale(z, z); ctx.translate(-fx, -fy); }
    drawScene();
    // туман
    for (let i = 0; i < 3; i++) {
      const fx = ((T * (8 + i * 5) + i * 140) % (W + 300)) - 150, fy = ground - 20 - i * 18;
      const g = ctx.createRadialGradient(fx, fy, 4, fx, fy, 120);
      g.addColorStop(0, 'rgba(190,130,255,.08)'); g.addColorStop(1, 'rgba(190,130,255,0)');
      ctx.fillStyle = g; ctx.fillRect(fx - 120, fy - 120, 240, 240);
    }
    // искры в воздухе
    ctx.globalCompositeOperation = 'lighter';
    for (const e of embers) {
      ctx.fillStyle = color; ctx.globalAlpha = 0.25 + 0.35 * Math.sin(T * 3 + e.ph) ** 2;
      ctx.fillRect(e.x * W + Math.sin(T + e.ph) * 6, e.y * H, e.s, e.s);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

    // кольца на земле
    for (const r of rings.filter(r => r.flat)) {
      const k = r.t / r.max;
      ctx.save(); ctx.translate(r.x, r.y); ctx.scale(1, 0.25);
      ctx.strokeStyle = r.c; ctx.globalAlpha = 1 - k; ctx.lineWidth = 6 * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(0, 0, r.r * easeOut(k), 0, TAU); ctx.stroke(); ctx.restore();
    }
    ctx.globalAlpha = 1;

    // монстр
    if (S.mob && mob.alpha > 0) {
      const mw = S.mob.w - S.mob.pad * 2;
      shadow(mob.x + mob.kb, mw * 0.5, 0.55 * mob.alpha);
      ctx.save();
      const mh = S.mob.h;
      if (mob.rise > 0) { ctx.beginPath(); ctx.rect(0, 0, W, ground + 2); ctx.clip(); }
      const by = ground + mob.rise * mh;
      const o = { t: T + 1.3, breath: 0.018 + 0.018 * Math.sin(T * 2.6), sway: 1.4, lean: mob.lean, sx: 1 + mob.squash, sy: 1 - mob.squash, alpha: mob.alpha };
      drawWarp(ctx, S.mob, mob.x + mob.kb, by, o);
      if (mob.warn > 0) drawWarp(ctx, S.mob, mob.x + mob.kb, by, { ...o, src: S.mobR, alpha: 0.45 * mob.warn * (0.6 + 0.4 * Math.sin(T * 40)) });
      if (mob.flash > 0) drawWarp(ctx, S.mob, mob.x + mob.kb, by, { ...o, src: S.mobW, alpha: mob.flash * 0.85 });
      ctx.restore();
      if (mob.st === 'wind') {
        ctx.font = '22px "Russo One", sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#ff4d6d'; ctx.shadowColor = '#ff4d6d'; ctx.shadowBlur = 12;
        ctx.fillText('!', mob.x, ground - (S.mob.h - S.mob.pad * 2) - 22 - mob.warn * 6);
        ctx.shadowBlur = 0;
      }
      // полоса здоровья
      if (mob.st !== 'die') {
        const bw = Math.min(130, mw * 0.8), bx = mob.x - bw / 2, byy = ground - (S.mob.h - S.mob.pad * 2) - 12;
        ctx.fillStyle = 'rgba(20,5,12,.85)'; ctx.fillRect(bx - 1, byy - 1, bw + 2, 7);
        ctx.fillStyle = '#fff'; ctx.fillRect(bx, byy, bw * mob.chip / mob.max, 5);
        ctx.fillStyle = '#ff4d6d'; ctx.fillRect(bx, byy, bw * mob.hp / mob.max, 5);
      }
    }

    // герой
    if (S.hero) {
      shadow(hero.x, (S.hero.w - S.hero.pad * 2) * 0.55, 0.5 - Math.min(0.3, -hero.y / 200));
      ctx.globalCompositeOperation = 'lighter';
      for (const g of hero.ghosts) { const sp = g.sp || S.hero; drawWarp(ctx, sp, g.x, ground + g.y, { src: sp === S.hero ? S.heroG : sp.g, alpha: g.a * 0.5, lean: g.lean, t: T }); }
      ctx.globalCompositeOperation = 'source-over';
      const sp = heroFrame(), posed = sp !== S.hero;
      // у позы наклон уже нарисован — деформация только слегка его усиливает
      const o = { t: T, breath: posed ? 0.006 : 0.012 + 0.012 * Math.sin(T * 2.2), sway: posed ? 1.2 : hero.st === 'idle' ? 1 : 2.4, lean: hero.lean * (posed ? 0.3 : 1) };
      drawWarp(ctx, sp, hero.x, ground + hero.y, o);
      if (hero.block > 0) drawWarp(ctx, sp, hero.x, ground + hero.y, { ...o, src: posed ? sp.g : S.heroG, alpha: hero.block * 0.5 });
    }

    // разрезы
    ctx.globalCompositeOperation = 'lighter';
    for (const s of slashes) {
      const dur = s.big ? 0.35 : 0.22, k = s.t / dur, R = s.big ? 95 : 55;
      const a0 = s.big ? -Math.PI * 0.55 : s.dir > 0 ? -Math.PI * 0.85 : -Math.PI * 0.15;
      const sweep = (s.big ? Math.PI * 1.1 : Math.PI * 0.8) * s.dir * (s.big ? 1 : 1);
      const head = easeOut(clamp(k * 1.6, 0, 1)), tail = easeIn(clamp(k, 0, 1));
      ctx.save(); ctx.translate(s.x, s.y); if (!s.big) ctx.rotate(s.dir > 0 ? 0.35 : -0.35);
      for (let L = 0; L < 3; L++) {
        ctx.beginPath();
        const st = a0 + sweep * tail, en = a0 + sweep * head;
        ctx.arc(0, 0, R - L * 4, Math.min(st, en), Math.max(st, en));
        ctx.strokeStyle = L ? s.col : '#ffffff';
        ctx.globalAlpha = (1 - k) * (L ? 0.5 : 0.95);
        ctx.lineWidth = (s.big ? 10 : 6) - L * 2;
        ctx.lineCap = 'round'; ctx.shadowColor = s.col; ctx.shadowBlur = L === 1 ? 16 : 0;
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.shadowBlur = 0;
    for (const r of rings.filter(r => !r.flat)) {
      const k = r.t / r.max;
      ctx.strokeStyle = r.c; ctx.globalAlpha = 1 - k; ctx.lineWidth = 4 * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r * easeOut(k), 0, TAU); ctx.stroke();
    }
    // частицы
    let mode = '';
    for (const p of parts) {
      const m = p.add ? 'lighter' : 'source-over';
      if (m !== mode) { ctx.globalCompositeOperation = m; mode = m; }
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.c;
      if (p.coin) { ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, TAU); ctx.fill(); }
      else if (p.sq) ctx.fillRect(p.x, p.y, p.s, p.s);
      else { ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

    // цифры урона
    ctx.textAlign = 'center';
    for (const o of texts) {
      const k = o.t, pop = k < 0.12 ? 1.7 - k / 0.12 * 0.7 : 1;
      const size = o.kind === 'skill' ? 26 : o.kind === 'crit' ? 24 : o.kind === 'kill' ? 18 : o.kind === 'info' ? 13 : 19;
      ctx.font = `${Math.round(size * pop)}px "Russo One", sans-serif`;
      ctx.globalAlpha = clamp(1.4 - k * 1.4, 0, 1);
      const col = o.kind === 'crit' ? '#ffd76a' : o.kind === 'skill' ? '#e6c8ff' : o.kind === 'kill' ? '#ffcc4d' : o.kind === 'info' ? '#ead6ff' : '#ffffff';
      const y = o.y - easeOut(Math.min(1, k)) * 40;
      const half = ctx.measureText(o.s).width / 2 + 6, x = clamp(o.x, half, W - half);
      const a = ctx.globalAlpha;
      ctx.lineJoin = 'round'; ctx.globalAlpha = a * 0.3; ctx.lineWidth = 9; ctx.strokeStyle = col; ctx.strokeText(o.s, x, y);
      ctx.globalAlpha = a; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(o.s, x, y);
      ctx.fillStyle = col; ctx.fillText(o.s, x, y);
    }
    ctx.globalAlpha = 1;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (flashScr > 0) { ctx.fillStyle = `rgba(235,215,255,${flashScr * 0.5})`; ctx.fillRect(0, 0, W, H); }
    // интерфейс арены
    ctx.font = '12px "Russo One", sans-serif';
    ctx.textAlign = 'left'; ctx.fillStyle = '#a596c4'; ctx.fillText('УБИТО: ' + kills, 10, 18);
    if (combo >= 2) {
      const pop = 1 + Math.max(0, comboT - 1.45) * 3;
      ctx.font = `${Math.round(16 * pop)}px "Russo One", sans-serif`;
      ctx.globalAlpha = clamp(comboT * 2, 0, 1);
      glowText('КОМБО ×' + combo, 10, 40, '#e6c8ff', '#e05cff'); ctx.globalAlpha = 1;
    }
    if (banner) {
      const k = banner.t, a = k < 0.15 ? k / 0.15 : clamp((1.1 - k) / 0.4, 0, 1), sc = k < 0.15 ? 1.4 - k / 0.15 * 0.4 : 1;
      ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, 74); ctx.scale(sc, sc);
      ctx.fillStyle = 'rgba(12,5,24,.7)'; ctx.fillRect(-W / 2, -15, W, 26);
      ctx.font = '18px "Russo One", sans-serif'; ctx.textAlign = 'center';
      glowText(banner.s, 0, 5, '#ffcc4d', '#ffcc4d');
      ctx.restore();
    }
    ctx.font = '12px "Russo One", sans-serif';
    ctx.textAlign = 'right'; ctx.fillStyle = color; ctx.fillText(opts.name || '', W - 10, 18);
    // кнопка навыка
    const cx = W - 32, cy = H - 32, k = 1 - skillCd / 4;
    ctx.beginPath(); ctx.arc(cx, cy, 23, 0, TAU); ctx.fillStyle = 'rgba(12,5,24,.8)'; ctx.fill();
    ctx.strokeStyle = 'rgba(170,92,255,.3)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 23, -Math.PI / 2, -Math.PI / 2 + TAU * k);
    ctx.strokeStyle = k >= 1 ? '#e6c8ff' : '#9b5cff'; ctx.shadowColor = '#9b5cff'; ctx.shadowBlur = k >= 1 ? 10 + 6 * Math.sin(T * 5) : 0; ctx.stroke(); ctx.shadowBlur = 0;
    ctx.textAlign = 'center'; ctx.font = '9px "Russo One", sans-serif'; ctx.fillStyle = k >= 1 ? '#f6eeff' : '#8a78a8';
    ctx.fillText('НАВЫК', cx, cy + 4);
  }

  function frame(now) {
    if (!alive || !canvas.isConnected) { destroy(); return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    update(dt); draw();
    raf = requestAnimationFrame(frame);
  }

  function onTap(e) {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (skillCd > 0) return;
    if (x > W * 0.5 || y > H * 0.5 || Math.hypot(x - (W - 32), y - (H - 32)) < 44) {
      skillCd = 4; tapped = true;
      if (hero.st === 'idle') hero.tm = 0;
    }
  }
  canvas.addEventListener('pointerdown', onTap);
  const ro = new ResizeObserver(() => { const w = canvas.clientWidth; if (w && w !== W) { layout(); if (opts.reduce) draw(); } });

  const P = opts.poses || {};
  Promise.all([loadImage(opts.heroSrc, opts.heroFallback), loadImage(opts.mobSrc, opts.mobFallback), loadImage(P.windup), loadImage(P.strike), loadImage(P.hurt)]).then(([h, m, pw, ps, phu]) => {
    if (!alive) return;
    heroImg = h; mobImg = m;
    if (pw) Object.assign(poseImg, { windup: pw, strike: ps, hurt: phu });
    layout();
    ro.observe(canvas);
    if (opts.reduce) { draw(); return; }
    last = performance.now();
    raf = requestAnimationFrame(frame);
  });

  function destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); canvas.removeEventListener('pointerdown', onTap); }
  return { destroy, get kills() { return kills; } };
}
