// Tiny WebAudio synth: every sound is generated, no audio files.
// The context is created lazily on the first user gesture.
let ctx = null;
let master = null;
let ambientStarted = false;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  startAmbient();
}

function tone(freq, dur, { type = 'sine', gain = 0.2, slideTo = null, delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noise(dur, { gain = 0.2, freq = 1200, q = 0.8, delay = 0, slideTo = null } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.setValueAtTime(freq, t0); filter.Q.value = q;
  if (slideTo) filter.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t0); src.stop(t0 + dur + 0.05);
}

// Gentle looping waves: filtered noise with a slow gain LFO.
function startAmbient() {
  if (ambientStarted || !ctx) return;
  ambientStarted = true;
  const len = ctx.sampleRate * 3;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; data[i] = last * 3.2; }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 520;
  const g = ctx.createGain(); g.gain.value = 0.05;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.025;
  lfo.connect(lfoGain).connect(g.gain);
  src.connect(filter).connect(g).connect(master);
  src.start(); lfo.start();
}

export const sfx = {
  cast()   { noise(0.45, { gain: 0.12, freq: 2400, slideTo: 500, q: 2 }); },
  splash() { noise(0.35, { gain: 0.28, freq: 900, slideTo: 300 }); tone(320, 0.18, { gain: 0.08, slideTo: 140 }); },
  nibble() { tone(880, 0.07, { type: 'triangle', gain: 0.12 }); },
  bite()   { tone(1320, 0.12, { type: 'square', gain: 0.10 }); tone(1760, 0.16, { type: 'square', gain: 0.10, delay: 0.09 }); },
  hook()   { tone(520, 0.15, { type: 'triangle', gain: 0.22, slideTo: 980 }); noise(0.2, { gain: 0.18, freq: 700 }); },
  reel()   { noise(0.05, { gain: 0.07, freq: 3200, q: 6 }); },
  surge()  { noise(0.4, { gain: 0.16, freq: 500, slideTo: 1100 }); },
  snap()   { tone(1500, 0.25, { type: 'sawtooth', gain: 0.14, slideTo: 120 }); },
  coin()   { tone(1568, 0.09, { type: 'square', gain: 0.07 }); tone(2093, 0.22, { type: 'square', gain: 0.07, delay: 0.07 }); },
  buy()    { [784, 988, 1319].forEach((f, i) => tone(f, 0.16, { type: 'triangle', gain: 0.16, delay: i * 0.07 })); },
  denied() { tone(196, 0.22, { type: 'square', gain: 0.10 }); },
  catchJingle(rarity = 0) {
    const base = [523, 659, 784, 1047];
    base.forEach((f, i) => tone(f, 0.34, { type: 'triangle', gain: 0.2, delay: i * 0.11 }));
    if (rarity >= 3) [1319, 1568, 2093].forEach((f, i) => tone(f, 0.5, { type: 'sine', gain: 0.16, delay: 0.45 + i * 0.13 }));
  },
  dayEnd() { [392, 523, 659, 523].forEach((f, i) => tone(f, 0.5, { type: 'triangle', gain: 0.15, delay: i * 0.22 })); },
};
