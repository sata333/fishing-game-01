// Lantern Pier — One Day's Catch.
// A dawn-to-dusk fishing game: aim and cast from a lantern-lit pier, watch
// fish investigate your lure in the cross-section lake, hook on the bite,
// then win the tension fight to land the catch. Coins buy better gear,
// the species log fills in, and each day ends with an earnings summary.
import { SPECIES, RARITY, SHOP, WEATHERS } from './data.js';
import { makeRng, clamp, lerp, dist } from './rng.js';
import { ensureAudio, sfx } from './audio.js';
import { W, H, SURFACE_Y, PIER_DECK_Y, drawSky, drawWater, drawPier, drawAngler, drawFish, roundRect, panel } from './art.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');           // deterministic screenshot scenes
const rng = makeRng(SHOT ? 20261213 : (Date.now() % 2147483647));

const DAY_SECONDS = 170;                   // one in-game day, dawn to dusk
const WATER_BOTTOM = H - 46;

// ---------------------------------------------------------------- state
const G = {
  mode: 'aim',           // aim | charging | flying | lure | bite | fight | catch | summary
  overlay: null,         // null | 'shop' | 'log'
  time: 0,
  day: 1,
  dayT: 0.06,            // 0 = dawn, 1 = dusk
  weather: WEATHERS[0],
  coins: 60,
  catches: 0,
  todayCoins: 0,
  todayCatches: 0,
  bestKg: 0,
  combo: 0,
  gear: { rod: 0, line: 0, lure: 0, bait: 0 },
  log: {},               // speciesId -> {count, bestKg}
  fish: [],
  particles: [],
  floaters: [],          // rising text popups
  aimAngle: -0.72,
  power: 0,
  powerDir: 1,
  castSwing: 0,
  lure: null,            // {x,y,vx,vy,inWater}
  biter: null,           // fish currently nibbling / biting
  biteTimer: 0,
  nibbleTimer: 0,
  fight: null,           // {fish, tension, distance, surge, surgeTimer, danger}
  lastCatch: null,
  message: '',
  messageTimer: 0,
  keys: {},
  mouse: { x: W / 2, y: H / 2, down: false },
  reelClickTimer: 0,
  rainDrops: [],
};

function say(text, seconds = 2.6) { G.message = text; G.messageTimer = seconds; }
function floater(x, y, text, color = '#ffe9a8', size = 30) {
  G.floaters.push({ x, y, text, color, size, life: 1.6 });
}
function burst(x, y, n, color, speed = 130, gravity = 300, life = 0.7, size = 4) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, v = speed * (0.35 + rng() * 0.85);
    G.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.35,
                       life: life * (0.6 + rng() * 0.7), maxLife: life, color, gravity, size: size * (0.6 + rng()) });
  }
}

// ---------------------------------------------------------------- fish
function pickSpecies() {
  // Bait level and golden hours tilt the table toward rarer fish.
  const golden = (G.dayT < 0.16 || G.dayT > 0.8) ? 1.6 : 1;
  const weights = SPECIES.map((sp) => {
    const base = [46, 26, 11, 4.5, 1.6][sp.rarity];
    const baitBoost = 1 + G.gear.bait * 0.55 * sp.rarity;
    return base * baitBoost * (sp.rarity >= 2 ? golden : 1);
  });
  let total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  for (let i = 0; i < SPECIES.length; i++) { roll -= weights[i]; if (roll <= 0) return SPECIES[i]; }
  return SPECIES[0];
}

function spawnFish(anywhere = false) {
  const sp = pickSpecies();
  const depthY = SURFACE_Y + 34 + sp.depth * (WATER_BOTTOM - SURFACE_Y - 60);
  const fromLeft = rng() < 0.5;
  return {
    sp,
    x: anywhere ? 380 + rng() * 850 : (fromLeft ? 330 : W + 60),
    y: depthY + (rng() - 0.5) * 56,
    homeY: depthY,
    dir: anywhere ? (rng() < 0.5 ? -1 : 1) : (fromLeft ? 1 : -1),
    speed: 26 + rng() * 34 + sp.rarity * 4,
    size: sp.size * (0.85 + rng() * 0.4),
    phase: rng() * Math.PI * 2,
    curiosity: 0,          // 0 wandering, 1 investigating the lure
    hooked: false,
  };
}

function ensureFish() {
  while (G.fish.length < 10) G.fish.push(spawnFish(true));
}

// ---------------------------------------------------------------- flow
function startDay() {
  G.dayT = 0.03;
  G.todayCoins = 0;
  G.todayCatches = 0;
  G.weather = WEATHERS[Math.floor(rng() * WEATHERS.length)];
  G.mode = 'aim';
  G.overlay = null;
  G.lure = null; G.fight = null; G.biter = null;
  G.fish = [];
  ensureFish();
  say(`Day ${G.day} — ${G.weather.label}. Cast when ready!`, 3.4);
}

function endDay() {
  G.mode = 'summary';
  G.lure = null; G.fight = null; G.biter = null;
  sfx.dayEnd();
}

function beginCharge() {
  if (G.mode !== 'aim' || G.overlay) return;
  G.mode = 'charging';
  G.power = 0; G.powerDir = 1;
}

function releaseCast() {
  if (G.mode !== 'charging') return;
  const rodBoost = 1 + G.gear.rod * 0.13;
  const speed = (330 + G.power * 560) * rodBoost;
  const tip = rodTip();
  G.lure = { x: tip.x, y: tip.y, vx: Math.cos(G.aimAngle) * speed, vy: Math.sin(G.aimAngle) * speed, inWater: false };
  G.mode = 'flying';
  G.castSwing = -0.55;
  sfx.cast();
}

function rodTip() {
  // Mirrors the geometry in drawAngler closely enough for line anchoring;
  // the exact tip returned by drawAngler is cached each frame in G.tip.
  return G.tip || { x: 352, y: 150 };
}

function hookFish() {
  const fish = G.biter;
  if (!fish) return;
  const perfect = G.biteTimer > 0.42;   // struck in the first half of the window
  fish.hooked = true;
  G.fight = {
    fish,
    tension: 46,
    distance: clamp(dist(fish.x, fish.y, 330, SURFACE_Y) / 9, 34, 100),
    surge: 0,
    surgeTimer: 1.1 + rng() * 1.4,
    danger: 0,
    perfect,
  };
  G.mode = 'fight';
  G.biter = null;
  if (perfect) { G.combo += 1; floater(fish.x, fish.y - 56, `PERFECT HOOK! ×${1 + G.combo * 0.1}`, '#ffd54e', 34); }
  else G.combo = 0;
  burst(fish.x, SURFACE_Y + 4, 16, 'rgba(220,245,255,0.95)', 150);
  sfx.hook();
  say(`Hooked a ${fish.sp.name}! Hold to reel — keep tension in the green!`, 3);
}

function landCatch() {
  const fish = G.fight.fish;
  const sp = fish.sp;
  const kg = lerp(sp.kg[0], sp.kg[1], clamp((fish.size / sp.size - 0.8) / 0.5, 0, 1)) * (0.9 + rng() * 0.25);
  const comboMult = 1 + G.combo * 0.1;
  const value = Math.round(sp.value * (0.75 + kg / sp.kg[1] * 0.6) * comboMult);
  const isNew = !G.log[sp.id];
  G.coins += value;
  G.todayCoins += value;
  G.catches += 1;
  G.todayCatches += 1;
  G.bestKg = Math.max(G.bestKg, kg);
  const entry = G.log[sp.id] || { count: 0, bestKg: 0 };
  entry.count += 1; entry.bestKg = Math.max(entry.bestKg, kg);
  G.log[sp.id] = entry;
  G.lastCatch = { sp, kg, value, isNew, comboMult };
  G.fish = G.fish.filter((f) => f !== fish);
  G.fight = null; G.lure = null;
  G.mode = 'catch';
  burst(330, SURFACE_Y - 30, 34, 'rgba(255,226,140,0.95)', 190, 260, 0.9, 5);
  burst(330, SURFACE_Y + 2, 22, 'rgba(220,245,255,0.95)', 170);
  sfx.catchJingle(sp.rarity);
  setTimeout(() => sfx.coin(), 420);
}

function loseFish(reason) {
  const fish = G.fight ? G.fight.fish : G.biter;
  if (fish) { fish.hooked = false; fish.curiosity = 0; fish.dir = fish.x > 640 ? 1 : -1; fish.speed *= 2.2; }
  G.fight = null; G.biter = null; G.lure = null;
  G.combo = 0;
  G.mode = 'aim';
  sfx.snap();
  say(reason, 3);
}

// ---------------------------------------------------------------- update
function update(dt) {
  G.time += dt;
  if (G.messageTimer > 0) G.messageTimer -= dt;
  G.castSwing = lerp(G.castSwing, 0, dt * 5);

  // Particles & floaters always animate.
  for (const p of G.particles) {
    p.life -= dt; p.vy += p.gravity * dt; p.x += p.vx * dt; p.y += p.vy * dt;
  }
  G.particles = G.particles.filter((p) => p.life > 0);
  for (const f of G.floaters) { f.life -= dt; f.y -= 42 * dt; }
  G.floaters = G.floaters.filter((f) => f.life > 0);

  if (SHOT) return;               // screenshot scenes stay composed
  if (G.overlay) return;          // shop / log pause the lake

  // Day clock.
  if (G.mode !== 'summary') {
    G.dayT += dt / DAY_SECONDS;
    if (G.dayT >= 1) { G.dayT = 1; endDay(); }
  }

  ensureFish();
  updateFish(dt);
  updateRain(dt);

  if (G.mode === 'aim') {
    if (G.keys.ArrowUp) G.aimAngle -= dt * 0.9;
    if (G.keys.ArrowDown) G.aimAngle += dt * 0.9;
    G.aimAngle = clamp(G.aimAngle, -1.25, -0.18);
  } else if (G.mode === 'charging') {
    G.power += G.powerDir * dt * 1.15;
    if (G.power >= 1) { G.power = 1; G.powerDir = -1; }
    if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
  } else if (G.mode === 'flying' && G.lure) {
    const l = G.lure;
    l.vy += 780 * dt;
    l.x += l.vx * dt; l.y += l.vy * dt;
    if (l.y >= SURFACE_Y + 4 && l.vy > 0) {
      l.inWater = true; l.y = SURFACE_Y + 6;
      l.vx *= 0.22; l.vy = 46;
      G.mode = 'lure';
      burst(l.x, SURFACE_Y + 2, 20, 'rgba(225,248,255,0.95)', 150);
      sfx.splash();
      say('Lure in the water — ↑↓ steer depth, wait for the bite!', 2.8);
    }
    if (l.x > W + 40) { G.lure = null; G.mode = 'aim'; say('Cast sailed past the lake! Ease off the power.', 2.6); }
  } else if (G.mode === 'lure' && G.lure) {
    updateLure(dt);
  } else if (G.mode === 'bite') {
    G.biteTimer -= dt;
    if (G.biter) { G.biter.x = G.lure.x + Math.sin(G.time * 26) * 4; G.biter.y = G.lure.y; }
    if (G.biteTimer <= 0) {
      const name = G.biter ? G.biter.sp.name : 'fish';
      if (G.biter) { G.biter.curiosity = 0; G.biter.dir = 1; }
      G.biter = null; G.lure = null; G.mode = 'aim'; G.combo = 0;
      say(`The ${name} spat the lure out. Strike faster on the !`, 2.8);
    }
  } else if (G.mode === 'fight' && G.fight) {
    updateFight(dt);
  }
}

function updateFish(dt) {
  const lureActive = G.lure && G.lure.inWater && (G.mode === 'lure');
  const noticeRange = 190 + G.gear.lure * 70;
  let bestCandidate = null, bestScore = Infinity;

  for (const f of G.fish) {
    f.phase += dt * (4 + f.speed * 0.05);
    if (f.hooked) continue;
    if (f === G.biter) continue;

    if (lureActive) {
      const d = dist(f.x, f.y, G.lure.x, G.lure.y);
      const depthMatch = 1 - Math.abs((G.lure.y - SURFACE_Y) / (WATER_BOTTOM - SURFACE_Y) - f.sp.depth);
      const score = d / (0.35 + depthMatch) / (1 + G.gear.bait * 0.3 * f.sp.rarity);
      if (d < noticeRange && score < bestScore) { bestScore = score; bestCandidate = f; }
    }

    if (f.curiosity > 0 && lureActive) {
      // Swim toward a point just short of the lure, circling as it closes in.
      const tx = G.lure.x - f.dir * 4, ty = G.lure.y;
      const d = dist(f.x, f.y, tx, ty);
      const approach = clamp(d / 130, 0.25, 1) * (66 + f.sp.rarity * 8);
      f.x += ((tx - f.x) / (d || 1)) * approach * dt;
      f.y += ((ty - f.y) / (d || 1)) * approach * dt + Math.sin(G.time * 3 + f.phase) * 14 * dt;
      f.dir = tx >= f.x ? 1 : -1;
      if (d < 30 && !G.biter) startNibble(f);
    } else {
      f.curiosity = Math.max(0, f.curiosity - dt * 0.5);
      f.x += f.dir * f.speed * dt;
      f.y += (f.homeY - f.y) * dt * 0.5 + Math.sin(G.time * 1.6 + f.phase) * 9 * dt;
      if (f.x < 322 && f.dir < 0) f.dir = 1;
      if (f.x > W - 26 && f.dir > 0) f.dir = -1;
      if (f.x < 300 || f.x > W + 90) Object.assign(f, spawnFish(false));
    }
  }
  if (bestCandidate && !G.biter) bestCandidate.curiosity = Math.min(1, bestCandidate.curiosity + dt * 1.6 * G.weather.biteBonus);
  for (const f of G.fish) if (f !== bestCandidate && f.curiosity > 0 && f !== G.biter) f.curiosity = Math.max(0, f.curiosity - dt * 0.8);
}

function startNibble(fish) {
  G.biter = fish;
  G.nibbleTimer = 0.55 + rng() * 0.9;
  sfx.nibble();
  floater(fish.x, fish.y - 40, '…', '#cfeeff', 30);
}

function updateLure(dt) {
  const l = G.lure;
  const sink = 30;
  if (G.keys.ArrowUp || G.keys.w) l.y -= 120 * dt;
  else if (G.keys.ArrowDown || G.keys.s) l.y += 130 * dt;
  else l.y += sink * dt * (l.y > WATER_BOTTOM - 60 ? 0 : 1);
  if (G.keys.ArrowLeft || G.keys.a) l.x -= 90 * dt;
  if (G.keys.ArrowRight || G.keys.d) l.x += 90 * dt;
  // Gentle jigging wiggle attracts attention.
  l.x += Math.sin(G.time * 2.4) * 12 * dt;
  l.x = clamp(l.x, 372, W - 24);
  l.y = clamp(l.y, SURFACE_Y + 22, WATER_BOTTOM - 8);
  if (rng() < dt * 6) {
    G.particles.push({ x: l.x + (rng() - 0.5) * 14, y: l.y, vx: 0, vy: -34 - rng() * 26,
                       life: 1.1, maxLife: 1.1, color: 'rgba(220,248,255,0.8)', gravity: -26, size: 2.6 });
  }
  if (G.biter) {
    G.nibbleTimer -= dt;
    G.biter.x = l.x - G.biter.dir * 22 + Math.sin(G.time * 18) * 3;
    G.biter.y = l.y + Math.sin(G.time * 14) * 3;
    if (G.nibbleTimer <= 0) {
      G.mode = 'bite';
      G.biteTimer = 0.78;
      sfx.bite();
      burst(l.x, SURFACE_Y + 2, 12, 'rgba(225,248,255,0.95)', 120);
    }
  }
}

function updateFight(dt) {
  const F = G.fight, fish = F.fish;
  const reeling = G.keys[' '] || G.mouse.down;
  const lineBonus = G.gear.line * 5;                    // wider green zone
  const greenLo = 30 - lineBonus, greenHi = 74 + lineBonus;

  F.surgeTimer -= dt;
  if (F.surgeTimer <= 0) {
    F.surge = 0.65 + rng() * 0.75;
    F.surgeTimer = 1.5 + rng() * 1.8 - fish.sp.fight * 0.16;
    sfx.surge();
    burst(fish.x, SURFACE_Y + 2, 14, 'rgba(225,248,255,0.95)', 150);
  }
  if (F.surge > 0) F.surge -= dt;

  const pull = fish.sp.fight * (F.surge > 0 ? 34 : 9);
  if (reeling) {
    F.tension += (30 + pull * 0.55) * dt;
    const reelSpeed = (13 + G.gear.rod * 3.2) * (F.tension > greenHi ? 0.35 : 1);
    F.distance -= reelSpeed * dt;
    G.reelClickTimer -= dt;
    if (G.reelClickTimer <= 0) { sfx.reel(); G.reelClickTimer = 0.09; }
  } else {
    F.tension -= 34 * dt;
    F.distance += (F.surge > 0 ? 7.5 : 2.2) * fish.sp.fight * dt * 0.55;
  }
  F.tension += (pull - 9) * dt * 0.55;
  F.tension = clamp(F.tension, 0, 112);
  F.distance = clamp(F.distance, 0, 112);

  // Fish position follows distance: near the pier when distance is small.
  const targetX = 356 + F.distance * 7.6;
  const depthWobble = Math.sin(G.time * 2.1) * 46;
  fish.x = lerp(fish.x, targetX + Math.sin(G.time * 5.2) * 16, dt * 3.2);
  fish.y = lerp(fish.y, clamp(SURFACE_Y + 74 + fish.sp.depth * 250 + depthWobble, SURFACE_Y + 40, WATER_BOTTOM - 30), dt * 2.2);
  fish.dir = F.surge > 0 ? 1 : -1;
  fish.phase += dt * (F.surge > 0 ? 15 : 8);
  if (G.lure) { G.lure.x = fish.x + fish.dir * fish.size * 0.42; G.lure.y = fish.y; }
  if (rng() < dt * (F.surge > 0 ? 22 : 7)) {
    G.particles.push({ x: fish.x + (rng() - 0.5) * 60, y: SURFACE_Y + 3, vx: (rng() - 0.5) * 60,
                       vy: -70 - rng() * 90, life: 0.55, maxLife: 0.55, color: 'rgba(230,250,255,0.95)', gravity: 420, size: 3.6 });
  }

  if (F.tension >= 104 || F.tension <= 3) {
    F.danger += dt;
    if (F.danger > 0.85) {
      loseFish(F.tension >= 104 ? 'SNAP! The line broke under the strain…' : 'Too much slack — the fish shook free…');
      return;
    }
  } else F.danger = Math.max(0, F.danger - dt * 2);

  if (F.distance <= 1.5) landCatch();
  else if (F.distance >= 111) loseFish('It ran to the far shore and broke away…');
}

function updateRain(dt) {
  if (G.weather.id !== 'rain') { G.rainDrops = []; return; }
  while (G.rainDrops.length < 130) G.rainDrops.push({ x: rng() * W, y: rng() * SURFACE_Y, v: 520 + rng() * 240 });
  for (const d of G.rainDrops) {
    d.y += d.v * dt; d.x -= 60 * dt;
    if (d.y > SURFACE_Y) { d.y = -8; d.x = rng() * (W + 60); }
  }
}

// ---------------------------------------------------------------- shop
function buy(track) {
  const level = G.gear[track.id];
  if (level >= 3) { sfx.denied(); return; }
  const cost = track.costs[level];
  if (G.coins < cost) { sfx.denied(); say(`Need ${cost} coins for the ${track.tiers[level + 1]}.`, 2.2); return; }
  G.coins -= cost;
  G.gear[track.id] += 1;
  sfx.buy();
  floater(W / 2, 150, `${track.tiers[level + 1]}!`, '#ffd54e', 36);
}

// ---------------------------------------------------------------- draw
function draw() {
  drawSky(ctx, G.dayT, G.weather.id, G.time);
  drawWater(ctx, G.dayT, G.time);

  // Rain streaks above the surface.
  if (G.rainDrops.length) {
    ctx.strokeStyle = 'rgba(200,225,245,0.55)'; ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (const d of G.rainDrops) { ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - 4, d.y + 15); }
    ctx.stroke();
  }

  // Fish (hooked fish drawn last, on top).
  const sorted = [...G.fish].sort((a, b) => (a.hooked ? 1 : 0) - (b.hooked ? 1 : 0));
  for (const f of sorted) drawFishAt(f);

  drawPier(ctx, G.time, G.dayT);
  const bend = G.mode === 'charging' ? G.power * 0.7
             : G.mode === 'fight' && G.fight ? 0.25 + G.fight.tension / 130
             : G.mode === 'bite' ? 0.55 : 0.12;
  G.tip = drawAngler(ctx, G.time, bend, G.castSwing);

  drawLineAndLure();
  drawAimGuide();
  drawParticles();
  drawHud();
  if (G.mode === 'fight' && G.fight) drawFightHud();
  if (G.mode === 'bite') drawBitePrompt();
  if (G.mode === 'catch' && G.lastCatch) drawCatchCard();
  if (G.mode === 'summary') drawSummary();
  if (G.overlay === 'shop') drawShop();
  if (G.overlay === 'log') drawLog();
  drawFloaters();
  drawMessage();
}

function drawFishAt(f) {
  ctx.save();
  ctx.translate(f.x, f.y);
  if (f.dir < 0) ctx.scale(-1, 1);
  ctx.rotate(Math.sin(f.phase * 0.55) * 0.06);
  // Soft shadow blob under the fish.
  ctx.fillStyle = 'rgba(6,30,48,0.28)';
  ctx.beginPath(); ctx.ellipse(0, f.size * 0.30, f.size * 0.46, f.size * 0.10, 0, 0, Math.PI * 2); ctx.fill();
  drawFish(ctx, f.sp, f.size, f.phase);
  ctx.restore();
  if (f.curiosity > 0.25 && !f.hooked && f !== G.biter) {
    ctx.fillStyle = 'rgba(255,240,190,0.95)';
    ctx.font = 'bold 24px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('?', f.x, f.y - f.size * 0.42 - 8 + Math.sin(G.time * 4 + f.phase) * 3);
  }
  if (f.hooked) {
    ctx.fillStyle = '#ffd54e';
    ctx.font = 'bold 25px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(f.sp.name, f.x, f.y - f.size * 0.42 - 14);
  }
}

function drawLineAndLure() {
  const l = G.lure;
  if (!l) return;
  const tip = rodTip();
  ctx.strokeStyle = 'rgba(245,250,255,0.92)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  const sag = l.inWater ? 26 : 8;
  ctx.quadraticCurveTo((tip.x + l.x) / 2, Math.min(tip.y, l.y) + sag + Math.abs(l.x - tip.x) * 0.05, l.x, l.y);
  ctx.stroke();
  // Lure: shiny spoon with a feather tail and hook.
  ctx.save();
  ctx.translate(l.x, l.y);
  ctx.rotate(Math.sin(G.time * 3.1) * 0.5);
  const shine = ctx.createLinearGradient(-8, -6, 8, 6);
  shine.addColorStop(0, '#fff2b8'); shine.addColorStop(0.5, '#f5a623'); shine.addColorStop(1, '#c95f2c');
  ctx.fillStyle = shine;
  ctx.beginPath(); ctx.ellipse(0, 0, 11, 6.5, 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e84a6f';
  ctx.beginPath();
  ctx.moveTo(-8, 3); ctx.quadraticCurveTo(-22, 8 + Math.sin(G.time * 6) * 3, -26, 2);
  ctx.quadraticCurveTo(-16, -2, -8, -2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#e8edf2'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(9, 7, 6, -0.4, 2.5); ctx.stroke();
  ctx.restore();
  // Ripple ring where the line meets the surface.
  if (l.inWater) {
    const rx = lerp(tip.x, l.x, clamp((SURFACE_Y - tip.y) / ((l.y - tip.y) || 1), 0, 1));
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const r = 9 + ((G.time * 26 + i * 13) % 26);
      ctx.globalAlpha = 0.65 - r / 48;
      ctx.beginPath(); ctx.ellipse(rx, SURFACE_Y + 3, r, r * 0.26, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

function drawAimGuide() {
  if (G.overlay || (G.mode !== 'aim' && G.mode !== 'charging')) return;
  const tip = rodTip();
  const power = G.mode === 'charging' ? G.power : 0.45;
  const speed = (330 + power * 560) * (1 + G.gear.rod * 0.13);
  let x = tip.x, y = tip.y;
  let vx = Math.cos(G.aimAngle) * speed, vy = Math.sin(G.aimAngle) * speed;
  ctx.fillStyle = 'rgba(255,244,200,0.9)';
  for (let i = 0; i < 46; i++) {
    const dt = 0.045;
    vy += 780 * dt; x += vx * dt; y += vy * dt;
    if (y > SURFACE_Y) break;
    if (i % 2 === 0) { ctx.beginPath(); ctx.arc(x, y, 3.6 - i * 0.04, 0, Math.PI * 2); ctx.fill(); }
  }
  // Landing target ring.
  ctx.strokeStyle = 'rgba(255,213,78,0.95)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(x, SURFACE_Y + 3, 30, 8, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(x, SURFACE_Y + 3, 14, 4, 0, 0, Math.PI * 2); ctx.stroke();

  if (G.mode === 'charging') {
    // Power meter beside the angler.
    const bx = 84, by = 120, bw = 26, bh = 190;
    panel(ctx, bx - 12, by - 44, bw + 24, bh + 62, 'rgba(16,34,52,0.85)');
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 19px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('POWER', bx + bw / 2, by - 18);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundRect(ctx, bx, by, bw, bh, 8); ctx.fill();
    const grad = ctx.createLinearGradient(0, by + bh, 0, by);
    grad.addColorStop(0, '#57c785'); grad.addColorStop(0.65, '#ffd54e'); grad.addColorStop(1, '#e84a4a');
    ctx.fillStyle = grad;
    const fh = bh * G.power;
    roundRect(ctx, bx, by + bh - fh, bw, fh, 8); ctx.fill();
  }
}

function drawParticles() {
  for (const p of G.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function clockLabel() {
  const mins = 360 + G.dayT * 780;               // 06:00 → 19:00
  const hh = Math.floor(mins / 60), mm = Math.floor(mins % 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function drawHud() {
  // Top bar.
  ctx.fillStyle = 'rgba(12,28,44,0.78)';
  ctx.fillRect(0, 0, W, 62);
  ctx.fillStyle = 'rgba(255,214,140,0.9)';
  ctx.fillRect(0, 62, W, 3);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 27px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('🏮 Lantern Pier', 20, 41);
  ctx.font = 'bold 24px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#ffd54e';
  ctx.fillText(`🪙 ${G.coins.toLocaleString()}`, 292, 41);
  ctx.fillStyle = '#bfe9ff';
  ctx.fillText(`🐟 Catches ${G.catches}`, 470, 41);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`Day ${G.day} · ${clockLabel()}`, 700, 41);
  ctx.fillStyle = '#cfe3d8';
  ctx.font = '600 21px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(G.weather.label, 902, 41);
  if (G.combo > 0) {
    ctx.fillStyle = '#ff9e57';
    ctx.font = 'bold 23px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`🔥 Combo ×${(1 + G.combo * 0.1).toFixed(1)}`, 1078, 41);
  }
  // Day progress arc under the bar.
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(0, 65, W, 5);
  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, '#ffb84e'); grad.addColorStop(0.5, '#7fd4f2'); grad.addColorStop(1, '#e07840');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 65, W * G.dayT, 5);

  // Bottom hint bar.
  ctx.fillStyle = 'rgba(12,28,44,0.72)';
  ctx.fillRect(0, H - 40, W, 40);
  ctx.fillStyle = '#dceef8';
  ctx.font = '600 19px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  const hints = {
    aim: '↑↓ aim · HOLD Space / mouse to charge, release to cast · B shop · L species log',
    charging: 'Release to cast!',
    flying: '…',
    lure: '↑↓ steer lure depth · ←→ drift · strike with Space when the ! appears',
    bite: 'STRIKE NOW — Space / click!',
    fight: 'HOLD Space / mouse to reel · release to ease tension · keep the needle in the green',
    catch: 'Space / click to keep fishing',
    summary: 'Enter for the next day · B to shop',
  };
  ctx.fillText(hints[G.mode] || '', W / 2, H - 13);
}

function drawFightHud() {
  const F = G.fight;
  const bx = 340, bw = 600, by = 92;
  panel(ctx, bx - 18, by - 16, bw + 36, 122, 'rgba(16,34,52,0.88)');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 24px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`🎣 FIGHTING: ${F.fish.sp.name}`, bx, by + 14);
  ctx.fillStyle = F.surge > 0 ? '#ff7b6b' : '#9fd8b4';
  ctx.font = 'bold 21px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(F.surge > 0 ? '⚠ IT SURGES — EASE OFF!' : 'Reel it in!', bx + bw, by + 14);
  ctx.textAlign = 'left';
  // Tension bar with green zone.
  const ty = by + 30, th = 22;
  const lineBonus = G.gear.line * 5;
  const greenLo = (30 - lineBonus) / 112, greenHi = (74 + lineBonus) / 112;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, bx, ty, bw, th, 8); ctx.fill();
  ctx.fillStyle = 'rgba(87,199,133,0.85)';
  ctx.fillRect(bx + bw * greenLo, ty, bw * (greenHi - greenLo), th);
  ctx.fillStyle = 'rgba(232,74,74,0.8)';
  ctx.fillRect(bx + bw * (96 / 112), ty, bw * (16 / 112), th);
  ctx.fillRect(bx, ty, bw * (10 / 112), th);
  const nx = bx + bw * clamp(F.tension / 112, 0, 1);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(nx, ty - 7); ctx.lineTo(nx - 9, ty - 20); ctx.lineTo(nx + 9, ty - 20);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(nx - 2.5, ty - 4, 5, th + 8);
  ctx.fillStyle = '#dceef8';
  ctx.font = 'bold 17px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('TENSION', bx, ty + th + 20);
  // Distance bar.
  const dy = ty + th + 52;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, bx + 110, dy - 13, bw - 110, 15, 7); ctx.fill();
  ctx.fillStyle = '#5fb8e6';
  roundRect(ctx, bx + 110, dy - 13, (bw - 110) * clamp(1 - F.distance / 112, 0, 1), 15, 7); ctx.fill();
  ctx.fillStyle = '#dceef8';
  ctx.fillText('LANDED →', bx, dy);
  if (F.danger > 0.05) {
    ctx.fillStyle = `rgba(255,80,60,${0.35 + Math.sin(G.time * 16) * 0.25})`;
    ctx.fillRect(0, 0, W, 10); ctx.fillRect(0, H - 10, W, 10);
  }
}

function drawBitePrompt() {
  if (!G.biter) return;
  const x = G.biter.x, y = G.biter.y - 74;
  const scale = 1 + Math.sin(G.time * 22) * 0.14;
  ctx.save();
  ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.fillStyle = '#e84a4a';
  ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('!', 0, 16);
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 27px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 6;
  ctx.fillText('BITE! Strike!', x, y - 48);
  ctx.shadowBlur = 0;
}

function drawCatchCard() {
  const c = G.lastCatch;
  const x = 390, y = 116, w = 500, h = 362;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd54e';
  ctx.font = 'bold 34px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(c.isNew ? '★ NEW SPECIES! ★' : 'CAUGHT!', x + w / 2, y + 52);
  // The fish, big and proud, with a sparkle ring.
  ctx.save();
  ctx.translate(x + w / 2, y + 138);
  const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, 150);
  glow.addColorStop(0, 'rgba(255,230,160,0.5)'); glow.addColorStop(1, 'rgba(255,230,160,0)');
  ctx.fillStyle = glow; ctx.fillRect(-160, -90, 320, 180);
  drawFish(ctx, c.sp, 250, G.time * 6);
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 36px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(c.sp.name, x + w / 2, y + 232);
  ctx.fillStyle = RARITY[c.sp.rarity].color;
  ctx.font = 'bold 23px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`${RARITY[c.sp.rarity].label} · ${c.kg.toFixed(2)} kg`, x + w / 2, y + 266);
  ctx.fillStyle = '#ffd54e';
  ctx.font = 'bold 31px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`+${c.value} coins  →  creel #${G.catches}`, x + w / 2, y + 306);
  ctx.fillStyle = '#bfe9ff';
  ctx.font = 'bold 21px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`📖 Species log: ${Object.keys(G.log).length} / ${SPECIES.length} discovered · today +${G.todayCoins} coins`, x + w / 2, y + 340);
}

function drawSummary() {
  const x = 340, y = 110, w = 600, h = 420;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd54e';
  ctx.font = 'bold 40px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`🌇 Day ${G.day} — Dusk Summary`, x + w / 2, y + 62);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 28px "Segoe UI", system-ui, sans-serif';
  const rows = [
    ['Fish caught today', `${G.todayCatches}`],
    ['Coins earned today', `${G.todayCoins.toLocaleString()} 🪙`],
    ['Total catches', `${G.catches}`],
    ['Biggest fish ever', `${G.bestKg.toFixed(2)} kg`],
    ['Species discovered', `${Object.keys(G.log).length} / ${SPECIES.length}`],
    ['Coin purse', `${G.coins.toLocaleString()} 🪙`],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 122 + i * 44;
    ctx.textAlign = 'left'; ctx.fillStyle = '#bfe9ff';
    ctx.fillText(label, x + 70, ry);
    ctx.textAlign = 'right'; ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(value, x + w - 70, ry);
    ctx.font = '600 28px "Segoe UI", system-ui, sans-serif';
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 25px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Press B to visit the tackle shop · Enter for tomorrow', x + w / 2, y + h - 30);
}

function drawShop() {
  const x = 215, y = 84, w = 850, h = 540;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd54e';
  ctx.font = 'bold 38px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('🛒 Pier Tackle Shop', x + w / 2, y + 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 25px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`Purse: 🪙 ${G.coins.toLocaleString()}   ·   Today earned: 🪙 ${G.todayCoins.toLocaleString()} (${G.todayCatches} fish)`, x + w / 2, y + 94);
  SHOP.forEach((track, i) => {
    const ry = y + 122 + i * 96;
    const level = G.gear[track.id];
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    roundRect(ctx, x + 34, ry, w - 68, 84, 14); ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = ['#e07840', '#5fb8e6', '#ffd54e', '#7fd08c'][i];
    ctx.beginPath(); ctx.arc(x + 74, ry + 42, 24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#14273c';
    ctx.font = 'bold 26px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(track.name[0], x + 74, ry + 51);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 27px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${i + 1}. ${track.tiers[level]}`, x + 116, ry + 38);
    ctx.fillStyle = '#a9c8dc';
    ctx.font = '600 20px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(track.blurb, x + 116, ry + 66);
    // Level pips.
    for (let p = 0; p < 3; p++) {
      ctx.fillStyle = p < level ? '#ffd54e' : 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.arc(x + 470 + p * 30, ry + 42, 10, 0, Math.PI * 2); ctx.fill();
    }
    ctx.textAlign = 'right';
    if (level >= 3) {
      ctx.fillStyle = '#7fd08c';
      ctx.font = 'bold 25px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('MAX ★', x + w - 58, ry + 52);
    } else {
      const cost = track.costs[level];
      ctx.fillStyle = G.coins >= cost ? '#ffd54e' : '#8a97a5';
      ctx.font = 'bold 27px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(`🪙 ${cost}`, x + w - 58, ry + 40);
      ctx.fillStyle = '#dceef8';
      ctx.font = '600 19px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(`→ ${track.tiers[level + 1]}`, x + w - 58, ry + 66);
    }
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 23px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Press 1–4 or click a row to buy · B / Esc to close', x + w / 2, y + h - 24);
}

function drawLog() {
  const x = 150, y = 84, w = 980, h = 540;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd54e';
  ctx.font = 'bold 38px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`📖 Species Log — ${Object.keys(G.log).length} / ${SPECIES.length} discovered`, x + w / 2, y + 56);
  SPECIES.forEach((sp, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const cx = x + 36 + col * 232, cy = y + 84 + row * 142;
    const entry = G.log[sp.id];
    ctx.fillStyle = entry ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.04)';
    roundRect(ctx, cx, cy, 216, 128, 14); ctx.fill();
    ctx.save();
    ctx.translate(cx + 108, cy + 48);
    if (entry) drawFish(ctx, sp, 128, G.time * 5 + i);
    else {
      ctx.globalAlpha = 0.30;
      drawFish(ctx, { ...sp, body: '#33465c', fin: '#26384c', belly: '#33465c', pattern: 'plain' }, 128, G.time * 5 + i);
    }
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = entry ? '#ffffff' : '#7d93a8';
    ctx.font = 'bold 20px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(entry ? sp.name : '???', cx + 108, cy + 98);
    ctx.fillStyle = RARITY[sp.rarity].color;
    ctx.font = 'bold 17px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(entry ? `${RARITY[sp.rarity].label} · ×${entry.count} · best ${entry.bestKg.toFixed(2)} kg`
                       : `${RARITY[sp.rarity].label} · not caught yet`, cx + 108, cy + 120);
  });
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 23px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('L / Esc to close', x + w / 2, y + h - 20);
}

function drawFloaters() {
  ctx.textAlign = 'center';
  for (const f of G.floaters) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.font = `bold ${f.size}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillStyle = f.color;
    ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 7;
    ctx.fillText(f.text, f.x, f.y);
    ctx.shadowBlur = 0;
  }
  ctx.globalAlpha = 1;
}

function drawMessage() {
  if (G.messageTimer <= 0 || !G.message) return;
  ctx.font = 'bold 26px "Segoe UI", system-ui, sans-serif';
  const w = ctx.measureText(G.message).width + 52;
  panel(ctx, W / 2 - w / 2, 78, w, 52, 'rgba(16,34,52,0.86)');
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(G.message, W / 2, 112);
}

// ---------------------------------------------------------------- input
function pressAction() {
  ensureAudio();
  if (G.overlay) return;
  if (G.mode === 'aim') beginCharge();
  else if (G.mode === 'bite') hookFish();
  else if (G.mode === 'catch') { G.mode = 'aim'; }
}

function releaseAction() {
  if (G.mode === 'charging') releaseCast();
}

window.addEventListener('keydown', (e) => {
  if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
  if (e.repeat) return;
  G.keys[e.key] = true;
  ensureAudio();
  const k = e.key.toLowerCase();
  if (k === 'b') { G.overlay = G.overlay === 'shop' ? null : 'shop'; return; }
  if (k === 'l') { G.overlay = G.overlay === 'log' ? null : 'log'; return; }
  if (k === 'escape') { G.overlay = null; return; }
  if (G.overlay === 'shop' && ['1', '2', '3', '4'].includes(k)) { buy(SHOP[Number(k) - 1]); return; }
  if (G.mode === 'summary' && k === 'enter' && !G.overlay) { G.day += 1; startDay(); return; }
  if (e.key === ' ') pressAction();
  if (k === 'r' && (G.mode === 'lure' || G.mode === 'bite')) {
    G.lure = null; G.biter = null; G.mode = 'aim'; say('Reeled the lure back in.', 1.8);
  }
});
window.addEventListener('keyup', (e) => {
  G.keys[e.key] = false;
  if (e.key === ' ') releaseAction();
});

function canvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: (e.clientX - rect.left) * (W / rect.width), y: (e.clientY - rect.top) * (H / rect.height) };
}
canvas.addEventListener('pointerdown', (e) => {
  const p = canvasPos(e);
  G.mouse.x = p.x; G.mouse.y = p.y; G.mouse.down = true;
  ensureAudio();
  if (G.overlay === 'shop') {
    const x = 215, y = 84, w = 850;
    SHOP.forEach((track, i) => {
      const ry = y + 122 + i * 96;
      if (p.x > x + 34 && p.x < x + w - 34 && p.y > ry && p.y < ry + 84) buy(track);
    });
    return;
  }
  if (G.overlay) { G.overlay = null; return; }
  if (G.mode === 'aim') {
    const tip = rodTip();
    G.aimAngle = clamp(Math.atan2(p.y - tip.y, Math.max(60, p.x - tip.x)), -1.25, -0.18);
  }
  pressAction();
});
canvas.addEventListener('pointermove', (e) => {
  const p = canvasPos(e);
  G.mouse.x = p.x; G.mouse.y = p.y;
  if (G.mode === 'aim' && !G.mouse.down) {
    const tip = rodTip();
    if (p.x > tip.x + 40) G.aimAngle = clamp(Math.atan2(p.y - tip.y, p.x - tip.x), -1.25, -0.18);
  }
  if (G.mode === 'lure' && G.lure && G.mouse.down) {
    G.lure.y = clamp(p.y, SURFACE_Y + 22, WATER_BOTTOM - 8);
    G.lure.x = clamp(p.x, 372, W - 24);
  }
});
window.addEventListener('pointerup', () => { G.mouse.down = false; releaseAction(); });

// ---------------------------------------------------------------- shots
// Deterministic composed scenes for screenshots: ?shot=cover|cast|catch|shop
function setupShot(name) {
  G.coins = 1240; G.catches = 7; G.todayCoins = 486; G.todayCatches = 5;
  G.bestKg = 3.42; G.day = 3;
  G.gear = { rod: 1, line: 1, lure: 1, bait: 0 };
  const byId = (id) => SPECIES.find((s) => s.id === id);
  const place = (id, x, y, dir, sizeScale = 1) => {
    const sp = byId(id);
    const f = { sp, x, y, homeY: y, dir, speed: 30, size: sp.size * sizeScale,
                phase: x * 0.01, curiosity: 0, hooked: false };
    G.fish.push(f);
    return f;
  };
  G.log = {
    perch: { count: 3, bestKg: 0.94 }, trout: { count: 2, bestKg: 1.87 },
    carp: { count: 1, bestKg: 2.64 }, koi: { count: 1, bestKg: 3.42 },
    minnow: { count: 5, bestKg: 0.31 }, dace: { count: 2, bestKg: 0.66 },
  };
  G.fish = [];

  if (name === 'cover') {
    G.dayT = 0.84; G.weather = WEATHERS[1]; G.combo = 2;
    place('perch', 520, 430, 1); place('trout', 1080, 560, -1);
    place('minnow', 700, 392, 1, 0.9); place('carp', 980, 640, -1);
    const koi = place('koi', 838, 462, 1, 1.8);
    koi.hooked = true;
    G.mode = 'fight';
    G.lure = { x: koi.x + koi.size * 0.46, y: koi.y, vx: 0, vy: 0, inWater: true };
    G.fight = { fish: koi, tension: 62, distance: 58, surge: 0.5, surgeTimer: 9, danger: 0, perfect: true };
    for (let i = 0; i < 26; i++) {
      G.particles.push({ x: koi.x + (rng() - 0.5) * 150, y: SURFACE_Y + 2 - rng() * 46,
                         vx: (rng() - 0.5) * 90, vy: -40 - rng() * 90, life: 0.8, maxLife: 0.8,
                         color: 'rgba(235,252,255,0.95)', gravity: 420, size: 3.6 });
    }
    floater(838, 372, 'PERFECT HOOK! ×1.2', '#ffd54e', 36);
  } else if (name === 'cast') {
    G.dayT = 0.30; G.weather = WEATHERS[0];
    place('perch', 640, 452, 1); place('trout', 1010, 520, -1);
    place('dace', 520, 408, 1); place('pike', 1140, 596, -1);
    place('minnow', 880, 384, -1, 0.9);
    const curious = place('koi', 782, 486, 1, 1.1);
    curious.curiosity = 0.9;
    G.mode = 'lure';
    G.lure = { x: 884, y: 478, vx: 0, vy: 0, inWater: true };
    say('A Golden Koi is investigating your lure…', 99);
  } else if (name === 'catch') {
    G.dayT = 0.55; G.weather = WEATHERS[0];
    place('perch', 560, 470, 1); place('carp', 1040, 620, -1);
    place('dace', 900, 410, -1); place('trout', 700, 580, 1);
    G.mode = 'catch';
    G.lastCatch = { sp: byId('koi'), kg: 3.42, value: 512, isNew: true, comboMult: 1.2 };
    G.catches = 8; G.coins = 1752;
    for (let i = 0; i < 30; i++) {
      G.particles.push({ x: 330 + (rng() - 0.5) * 130, y: SURFACE_Y - 26 - rng() * 90,
                         vx: (rng() - 0.5) * 110, vy: -30 - rng() * 80, life: 0.9, maxLife: 0.9,
                         color: 'rgba(255,226,140,0.95)', gravity: 240, size: 4.4 });
    }
  } else if (name === 'shop') {
    G.dayT = 0.92; G.weather = WEATHERS[1];
    place('catfish', 700, 630, 1); place('glass', 1020, 540, -1);
    place('perch', 520, 440, 1);
    G.mode = 'aim';
    G.overlay = 'shop';
    G.coins = 1752;
  }
  G.time = 12.5;
}

// ---------------------------------------------------------------- boot
if (SHOT) setupShot(SHOT);
else startDay();

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
