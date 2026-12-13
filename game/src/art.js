// All artwork is drawn with canvas paths — no image assets.
// A fish is drawn facing +x, centred on the origin; callers translate/rotate.
import { ramp, clamp } from './rng.js';

export const W = 1280;
export const H = 720;
export const SURFACE_Y = 302;          // water line
export const PIER_DECK_Y = 338;
export const ANGLER_X = 196;

const SKY = [[0, [58, 74, 138]], [0.18, [240, 166, 120]], [0.38, [140, 205, 240]],
             [0.68, [120, 190, 238]], [0.86, [246, 160, 96]], [1, [66, 62, 120]]];
const WATER_TOP = [[0, [38, 84, 124]], [0.2, [52, 140, 168]], [0.5, [36, 150, 186]],
                   [0.85, [64, 128, 158]], [1, [30, 66, 104]]];
const WATER_DEEP = [[0, [10, 34, 66]], [0.5, [8, 66, 96]], [1, [12, 30, 62]]];

export function drawSky(ctx, dayT, weather, time) {
  const g = ctx.createLinearGradient(0, 0, 0, SURFACE_Y);
  g.addColorStop(0, ramp(SKY, clamp(dayT, 0, 1)));
  g.addColorStop(1, ramp([[0, [250, 196, 150]], [0.4, [214, 240, 250]], [0.85, [252, 196, 138]], [1, [150, 130, 170]]], clamp(dayT, 0, 1)));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, SURFACE_Y + 2);

  // Sun travelling an arc across the day.
  const sunX = 140 + dayT * (W - 280);
  const sunY = SURFACE_Y - 40 - Math.sin(dayT * Math.PI) * 190;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
  const warm = dayT < 0.22 || dayT > 0.78;
  glow.addColorStop(0, warm ? 'rgba(255,190,90,0.85)' : 'rgba(255,246,190,0.8)');
  glow.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
  ctx.fillStyle = warm ? '#ffb84e' : '#fff3b0';
  ctx.beginPath(); ctx.arc(sunX, sunY, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.arc(sunX - 8, sunY - 8, 11, 0, Math.PI * 2); ctx.fill();

  // Layered hills.
  hillLayer(ctx, 238, 46, 'rgba(84,110,140,0.55)', 0.7);
  hillLayer(ctx, 272, 34, 'rgba(52,92,96,0.75)', 2.1);
  // Pine silhouettes on the far shore.
  ctx.fillStyle = 'rgba(34,70,66,0.9)';
  for (let i = 0; i < 26; i++) {
    const x = 330 + i * 38 + Math.sin(i * 7.3) * 9;
    const hgt = 26 + ((i * 37) % 22);
    pine(ctx, x, SURFACE_Y - 6, hgt);
  }
  // Clouds.
  const cloudAlpha = weather === 'rain' ? 0.75 : weather === 'mist' ? 0.5 : 0.85;
  ctx.fillStyle = weather === 'rain' ? `rgba(110,122,142,${cloudAlpha})` : `rgba(255,255,255,${cloudAlpha})`;
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 260 + time * (6 + i * 2)) % (W + 260)) - 130;
    const cy = 44 + (i % 3) * 40;
    cloud(ctx, cx, cy, 0.8 + (i % 3) * 0.28);
  }
  // Birds.
  ctx.strokeStyle = 'rgba(40,50,80,0.7)';
  ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const bx = ((i * 310 + time * 22) % (W + 120)) - 60;
    const by = 66 + i * 17 + Math.sin(time * 2 + i) * 5;
    const flap = Math.sin(time * 7 + i * 1.7) * 5;
    ctx.beginPath();
    ctx.moveTo(bx - 11, by + flap); ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 5, bx + 11, by + flap);
    ctx.stroke();
  }
  if (weather === 'mist') {
    ctx.fillStyle = 'rgba(235,242,248,0.34)';
    ctx.fillRect(0, SURFACE_Y - 66, W, 66);
  }
}

function hillLayer(ctx, baseY, amp, color, phase) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(0, SURFACE_Y);
  for (let x = 0; x <= W; x += 32) {
    ctx.lineTo(x, baseY - Math.abs(Math.sin(x * 0.0035 + phase)) * amp - Math.sin(x * 0.011 + phase * 2) * 8);
  }
  ctx.lineTo(W, SURFACE_Y); ctx.closePath(); ctx.fill();
}

function pine(ctx, x, baseY, h) {
  ctx.beginPath();
  ctx.moveTo(x, baseY - h);
  ctx.lineTo(x - h * 0.26, baseY - h * 0.42); ctx.lineTo(x - h * 0.12, baseY - h * 0.42);
  ctx.lineTo(x - h * 0.3, baseY); ctx.lineTo(x + h * 0.3, baseY);
  ctx.lineTo(x + h * 0.12, baseY - h * 0.42); ctx.lineTo(x + h * 0.26, baseY - h * 0.42);
  ctx.closePath(); ctx.fill();
}

function cloud(ctx, x, y, s) {
  ctx.beginPath();
  ctx.ellipse(x, y, 58 * s, 20 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x - 34 * s, y + 6 * s, 38 * s, 15 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 36 * s, y + 5 * s, 42 * s, 16 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 2 * s, y - 13 * s, 36 * s, 18 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawWater(ctx, dayT, time) {
  const g = ctx.createLinearGradient(0, SURFACE_Y, 0, H);
  g.addColorStop(0, ramp(WATER_TOP, clamp(dayT, 0, 1)));
  g.addColorStop(0.45, ramp([[0, [22, 66, 108]], [0.5, [16, 104, 142]], [1, [20, 52, 92]]], clamp(dayT, 0, 1)));
  g.addColorStop(1, ramp(WATER_DEEP, clamp(dayT, 0, 1)));
  ctx.fillStyle = g;
  ctx.fillRect(0, SURFACE_Y, W, H - SURFACE_Y);

  // Sun glitter path.
  const sunX = 140 + dayT * (W - 280);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 42; i++) {
    const yy = SURFACE_Y + 8 + i * 7;
    const spread = 26 + i * 3.4;
    const xx = sunX + Math.sin(i * 12.9 + time * 2.2) * spread;
    const wdt = 14 + ((i * 29) % 30);
    ctx.fillStyle = `rgba(255,${dayT < 0.25 || dayT > 0.75 ? 170 : 230},120,${0.20 - i * 0.0035})`;
    ctx.beginPath(); ctx.ellipse(xx, yy, wdt, 2.6, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // God rays.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const x = 420 + i * 190 + Math.sin(time * 0.24 + i * 2) * 26;
    const grad = ctx.createLinearGradient(x, SURFACE_Y, x + 90, H);
    grad.addColorStop(0, 'rgba(190,240,255,0.13)');
    grad.addColorStop(1, 'rgba(190,240,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x, SURFACE_Y); ctx.lineTo(x + 54, SURFACE_Y);
    ctx.lineTo(x + 170, H); ctx.lineTo(x + 40, H);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  // Surface wave line.
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 14) {
    const y = SURFACE_Y + Math.sin(x * 0.028 + time * 2.6) * 2.6 + Math.sin(x * 0.009 - time * 1.4) * 2;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  drawLakebed(ctx, time);
}

function drawLakebed(ctx, time) {
  // Sandy-rocky bottom with weed beds and pebbles.
  ctx.fillStyle = '#274b52';
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, H - 26 - Math.sin(x * 0.01) * 10 - ((x * 13) % 17));
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(120,150,140,0.5)';
  for (let i = 0; i < 60; i++) {
    const x = (i * 173) % W, y = H - 8 - ((i * 61) % 30);
    ctx.beginPath(); ctx.ellipse(x, y, 7 + (i % 5) * 3, 4, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Swaying weeds.
  for (let i = 0; i < 34; i++) {
    const x = 330 + ((i * 211) % 920);
    const hgt = 44 + ((i * 47) % 76);
    const sway = Math.sin(time * 1.3 + i * 1.9) * 9;
    ctx.strokeStyle = i % 3 ? 'rgba(46,140,96,0.85)' : 'rgba(84,178,110,0.85)';
    ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, H - 18);
    ctx.quadraticCurveTo(x + sway * 0.4, H - 18 - hgt * 0.55, x + sway, H - 18 - hgt);
    ctx.stroke();
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(x + 9, H - 16);
    ctx.quadraticCurveTo(x + 9 - sway * 0.3, H - 16 - hgt * 0.4, x + 9 - sway * 0.7, H - 16 - hgt * 0.72);
    ctx.stroke();
  }
  // A sunken rowboat silhouette, far right.
  ctx.save();
  ctx.translate(1108, H - 52); ctx.rotate(-0.06);
  ctx.fillStyle = 'rgba(24,44,58,0.85)';
  ctx.beginPath();
  ctx.moveTo(-72, 0); ctx.lineTo(72, 0); ctx.lineTo(48, 26); ctx.lineTo(-44, 26);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(-4, -34, 7, 34);
  ctx.restore();
}

export function drawPier(ctx, time, dayT) {
  const deckY = PIER_DECK_Y;
  // Posts going into the water.
  ctx.fillStyle = '#5d4230';
  for (const px of [36, 150, 262, 322]) ctx.fillRect(px, deckY, 17, 210);
  ctx.fillStyle = 'rgba(30,60,80,0.35)';
  for (const px of [36, 150, 262, 322]) ctx.fillRect(px, SURFACE_Y + 66, 17, 144);
  // Cross braces.
  ctx.strokeStyle = '#4e3728'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(44, deckY + 30); ctx.lineTo(158, deckY + 118); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(270, deckY + 26); ctx.lineTo(330, deckY + 104); ctx.stroke();
  // Deck planks.
  ctx.fillStyle = '#8a6242';
  ctx.fillRect(0, deckY - 14, 356, 16);
  ctx.fillStyle = '#75523347';
  for (let x = 6; x < 356; x += 34) ctx.fillRect(x, deckY - 14, 3, 16);
  ctx.fillStyle = 'rgba(255,220,170,0.25)';
  ctx.fillRect(0, deckY - 14, 356, 4);
  // Rail posts + rope.
  ctx.fillStyle = '#6b4a33';
  for (const px of [22, 120, 330]) ctx.fillRect(px, deckY - 78, 9, 66);
  ctx.strokeStyle = 'rgba(220,196,150,0.9)'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(26, deckY - 72);
  ctx.quadraticCurveTo(72, deckY - 52, 124, deckY - 72);
  ctx.stroke();
  // Lantern posts — they glow brighter at dawn and dusk.
  const glowAmt = 0.35 + Math.max(0, 0.3 - dayT) * 2 + Math.max(0, dayT - 0.72) * 2.2;
  for (const px of [58, 322]) {
    ctx.fillStyle = '#4e3728';
    ctx.fillRect(px - 3, deckY - 128, 7, 116);
    const flicker = 0.9 + Math.sin(time * 9 + px) * 0.1;
    const glow = ctx.createRadialGradient(px, deckY - 140, 2, px, deckY - 140, 66 * flicker);
    glow.addColorStop(0, `rgba(255,196,96,${0.55 * glowAmt})`);
    glow.addColorStop(1, 'rgba(255,196,96,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - 70, deckY - 210, 140, 140);
    ctx.fillStyle = '#ffdf9e';
    roundRect(ctx, px - 11, deckY - 156, 22, 30, 7); ctx.fill();
    ctx.fillStyle = '#8a3b2e';
    ctx.fillRect(px - 14, deckY - 162, 28, 7);
    ctx.fillRect(px - 14, deckY - 129, 28, 6);
    ctx.strokeStyle = 'rgba(138,59,46,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px, deckY - 156); ctx.lineTo(px, deckY - 129); ctx.stroke();
  }
  // Creel basket + bucket on the deck.
  ctx.fillStyle = '#a8793f';
  ctx.beginPath();
  ctx.moveTo(96, deckY - 14); ctx.lineTo(104, deckY - 46); ctx.lineTo(150, deckY - 46); ctx.lineTo(156, deckY - 14);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#7d5626'; ctx.lineWidth = 2.4;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.moveTo(101 + i * 2, deckY - 24 - i * 9); ctx.lineTo(153 - i * 2, deckY - 24 - i * 9); ctx.stroke();
  }
  ctx.strokeStyle = '#5d4230'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(126, deckY - 46, 17, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = '#b84a3a';
  ctx.beginPath();
  ctx.moveTo(262, deckY - 14); ctx.lineTo(266, deckY - 40); ctx.lineTo(296, deckY - 40); ctx.lineTo(299, deckY - 14);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8fd4e8';
  ctx.beginPath(); ctx.ellipse(281, deckY - 40, 15, 4, 0, 0, Math.PI * 2); ctx.fill();
}

// The angler; rodAngle bends with cast charge / fight tension.
// Returns the rod tip position so the line can be drawn from it.
export function drawAngler(ctx, time, rodBend, castSwing) {
  const x = ANGLER_X, feetY = PIER_DECK_Y - 14;
  const bob = Math.sin(time * 1.8) * 1.6;
  ctx.save();
  ctx.translate(x, feetY + bob);
  // Legs + boots.
  ctx.fillStyle = '#3c5a78';
  ctx.fillRect(-13, -52, 11, 48); ctx.fillRect(3, -52, 11, 48);
  ctx.fillStyle = '#2e2a26';
  ctx.fillRect(-16, -7, 17, 7); ctx.fillRect(2, -7, 17, 7);
  // Coat.
  ctx.fillStyle = '#e07840';
  roundRect(ctx, -19, -104, 40, 58, 12); ctx.fill();
  ctx.fillStyle = '#c95f2c';
  ctx.fillRect(-19, -62, 40, 9);
  ctx.fillStyle = '#ffd9a8';
  ctx.fillRect(-3, -104, 6, 58);
  // Head + hat.
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath(); ctx.arc(2, -118, 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f4c542';
  ctx.beginPath(); ctx.ellipse(2, -128, 26, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(2, -130, 15, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(-13, -134, 30, 6);
  // Eye + smile.
  ctx.fillStyle = '#26303a';
  ctx.beginPath(); ctx.arc(10, -119, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#26303a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(9, -112, 5, 0.15 * Math.PI, 0.75 * Math.PI); ctx.stroke();
  // Scarf flutter.
  ctx.fillStyle = '#3fa7a0';
  ctx.beginPath();
  ctx.moveTo(-8, -106);
  ctx.quadraticCurveTo(-30 - Math.sin(time * 3.2) * 5, -98, -36 - Math.sin(time * 3.2 + 1) * 7, -84);
  ctx.quadraticCurveTo(-20, -88, -6, -94);
  ctx.closePath(); ctx.fill();
  // Arms reaching to the rod handle.
  const handX = 34, handY = -86;
  ctx.strokeStyle = '#e07840'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(12, -96); ctx.lineTo(handX, handY); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8, -88); ctx.lineTo(handX - 12, handY + 12); ctx.stroke();
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath(); ctx.arc(handX, handY, 6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(handX - 12, handY + 12, 6, 0, Math.PI * 2); ctx.fill();
  // Rod: quadratic curve, tip droops with bend; swing rotates the whole rod.
  const baseAngle = -0.62 + castSwing;
  const rodLen = 196;
  const tipAngle = baseAngle + rodBend * 0.55;
  const tipX = handX + Math.cos(tipAngle) * rodLen;
  const tipY = handY + Math.sin(tipAngle) * rodLen + rodBend * 34;
  const ctrlX = handX + Math.cos(baseAngle) * rodLen * 0.55;
  const ctrlY = handY + Math.sin(baseAngle) * rodLen * 0.55;
  ctx.strokeStyle = '#5d4230'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(handX - 16, handY + 9); ctx.lineTo(handX + 6, handY - 3); ctx.stroke();
  ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(handX, handY); ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY); ctx.stroke();
  // Reel.
  ctx.fillStyle = '#c8ccd4';
  ctx.beginPath(); ctx.arc(handX - 2, handY + 11, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7d8590';
  ctx.beginPath(); ctx.arc(handX - 2, handY + 11, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  return { x: x + tipX, y: feetY + bob + tipY };
}

// Draw one fish. sp = species record, s = length in px, wiggle = tail phase.
export function drawFish(ctx, sp, s, wiggle, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const L = s, Hh = s * 0.42;
  const tailSwing = Math.sin(wiggle) * L * 0.10;
  // Tail fin.
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(-L * 0.34, 0);
  ctx.quadraticCurveTo(-L * 0.56, -Hh * 0.62 + tailSwing, -L * 0.60, -Hh * 0.58 + tailSwing);
  ctx.quadraticCurveTo(-L * 0.48, tailSwing * 0.7, -L * 0.60, Hh * 0.58 + tailSwing);
  ctx.quadraticCurveTo(-L * 0.56, Hh * 0.62 + tailSwing, -L * 0.34, 0);
  ctx.closePath(); ctx.fill();
  // Body.
  const bodyGrad = ctx.createLinearGradient(0, -Hh / 2, 0, Hh / 2);
  bodyGrad.addColorStop(0, sp.body);
  bodyGrad.addColorStop(0.62, sp.body);
  bodyGrad.addColorStop(1, sp.belly);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-L * 0.40, 0);
  ctx.quadraticCurveTo(-L * 0.12, -Hh * 0.58, L * 0.24, -Hh * 0.40);
  ctx.quadraticCurveTo(L * 0.50, -Hh * 0.18, L * 0.52, 0);
  ctx.quadraticCurveTo(L * 0.50, Hh * 0.20, L * 0.22, Hh * 0.42);
  ctx.quadraticCurveTo(-L * 0.14, Hh * 0.58, -L * 0.40, 0);
  ctx.closePath(); ctx.fill();
  // Dorsal fin.
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(-L * 0.16, -Hh * 0.44);
  ctx.quadraticCurveTo(L * 0.02, -Hh * 0.86, L * 0.20, -Hh * 0.40);
  ctx.quadraticCurveTo(L * 0.02, -Hh * 0.30, -L * 0.16, -Hh * 0.44);
  ctx.closePath(); ctx.fill();
  // Pattern, clipped to the body.
  ctx.save();
  ctx.clip();
  if (sp.pattern === 'stripes') {
    ctx.fillStyle = 'rgba(40,40,60,0.28)';
    for (let i = 0; i < 4; i++) {
      ctx.save(); ctx.translate(-L * 0.22 + i * L * 0.17, 0); ctx.rotate(0.22);
      ctx.fillRect(-L * 0.035, -Hh, L * 0.07, Hh * 2); ctx.restore();
    }
  } else if (sp.pattern === 'spots') {
    ctx.fillStyle = 'rgba(30,40,40,0.35)';
    for (let i = 0; i < 14; i++) {
      const px = -L * 0.34 + ((i * 53) % 80) / 100 * L;
      const py = -Hh * 0.34 + ((i * 37) % 60) / 100 * Hh;
      ctx.beginPath(); ctx.arc(px, py, L * 0.028, 0, Math.PI * 2); ctx.fill();
    }
  } else if (sp.pattern === 'scales') {
    ctx.strokeStyle = 'rgba(255,255,255,0.30)'; ctx.lineWidth = 1.6;
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(-L * 0.3 + i * L * 0.14 + (r % 2) * L * 0.07, -Hh * 0.28 + r * Hh * 0.3, L * 0.075, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    }
  } else if (sp.pattern === 'patches') {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(-L * 0.26 + i * L * 0.18, Math.sin(i * 2.4) * Hh * 0.2, L * 0.09, Hh * 0.2, i, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.pattern === 'stars') {
    ctx.fillStyle = 'rgba(255,240,180,0.9)';
    for (let i = 0; i < 9; i++) {
      const px = -L * 0.3 + ((i * 47) % 78) / 100 * L;
      const py = -Hh * 0.36 + ((i * 41) % 68) / 100 * Hh;
      star(ctx, px, py, L * 0.035);
    }
  } else if (sp.pattern === 'ridge') {
    ctx.fillStyle = 'rgba(240,246,250,0.8)';
    for (let i = 0; i < 6; i++) {
      const px = -L * 0.3 + i * L * 0.13;
      ctx.beginPath();
      ctx.moveTo(px - L * 0.04, -Hh * 0.36); ctx.lineTo(px, -Hh * 0.56); ctx.lineTo(px + L * 0.04, -Hh * 0.36);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
  // Pectoral fin.
  ctx.fillStyle = sp.fin;
  ctx.save();
  ctx.translate(L * 0.16, Hh * 0.16); ctx.rotate(0.7 + Math.sin(wiggle * 1.4) * 0.25);
  ctx.beginPath(); ctx.ellipse(0, Hh * 0.16, L * 0.07, Hh * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Gill curve + eye + mouth.
  ctx.strokeStyle = 'rgba(30,40,55,0.35)'; ctx.lineWidth = Math.max(1.6, L * 0.02);
  ctx.beginPath(); ctx.arc(L * 0.30, 0, Hh * 0.34, -1.1, 1.1); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(L * 0.38, -Hh * 0.14, L * 0.055, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#18222e';
  ctx.beginPath(); ctx.arc(L * 0.395, -Hh * 0.14, L * 0.03, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(30,40,55,0.55)'; ctx.lineWidth = Math.max(1.6, L * 0.018);
  ctx.beginPath(); ctx.arc(L * 0.47, Hh * 0.10, L * 0.05, 0.3, 2.4); ctx.stroke();
  if (sp.pattern === 'whiskers') {
    ctx.strokeStyle = 'rgba(230,225,245,0.9)'; ctx.lineWidth = 2;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(L * 0.48, Hh * 0.12);
      ctx.quadraticCurveTo(L * 0.66, Hh * 0.12 + sgn * Hh * 0.3, L * 0.72, Hh * 0.3 + sgn * Hh * 0.42);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.45 : r;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, fill = 'rgba(16,34,52,0.92)') {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 18); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,214,140,0.85)'; ctx.lineWidth = 2.5;
  roundRect(ctx, x, y, w, h, 18); ctx.stroke();
}
