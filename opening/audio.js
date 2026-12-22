// Procedural Web Audio engine for tactile wood/stone Foley and regional water soundscapes.
// Zero external audio files so offline packaging and instant startup stay intact.

let ctx = null;
let master = null;
let noiseWhite = null;
let noisePink = null;
let currentVol = 0.27;

let ambKind = 'none';
let ambGroup = null;
let ambTimer = null;

function ensure() {
  if (!currentVol) return null;
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = currentVol;
      master.connect(ctx.destination);
      buildNoiseBuffers(ctx);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

function buildNoiseBuffers(c) {
  const len = c.sampleRate * 3;
  noiseWhite = c.createBuffer(1, len, c.sampleRate);
  noisePink = c.createBuffer(1, len, c.sampleRate);
  const w = noiseWhite.getChannelData(0);
  const p = noisePink.getChannelData(0);
  let b0 = 0,
    b1 = 0,
    b2 = 0,
    b3 = 0,
    b4 = 0,
    b5 = 0,
    b6 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    w[i] = white;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    p[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
    b6 = white * 0.115926;
  }
}

function makeNoise(c, kind = 'white', loop = true) {
  const src = c.createBufferSource();
  src.buffer = kind === 'pink' ? noisePink : noiseWhite;
  src.loop = loop;
  return src;
}

function woodTap(c, t, freq = 520, gain = 0.18, decay = 0.055) {
  // Short filtered noise transient + woody body resonance
  const n = makeNoise(c, 'white', false);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(freq * 1.9, t);
  bp.Q.value = 3.2;
  const ng = c.createGain();
  ng.gain.setValueAtTime(0.0001, t);
  ng.gain.linearRampToValueAtTime(gain * 0.85, t + 0.004);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + decay * 0.7);
  n.connect(bp).connect(ng).connect(master);
  n.start(t);
  n.stop(t + decay);

  const o = c.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(freq * 0.72, t + decay);
  const og = c.createGain();
  og.gain.setValueAtTime(0.0001, t);
  og.gain.linearRampToValueAtTime(gain, t + 0.003);
  og.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  o.connect(og).connect(master);
  o.start(t);
  o.stop(t + decay + 0.01);
}

function waterDrop(c, t, base = 540, gain = 0.16) {
  // Minnaert bubble physics: rapid upward chirp + faint surface ripple noise
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(base, t);
  o.frequency.exponentialRampToValueAtTime(base * 2.15, t + 0.052);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.007);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + 0.085);

  const n = makeNoise(c, 'white', false);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(2400, t);
  bp.Q.value = 2.4;
  const ng = c.createGain();
  ng.gain.setValueAtTime(0.0001, t);
  ng.gain.linearRampToValueAtTime(gain * 0.25, t + 0.012);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  n.connect(bp).connect(ng).connect(master);
  n.start(t);
  n.stop(t + 0.1);
}

function bambooKnock(c, t, scale = 1) {
  // Hollow bamboo shishi-odoshi knock on wet slate + splash
  woodTap(c, t, 275, 0.28 * scale, 0.11);
  woodTap(c, t + 0.008, 635, 0.14 * scale, 0.085);
  // Secondary soft bounce
  woodTap(c, t + 0.125, 290, 0.09 * scale, 0.07);
  // Water splash shimmer
  const n = makeNoise(c, 'white', false);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1650, t + 0.02);
  bp.frequency.exponentialRampToValueAtTime(920, t + 0.36);
  bp.Q.value = 1.6;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t + 0.015);
  g.gain.linearRampToValueAtTime(0.11 * scale, t + 0.055);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
  n.connect(bp).connect(g).connect(master);
  n.start(t + 0.01);
  n.stop(t + 0.4);
  waterDrop(c, t + 0.16, 610, 0.08 * scale);
}

function harborBump(c, t, scale = 1) {
  // Wooden hull nudging a wet timber piling + subtle rope/wood creak
  const thump = c.createOscillator();
  thump.type = 'triangle';
  thump.frequency.setValueAtTime(98, t);
  thump.frequency.exponentialRampToValueAtTime(48, t + 0.18);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 210;
  const tg = c.createGain();
  tg.gain.setValueAtTime(0.0001, t);
  tg.gain.linearRampToValueAtTime(0.32 * scale, t + 0.014);
  tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
  thump.connect(lp).connect(tg).connect(master);
  thump.start(t);
  thump.stop(t + 0.26);

  // Brief timber groan
  const creak = c.createOscillator();
  creak.type = 'sawtooth';
  creak.frequency.setValueAtTime(142, t + 0.05);
  creak.frequency.linearRampToValueAtTime(118, t + 0.34);
  const cbp = c.createBiquadFilter();
  cbp.type = 'bandpass';
  cbp.frequency.value = 360;
  cbp.Q.value = 6.5;
  const cg = c.createGain();
  cg.gain.setValueAtTime(0.0001, t + 0.04);
  cg.gain.linearRampToValueAtTime(0.065 * scale, t + 0.12);
  cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
  creak.connect(cbp).connect(cg).connect(master);
  creak.start(t + 0.04);
  creak.stop(t + 0.38);

  // Water slap
  const n = makeNoise(c, 'pink', false);
  const nbp = c.createBiquadFilter();
  nbp.type = 'bandpass';
  nbp.frequency.setValueAtTime(520, t);
  nbp.frequency.exponentialRampToValueAtTime(240, t + 0.45);
  nbp.Q.value = 1.1;
  const ng = c.createGain();
  ng.gain.setValueAtTime(0.0001, t);
  ng.gain.linearRampToValueAtTime(0.14 * scale, t + 0.06);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.46);
  n.connect(nbp).connect(ng).connect(master);
  n.start(t);
  n.stop(t + 0.48);
}

function pebbleWave(c, t, scale = 1) {
  // Receding surf wash + rolling shingle pebbles
  const n = makeNoise(c, 'pink', false);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(980, t);
  lp.frequency.exponentialRampToValueAtTime(260, t + 0.72);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.16 * scale, t + 0.12);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.74);
  n.connect(lp).connect(g).connect(master);
  n.start(t);
  n.stop(t + 0.76);

  // Granular wet pebbles clicking down the shore
  const count = 7;
  for (let i = 0; i < count; i++) {
    const dt = 0.08 + i * 0.055 + Math.random() * 0.03;
    const pn = makeNoise(c, 'white', false);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1600 + Math.random() * 1900;
    bp.Q.value = 5.5;
    const pg = c.createGain();
    const amp = (0.11 - i * 0.01) * scale;
    pg.gain.setValueAtTime(0.0001, t + dt);
    pg.gain.linearRampToValueAtTime(Math.max(0.02, amp), t + dt + 0.004);
    pg.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.032);
    pn.connect(bp).connect(pg).connect(master);
    pn.start(t + dt);
    pn.stop(t + dt + 0.04);
  }
}

function jadeConfirm(c, t) {
  // Warm wooden-jade double tap, earthy and understated
  woodTap(c, t, 460, 0.16, 0.055);
  [392, 523.25].forEach((hz, i) => {
    const start = t + i * 0.068;
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(hz, start);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, start);
    lp.frequency.exponentialRampToValueAtTime(420, start + 0.34);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(i ? 0.11 : 0.09, start + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.36);
    o.connect(lp).connect(g).connect(master);
    o.start(start);
    o.stop(start + 0.38);
  });
}

function woodLatch(c, t) {
  // Morning door-bolt slide & soft chime
  woodTap(c, t, 310, 0.18, 0.06);
  woodTap(c, t + 0.11, 420, 0.14, 0.05);
  const n = makeNoise(c, 'pink', false);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 680;
  bp.Q.value = 2.4;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t + 0.03);
  g.gain.linearRampToValueAtTime(0.07, t + 0.07);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  n.connect(bp).connect(g).connect(master);
  n.start(t + 0.02);
  n.stop(t + 0.18);
}

export function setVolume(v) {
  currentVol = Math.max(0, Math.min(1, Number(v) || 0));
  if (master && ctx) {
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(currentVol, t, 0.04);
  }
  if (!currentVol) stopAmbience();
}

export function sound(kind = 'click') {
  const c = ensure();
  if (!c) return;
  const t = c.currentTime;
  switch (kind) {
    case 'hover':
    case 'tick':
      woodTap(c, t, 610, 0.065, 0.032);
      break;
    case 'click':
    case 'wood':
      woodTap(c, t, 480, 0.17, 0.052);
      break;
    case 'cancel':
    case 'back':
      woodTap(c, t, 300, 0.14, 0.06);
      break;
    case 'yes':
      jadeConfirm(c, t);
      break;
    case 'water':
    case 'drop':
      waterDrop(c, t, 500 + Math.random() * 140, 0.16);
      break;
    case 'latch':
      woodLatch(c, t);
      break;
    case 'river':
      bambooKnock(c, t, 1);
      break;
    case 'port':
      harborBump(c, t, 1);
      break;
    case 'island':
      pebbleWave(c, t, 1);
      break;
    default:
      woodTap(c, t, 480, 0.14, 0.045);
  }
}

export function stopAmbience() {
  ambKind = 'none';
  if (ambTimer) {
    clearTimeout(ambTimer);
    ambTimer = null;
  }
  if (ambGroup && ctx) {
    const old = ambGroup;
    ambGroup = null;
    const t = ctx.currentTime;
    try {
      old.gain.gain.cancelScheduledValues(t);
      old.gain.gain.setTargetAtTime(0.0001, t, 0.18);
      setTimeout(() => {
        old.nodes.forEach((n) => {
          try {
            n.stop?.();
            n.disconnect?.();
          } catch {}
        });
        try {
          old.gain.disconnect();
        } catch {}
      }, 650);
    } catch {}
  }
}

export function setAmbience(kind = 'none') {
  if (!currentVol || kind === 'none') {
    stopAmbience();
    return;
  }
  if (ambKind === kind && ambGroup) return;
  stopAmbience();
  const c = ensure();
  if (!c) return;
  ambKind = kind;
  const t = c.currentTime;
  const groupGain = c.createGain();
  groupGain.gain.setValueAtTime(0.0001, t);
  groupGain.connect(master);

  const nodes = [];
  const src = makeNoise(c, 'pink', true);
  nodes.push(src);

  const filter = c.createBiquadFilter();
  const lfo = c.createOscillator();
  const lfoGain = c.createGain();
  nodes.push(filter, lfo, lfoGain);

  let level = 0.065;
  if (kind === 'river') {
    filter.type = 'bandpass';
    filter.frequency.value = 780;
    filter.Q.value = 0.85;
    lfo.frequency.value = 0.22;
    lfoGain.gain.value = 180;
    level = 0.08;
  } else if (kind === 'port') {
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    filter.Q.value = 1.2;
    lfo.frequency.value = 0.19;
    lfoGain.gain.value = 90;
    level = 0.095;
  } else if (kind === 'island') {
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.7;
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 260;
    level = 0.1;
  } else if (kind === 'water') {
    filter.type = 'bandpass';
    filter.frequency.value = 460;
    filter.Q.value = 1.3;
    lfo.frequency.value = 0.16;
    lfoGain.gain.value = 70;
    level = 0.05;
  } else {
    // Soft mountain wind / dawn hush
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 1.6;
    lfo.frequency.value = 0.12;
    lfoGain.gain.value = 95;
    level = 0.045;
  }

  lfo.connect(lfoGain).connect(filter.frequency);
  src.connect(filter).connect(groupGain);
  groupGain.gain.linearRampToValueAtTime(level, t + 0.55);
  src.start(t);
  lfo.start(t);

  ambGroup = { gain: groupGain, nodes };

  // Schedule organic periodic accent sounds for the three signature waters
  const scheduleAccent = () => {
    if (ambKind !== kind || !currentVol || !ctx) return;
    const delay =
      kind === 'river'
        ? 3600 + Math.random() * 2400
        : kind === 'port'
          ? 4200 + Math.random() * 2600
          : kind === 'island'
            ? 4600 + Math.random() * 2400
            : 0;
    if (!delay) return;
    ambTimer = setTimeout(() => {
      if (ambKind !== kind || !currentVol || !ctx) return;
      const now = ctx.currentTime;
      if (kind === 'river') bambooKnock(ctx, now, 0.55);
      else if (kind === 'port') harborBump(ctx, now, 0.52);
      else if (kind === 'island') pebbleWave(ctx, now, 0.55);
      scheduleAccent();
    }, delay);
  };
  scheduleAccent();
}
