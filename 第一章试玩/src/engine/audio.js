// Pure Web Audio procedural synthesizer for Chapter 1 RPG (Wave 2).
// Features 10-scene ambient beds, sparse pentatonic guqin/xiao melodic phrases,
// dynamic Boss battle taiko pulse, and Combat 2.0 + RPG SFX — zero external audio fetches.

import {resolveAssetUrl} from './assets.js';
const PENTATONIC_HZ = [293.66, 329.63, 392.0, 440.0, 493.88, 587.33, 659.25, 783.99]; // D4 E4 G4 A4 B4 D5 E5 G5
const BOSS_OSTINATO_HZ = [110.0, 130.81, 146.83, 164.81, 146.83, 130.81]; // A2 C3 D3 E3

export function createAudioEngine() {
  let ctx = null;
  let noiseBuf = null;
  let masterGain = null;
  let sfxGain = null;
  let ambGain = null;
  let musicGain = null;
  let bedSource = null;
  let bedFilter = null;
  let bedLfo = null;
  let bedLfoGain = null;

  let enabled = true;
  let volume = 0.7;
  let focused = true;
  let closed = false;
  let currentScene = 'courtyard';
  let musicMode = 'explore'; // 'explore' | 'combat' | 'boss' | 'boss2'
  let musicTimer = null;
  let bossStep = 0;
  let guqinIndex = 0;
  const lastPlayed = new Map();

  function syncMasterGain() {
    if (!ctx || !masterGain) return;
    const target = enabled && focused ? Math.max(0, Math.min(1, volume)) * 0.66 : 0;
    masterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.03);
  }

  function buildNoiseBuffer(audioCtx) {
    const length = audioCtx.sampleRate * 2;
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.06 * white) / 1.06;
      data[i] = white * 0.55 + last * 0.85;
    }
    return buffer;
  }

  function applyAmbientProfile(sceneId) {
    if (!ctx || !bedFilter || !ambGain || !bedLfo || !bedLfoGain) return;
    const now = ctx.currentTime;
    const profiles = {
      courtyard: { freq: 340, q: 1.4, gain: 0.052, lfoHz: 0.16, lfoDepth: 90 },
      'academy-hall': { freq: 270, q: 1.7, gain: 0.038, lfoHz: 0.12, lfoDepth: 55 },
      'family-hall': { freq: 240, q: 1.8, gain: 0.032, lfoHz: 0.11, lfoDepth: 45 },
      'south-street': { freq: 520, q: 0.85, gain: 0.058, lfoHz: 0.34, lfoDepth: 110 },
      'tea-house': { freq: 310, q: 1.5, gain: 0.044, lfoHz: 0.22, lfoDepth: 70 },
      'craft-lane': { freq: 480, q: 0.95, gain: 0.062, lfoHz: 0.42, lfoDepth: 120 },
      'herb-slope': { freq: 680, q: 1.8, gain: 0.068, lfoHz: 0.24, lfoDepth: 185 },
      'medicinal-valley': { freq: 580, q: 1.9, gain: 0.062, lfoHz: 0.22, lfoDepth: 155 },
      'bamboo-woods': { freq: 920, q: 2.1, gain: 0.066, lfoHz: 0.29, lfoDepth: 240 },
      'cliff-pavilion': { freq: 1080, q: 2.3, gain: 0.072, lfoHz: 0.31, lfoDepth: 290 },
      'old-shrine': { freq: 390, q: 2.0, gain: 0.056, lfoHz: 0.14, lfoDepth: 120 },
      'moon-bridge': { freq: 440, q: 1.3, gain: 0.066, lfoHz: 0.26, lfoDepth: 150 },
      'mist-cave': { freq: 260, q: 2.8, gain: 0.072, lfoHz: 0.19, lfoDepth: 95 },
      'hidden-grotto': { freq: 540, q: 3.1, gain: 0.064, lfoHz: 0.15, lfoDepth: 165 },
      'river-pier': { freq: 420, q: 1.1, gain: 0.076, lfoHz: 0.28, lfoDepth: 160 },
      'ferry-deck': { freq: 460, q: 1.0, gain: 0.082, lfoHz: 0.32, lfoDepth: 175 },
    };
    const p = profiles[sceneId] || profiles.courtyard;
    bedFilter.frequency.setTargetAtTime(p.freq, now, 0.35);
    bedFilter.Q.setTargetAtTime(p.q, now, 0.35);
    ambGain.gain.setTargetAtTime(p.gain, now, 0.35);
    bedLfo.frequency.setTargetAtTime(p.lfoHz, now, 0.35);
    bedLfoGain.gain.setTargetAtTime(p.lfoDepth, now, 0.35);
  }

  let riverTrack, riverGain;
  function syncRiver() {
    if (!riverGain) return;
    const level = musicMode === 'explore' && ['courtyard','south-street','family-hall','river-pier','ferry-deck'].includes(currentScene)
      ? 0.82 : 0;
    riverGain.gain.setTargetAtTime(level, ctx.currentTime, 0.45);
  }

  async function startRiverTrack() {
    // The production asset is embedded by the single-file build. Use the game's
    // audio graph so mute, backgrounding, battle transitions and volume stay unified.
    const context = ctx;
    try {
      const response = await fetch(resolveAssetUrl('assets/sound/tide.mp3'));
      if (!response.ok) return;
      const decoded = await context.decodeAudioData(await response.arrayBuffer());
      if (closed || context !== ctx) return;
      riverGain = ctx.createGain();
      riverGain.gain.value = 0;
      riverTrack = ctx.createBufferSource();
      riverTrack.buffer = decoded;
      riverTrack.loop = true;
      riverTrack.connect(riverGain).connect(musicGain);
      syncRiver();
      riverTrack.start();
    } catch { /* No decoder available: keep the existing acoustic ambience. */ }
  }

  function playField(event) {
    if(!ensureContext() || throttle('field-'+event,0.11))return;
    const t=ctx.currentTime+.006;
    if(event==='bell'){
      chime(t,1080,0.105,1.12);chime(t+.033,1612,.05,.75);
    }else if(event==='water'){
      air(t,340,4200,.32,.74,.11,.7);air(t+.22,2100,410,.27,1.32,.1,.88);
    }else if(event==='sip'){
      air(t+.19,880,2130,.05,.39,.08,1.1);
      tone(t+.45,310,147,.075,.15,.03);
      chime(t+.9,1187,.04,.32);
    }else if(event==='wind'){
      air(t,198,1230,.12,1.75,.77,1.55);air(t+.49,1270,210,.12,1.72,.44,1);
    }else if(event==='jar'){
      [1780,2375,942].forEach((v,i)=>chime(t+i*.077,v,.065,.22));
      air(t,5500,600,.29,.41,.01,.7);
    }else{
      tone(t,355,125,.17,.16,.004,'sine');
      air(t,1420,382,.15,.22,.001,1.1);
    }
  }

  function scheduleMusicLoop() {
    if (musicTimer) {
      clearTimeout(musicTimer);
      musicTimer = null;
    }
    if (closed || !ctx || !musicGain) return;

    const tick = () => {
      if (closed || !ctx || !musicGain) return;
      if (!enabled || !focused || ctx.state !== 'running') {
        musicTimer = setTimeout(tick, 1200);
        return;
      }
      const t = ctx.currentTime + 0.02;
      if (musicMode === 'boss' || musicMode === 'boss2') {
        const fast = musicMode === 'boss2';
        const beatMs = fast ? 310 : 410;
        const beat = bossStep % 8;
        // Deep frame drum / taiko pulse
        if (beat === 0 || beat === 3 || beat === 6 || (fast && beat === 4)) {
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(beat === 0 ? 115 : 92, t);
          osc.frequency.exponentialRampToValueAtTime(42, t + 0.18);
          env.gain.setValueAtTime(0.0001, t);
          env.gain.linearRampToValueAtTime(beat === 0 ? 0.16 : 0.11, t + 0.008);
          env.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
          osc.connect(env).connect(musicGain);
          osc.start(t);
          osc.stop(t + 0.24);
        }
        // Tense low plucked bass ostinato
        if (beat % 2 === 0) {
          const hz = BOSS_OSTINATO_HZ[(bossStep >> 1) % BOSS_OSTINATO_HZ.length] * (fast ? 1.122 : 1);
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(hz, t);
          env.gain.setValueAtTime(0.0001, t);
          env.gain.linearRampToValueAtTime(0.065, t + 0.01);
          env.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
          osc.connect(env).connect(musicGain);
          osc.start(t);
          osc.stop(t + 0.36);
        }
        bossStep += 1;
        musicTimer = setTimeout(tick, beatMs);
        return;
      }

      if (musicMode === 'explore' && riverTrack && ['courtyard','family-hall','south-street','river-pier','ferry-deck'].includes(currentScene)) {
        musicTimer = setTimeout(tick, 1900);
        return;
      }
      if (musicMode === 'explore') {
        // Serene sparse pentatonic guqin pluck (1-2 notes every 3.4-5.8s)
        const base = PENTATONIC_HZ[guqinIndex % PENTATONIC_HZ.length];
        guqinIndex = (guqinIndex + (Math.random() < 0.5 ? 2 : 3)) % PENTATONIC_HZ.length;
        playGuqinNote(t, base, 0.042, 1.9);
        if (Math.random() < 0.42) {
          const fifth = PENTATONIC_HZ[(guqinIndex + 1) % PENTATONIC_HZ.length];
          playGuqinNote(t + 0.55, fifth, 0.028, 1.5);
        }
        // Tea-house bright plucked pipa arpeggio accents
        if (currentScene === 'tea-house' && Math.random() < 0.55) {
          const p1 = PENTATONIC_HZ[(guqinIndex + 2) % PENTATONIC_HZ.length] * 1.5;
          playGuqinNote(t + 0.26, p1, 0.032, 0.65);
          playGuqinNote(t + 0.44, p1 * 1.122, 0.026, 0.72);
        }
        // Hidden Grotto crystalline mineral chimes
        if (currentScene === 'hidden-grotto' && Math.random() < 0.55) {
          chime(t + 0.35, base * 3, 0.024, 1.4);
        }
        // Occasional hushed xiao flute breath note in mountain/valley/bridge/shrine/river/academy scenes
        if (['bamboo-woods', 'medicinal-valley', 'moon-bridge', 'cliff-pavilion', 'old-shrine', 'river-pier', 'ferry-deck', 'courtyard', 'academy-hall'].includes(currentScene) && Math.random() < 0.38) {
          playXiaoBreath(t + 0.85, base * 2, 0.02, 2.3);
        }
        musicTimer = setTimeout(tick, 3400 + Math.round(Math.random() * 2400));
        return;
      }

      // Standard combat stays crisp & focused on SFX
      musicTimer = setTimeout(tick, 1400);
    };

    musicTimer = setTimeout(tick, 900);
  }

  function playGuqinNote(start, hz, peak, dur) {
    if (!ctx || !musicGain) return;
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    overtone.type = 'sine';
    osc.frequency.setValueAtTime(hz * 1.004, start);
    osc.frequency.exponentialRampToValueAtTime(hz, start + 0.08);
    overtone.frequency.setValueAtTime(hz * 2, start);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peak, start + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(env);
    overtone.connect(env);
    env.connect(musicGain);
    osc.start(start);
    overtone.start(start);
    osc.stop(start + dur + 0.02);
    overtone.stop(start + dur + 0.02);
  }

  function playXiaoBreath(start, hz, peak, dur) {
    if (!ctx || !musicGain) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hz * 0.992, start);
    osc.frequency.linearRampToValueAtTime(hz, start + 0.25);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peak, start + 0.38);
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(env).connect(musicGain);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  function ensureContext() {
    if (closed || !enabled) return false;
    if (!ctx && navigator.userActivation?.hasBeenActive === false) return false;
    try {
      if (!ctx) {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return false;
        ctx = new AudioCtor();
        noiseBuf = buildNoiseBuffer(ctx);

        masterGain = ctx.createGain();
        masterGain.gain.value = 0;
        masterGain.connect(ctx.destination);

        sfxGain = ctx.createGain();
        sfxGain.gain.value = 0.9;
        sfxGain.connect(masterGain);

        ambGain = ctx.createGain();
        ambGain.gain.value = 0.05;
        ambGain.connect(masterGain);

        musicGain = ctx.createGain();
        musicGain.gain.value = 0.65;
        musicGain.connect(masterGain);
        startRiverTrack();

        bedSource = ctx.createBufferSource();
        bedSource.buffer = noiseBuf;
        bedSource.loop = true;

        bedFilter = ctx.createBiquadFilter();
        bedFilter.type = 'bandpass';
        bedFilter.frequency.value = 360;
        bedFilter.Q.value = 1.3;

        bedLfo = ctx.createOscillator();
        bedLfo.type = 'sine';
        bedLfo.frequency.value = 0.2;
        bedLfoGain = ctx.createGain();
        bedLfoGain.gain.value = 110;
        bedLfo.connect(bedLfoGain).connect(bedFilter.frequency);

        bedSource.connect(bedFilter).connect(ambGain);
        bedSource.start();
        bedLfo.start();
        applyAmbientProfile(currentScene);
        scheduleMusicLoop();
      }
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
        ctx.resume().catch(() => {});
      }
      syncMasterGain();
      return true;
    } catch {
      return false;
    }
  }

  function throttle(key, minGap) {
    if (!ctx) return true;
    const now = ctx.currentTime;
    const prev = lastPlayed.get(key) ?? -Infinity;
    if (now - prev < minGap) return true;
    lastPlayed.set(key, now);
    return false;
  }

  function tone(start, fromHz, toHz, peak, dur, attack = 0.006, type = 'sine') {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, fromHz), start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, toHz), start + dur);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peak, start + Math.min(attack, dur * 0.6));
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(env).connect(sfxGain);
    osc.start(start);
    osc.stop(start + dur + 0.01);
  }

  function air(start, fromHz, toHz, peak, dur, attack = 0.01, q = 1.4) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(40, fromHz), start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, toHz), start + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peak, start + Math.min(attack, dur * 0.6));
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter).connect(env).connect(sfxGain);
    src.start(start, Math.random() * Math.max(0.05, 1.8 - dur));
    src.stop(start + dur + 0.01);
  }

  function chime(start, hz, peak = 0.09, dur = 0.85) {
    tone(start, hz * 1.003, hz, peak, dur, 0.006, 'sine');
    tone(start, hz * 2, hz * 2, peak * 0.36, dur * 0.55, 0.004, 'sine');
    tone(start, hz * 3.02, hz * 3.01, peak * 0.16, dur * 0.3, 0.003, 'triangle');
  }

  function unlock() {
    ensureContext();
  }

  function setSettings(next = {}) {
    if (typeof next.sound === 'boolean') enabled = next.sound;
    if (typeof next.volume === 'number' && Number.isFinite(next.volume)) {
      volume = Math.max(0, Math.min(1, next.volume));
    }
    if (enabled) ensureContext();
    syncMasterGain();
  }

  function setFocused(isFocused) {
    focused = !!isFocused;
    syncMasterGain();
  }

  function setScene(sceneId) {
    currentScene = sceneId || 'courtyard';
    syncRiver();
    if(currentScene==='south-street')playField('wind');
    if(currentScene==='river-pier')playField('water');
    applyAmbientProfile(currentScene);
  }

  function setMusicMode(nextMode) {
    const valid = ['explore', 'combat', 'boss', 'boss2'].includes(nextMode) ? nextMode : 'explore';
    if (valid === musicMode) return;
    musicMode = valid;
    syncRiver();
    bossStep = 0;
    if (ctx) scheduleMusicLoop();
  }

  function playUiClick() {
    if (!ensureContext() || throttle('ui_click', 0.06)) return;
    const t = ctx.currentTime + 0.004;
    tone(t, 560, 340, 0.11, 0.065, 0.003, 'triangle');
    air(t, 1650, 780, 0.075, 0.05, 0.003, 2.2);
  }

  function playPortal() {
    if (!ensureContext() || throttle('portal', 0.25)) return;
    const t = ctx.currentTime + 0.005;
    air(t, 540, 1420, 0.12, 0.24, 0.05, 1.5);
    chime(t + 0.03, 523.25, 0.06, 0.45);
  }

  function playFootstep(surface = 'stone') {
    if (!ensureContext() || throttle('step', 0.16)) return;
    const t = ctx.currentTime + 0.004;
    const jitter = 0.92 + Math.random() * 0.16;
    if (surface === 'wood') {
      tone(t, 185 * jitter, 98 * jitter, 0.075, 0.085, 0.004, 'triangle');
      air(t, 760 * jitter, 380, 0.05, 0.075, 0.006, 1.6);
    } else if (surface === 'earth') {
      tone(t, 118 * jitter, 68 * jitter, 0.05, 0.095, 0.008, 'sine');
      air(t, 1180 * jitter, 520, 0.072, 0.1, 0.012, 1.1);
    } else {
      tone(t, 165 * jitter, 88 * jitter, 0.062, 0.08, 0.004, 'triangle');
      air(t, 1020 * jitter, 460, 0.07, 0.09, 0.008, 1.8);
    }
  }

  function playDash() {
    if (!ensureContext() || throttle('dash', 0.14)) return;
    const t = ctx.currentTime + 0.003;
    air(t, 920, 3200, 0.22, 0.18, 0.012, 1.8);
    tone(t, 640, 1180, 0.075, 0.14, 0.006, 'sine');
  }

  function playArtCast(artId, owner = 'player') {
    if (!ensureContext() || throttle(`cast_${owner}`, 0.08)) return;
    const t = ctx.currentTime + 0.004;
    const pitch = owner === 'player' ? 1 : 0.72;
    switch (artId) {
      case 'sword':
        air(t, 2800 * pitch, 480 * pitch, 0.24, 0.34, 0.03, 1.8);
        chime(t, 1175 * pitch, 0.075, 0.38);
        break;
      case 'spear':
        air(t, 3600 * pitch, 620 * pitch, 0.27, 0.24, 0.015, 2.5);
        tone(t, 920 * pitch, 260 * pitch, 0.13, 0.2, 0.006, 'sawtooth');
        break;
      case 'saber':
        air(t, 1500 * pitch, 240 * pitch, 0.3, 0.42, 0.035, 1.1);
        tone(t, 340 * pitch, 110 * pitch, 0.18, 0.36, 0.012, 'sawtooth');
        break;
      case 'metal':
        chime(t, 1760 * pitch, 0.11, 0.32);
        tone(t, 2400 * pitch, 1280 * pitch, 0.09, 0.18, 0.003, 'triangle');
        break;
      case 'wood':
        air(t, 1950 * pitch, 640 * pitch, 0.22, 0.32, 0.02, 2.1);
        tone(t + 0.02, 420 * pitch, 680 * pitch, 0.09, 0.22, 0.015, 'triangle');
        break;
      case 'water':
        air(t, 760 * pitch, 2200 * pitch, 0.2, 0.28, 0.03, 2.8);
        tone(t, 640 * pitch, 880 * pitch, 0.07, 0.24, 0.02, 'sine');
        break;
      case 'fire':
        air(t, 980 * pitch, 220 * pitch, 0.3, 0.44, 0.04, 0.9);
        tone(t, 260 * pitch, 95 * pitch, 0.16, 0.38, 0.02, 'sawtooth');
        break;
      case 'earth':
        tone(t, 150 * pitch, 54 * pitch, 0.24, 0.36, 0.008, 'triangle');
        air(t, 620 * pitch, 190 * pitch, 0.24, 0.32, 0.012, 1.2);
        break;
      default:
        air(t, 2000 * pitch, 380 * pitch, 0.24, 0.32, 0.03, 1.5);
        tone(t, 440 * pitch, 180 * pitch, 0.12, 0.26, 0.008, 'sawtooth');
        break;
    }
  }

  function playTelegraph(kind = 'line') {
    if (!ensureContext() || throttle('telegraph', 0.2)) return;
    const t = ctx.currentTime + 0.004;
    if (kind === 'safe-ring') {
      tone(t, 128, 220, 0.15, 0.85, 0.35, 'sawtooth');
      chime(t + 0.06, 440, 0.08, 0.65);
    } else if (kind === 'fan') {
      tone(t, 210, 310, 0.11, 0.55, 0.22, 'sawtooth');
      air(t, 620, 2600, 0.13, 0.58, 0.32, 2.0);
    } else {
      tone(t, 168, 228, 0.12, 0.65, 0.3, 'triangle');
      air(t, 440, 2150, 0.13, 0.64, 0.38, 1.8);
    }
  }

  function playHit(isPlayerTarget = false) {
    if (!ensureContext() || throttle('hit', 0.06)) return;
    const t = ctx.currentTime + 0.004;
    tone(t, isPlayerTarget ? 170 : 300, 62, 0.24, 0.24, 0.005, 'triangle');
    air(t, isPlayerTarget ? 1400 : 2800, 300, 0.23, 0.18, 0.005, 1.4);
    if (!isPlayerTarget) chime(t + 0.008, 988, 0.06, 0.28);
  }

  function playShieldBreak() {
    if (!ensureContext() || throttle('shield_break', 0.15)) return;
    const t = ctx.currentTime + 0.004;
    air(t, 4200, 680, 0.32, 0.34, 0.004, 1.2);
    chime(t, 1318.5, 0.12, 0.5);
    chime(t + 0.05, 1760, 0.09, 0.45);
    tone(t, 240, 68, 0.22, 0.32, 0.005, 'sawtooth');
  }

  function playCombo() {
    if (!ensureContext() || throttle('combo', 0.14)) return;
    const t = ctx.currentTime + 0.004;
    [587.33, 880, 1174.66].forEach((hz, i) => chime(t + i * 0.055, hz, 0.09, 0.5));
  }

  function playTalisman(def = 'ward_talisman') {
    if (!ensureContext() || throttle('talisman', 0.15)) return;
    const t = ctx.currentTime + 0.004;
    if (def === 'thunder_talisman') {
      air(t, 5200, 260, 0.34, 0.44, 0.003, 0.8);
      tone(t, 1480, 110, 0.2, 0.36, 0.003, 'sawtooth');
      tone(t + 0.06, 160, 44, 0.24, 0.4, 0.008, 'triangle');
    } else {
      chime(t, 523.25, 0.11, 0.72);
      chime(t + 0.07, 783.99, 0.09, 0.65);
    }
  }

  function playBossPhase2() {
    if (!ensureContext() || throttle('boss_p2', 0.4)) return;
    const t = ctx.currentTime + 0.005;
    tone(t, 130, 48, 0.3, 0.85, 0.03, 'sawtooth');
    air(t, 820, 2600, 0.26, 0.78, 0.12, 1.1);
    chime(t + 0.12, 293.66, 0.12, 1.1);
  }

  function playWardBlock() {
    if (!ensureContext() || throttle('ward', 0.12)) return;
    const t = ctx.currentTime + 0.004;
    chime(t, 659.25, 0.11, 0.6);
    chime(t + 0.04, 987.77, 0.08, 0.5);
  }

  function playStagger() {
    if (!ensureContext() || throttle('stagger', 0.15)) return;
    const t = ctx.currentTime + 0.004;
    air(t, 1600, 480, 0.18, 0.26, 0.015, 2.2);
    tone(t, 510, 310, 0.1, 0.25, 0.008, 'triangle');
  }

  function playAoeBlast() {
    if (!ensureContext() || throttle('aoe', 0.14)) return;
    const t = ctx.currentTime + 0.004;
    tone(t, 190, 42, 0.28, 0.45, 0.006, 'sawtooth');
    air(t, 1200, 180, 0.32, 0.48, 0.012, 0.85);
  }

  function playDodge() {
    if (!ensureContext() || throttle('dodge', 0.18)) return;
    const t = ctx.currentTime + 0.004;
    air(t, 1400, 3200, 0.11, 0.18, 0.02, 2.4);
  }

  function playPerfectDodge() {
    if (!ensureContext() || throttle('perfect_dodge', 0.18)) return;
    const t = ctx.currentTime + 0.003;
    air(t, 1800, 4600, 0.18, 0.22, 0.01, 2.8);
    chime(t, 1046.5, 0.11, 0.55);
    chime(t + 0.05, 1567.98, 0.09, 0.62);
  }

  function playForgeHammer() {
    if (!ensureContext() || throttle('forge_hammer', 0.2)) return;
    const t = ctx.currentTime + 0.004;
    chime(t, 880, 0.14, 0.72);
    chime(t + 0.01, 1318.5, 0.09, 0.48);
    tone(t, 260, 82, 0.2, 0.18, 0.003, 'triangle');
    air(t + 0.04, 3200, 900, 0.11, 0.26, 0.02, 1.3);
  }

  function playDebateMove(win = true) {
    if (!ensureContext() || throttle('debate_move', 0.14)) return;
    const t = ctx.currentTime + 0.004;
    // Crisp folding-fan snap + resonance
    air(t, 2400, 720, 0.14, 0.09, 0.003, 2.2);
    if (win) {
      chime(t + 0.04, 587.33, 0.09, 0.48);
      chime(t + 0.1, 880, 0.08, 0.52);
    } else {
      tone(t + 0.04, 320, 210, 0.11, 0.24, 0.005, 'triangle');
    }
  }

  function playBountyClaim() {
    if (!ensureContext() || throttle('bounty_claim', 0.22)) return;
    const t = ctx.currentTime + 0.004;
    [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => chime(t + i * 0.065, hz, 0.09, 0.58));
  }

  function playCounterStance() {
    if (!ensureContext() || throttle('counter_stance', 0.22)) return;
    const t = ctx.currentTime + 0.004;
    chime(t, 1174.66, 0.1, 0.55);
    tone(t, 640, 920, 0.08, 0.22, 0.01, 'sine');
  }

  function playGauntletGong() {
    if (!ensureContext() || throttle('gauntlet_gong', 0.35)) return;
    const t = ctx.currentTime + 0.004;
    tone(t, 146.83, 110, 0.28, 1.15, 0.01, 'triangle');
    chime(t, 293.66, 0.14, 1.25);
    chime(t + 0.04, 440, 0.1, 0.95);
    air(t, 920, 260, 0.16, 0.65, 0.02, 1.0);
  }

  function playHeartMethod() {
    if (!ensureContext() || throttle('heart_method', 0.25)) return;
    const t = ctx.currentTime + 0.004;
    [392, 587.33, 783.99].forEach((hz, i) => chime(t + i * 0.08, hz, 0.09, 0.85));
  }

  // Pentatonic Guqin tones (宫 C4, 商 D4, 角 E4, 徵 G4, 羽 A4) for Moon Bridge resonance puzzle
  const ZITHER_HZ = [261.63, 293.66, 329.63, 392.0, 440.0];
  function playZitherNote(noteIndex = 0) {
    if (!ensureContext() || throttle(`zither_${noteIndex}`, 0.06)) return;
    const t = ctx.currentTime + 0.003;
    const hz = ZITHER_HZ[Math.max(0, Math.min(4, Math.floor(noteIndex)))] || 261.63;
    tone(t, hz * 1.006, hz, 0.16, 1.35, 0.006, 'triangle');
    tone(t, hz * 2, hz * 2, 0.065, 0.85, 0.004, 'sine');
    tone(t, hz * 3, hz * 2.99, 0.025, 0.42, 0.003, 'sine');
    air(t, hz * 3.5, hz * 1.2, 0.045, 0.06, 0.002, 2.8);
  }

  function playCompanionAssist(companionId = 'rival') {
    if (!ensureContext() || throttle('companion_assist', 0.25)) return;
    const t = ctx.currentTime + 0.004;
    if (companionId === 'rival') {
      air(t, 3200, 520, 0.28, 0.36, 0.015, 2.0);
      [587.33, 880, 1174.66].forEach((hz, i) => chime(t + i * 0.05, hz, 0.11, 0.65));
    } else if (companionId === 'shrineGuard') {
      tone(t, 165, 110, 0.24, 0.9, 0.01, 'triangle');
      chime(t, 440, 0.14, 1.0);
      chime(t + 0.07, 659.25, 0.1, 0.85);
    } else {
      [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => chime(t + i * 0.06, hz, 0.09, 0.72));
      air(t, 640, 2100, 0.12, 0.45, 0.08, 2.4);
    }
  }

  function playShadowBlink() {
    if (!ensureContext() || throttle('shadow_blink', 0.14)) return;
    const t = ctx.currentTime + 0.003;
    air(t, 480, 3400, 0.22, 0.16, 0.04, 2.2);
    tone(t + 0.04, 720, 220, 0.12, 0.14, 0.004, 'sawtooth');
  }

  function playDayChime() {
    if (!ensureContext() || throttle('day_chime', 0.45)) return;
    const t = ctx.currentTime + 0.005;
    tone(t, 196, 146.83, 0.18, 1.4, 0.02, 'sine');
    chime(t, 293.66, 0.11, 1.35);
    chime(t + 0.16, 440, 0.09, 1.1);
    chime(t + 0.34, 587.33, 0.08, 1.0);
  }

  function playSealUnlock() {
    if (!ensureContext() || throttle('seal_unlock', 0.3)) return;
    const t = ctx.currentTime + 0.004;
    [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => chime(t + i * 0.075, hz, 0.1, 0.85));
  }

  function playLearn() {
    if (!ensureContext() || throttle('learn', 0.3)) return;
    const t = ctx.currentTime + 0.005;
    [440, 659.25, 880].forEach((hz, i) => chime(t + i * 0.09, hz, 0.11, 0.9));
    air(t, 520, 2400, 0.09, 0.55, 0.16, 1.5);
  }

  function playBreakthrough(success = true) {
    if (!ensureContext() || throttle('breakthrough', 0.3)) return;
    const t = ctx.currentTime + 0.005;
    if (success) {
      [293.66, 440, 587.33, 880].forEach((hz, i) => chime(t + i * 0.11, hz, 0.12, 1.1));
      air(t, 420, 2600, 0.14, 0.72, 0.2, 1.4);
    } else {
      tone(t, 220, 110, 0.18, 0.45, 0.01, 'triangle');
    }
  }

  function playCraft(grade = 'mid') {
    if (!ensureContext() || throttle('craft', 0.2)) return;
    const t = ctx.currentTime + 0.004;
    if (grade === 'high' || grade === '上品') {
      [587.33, 783.99, 1174.66].forEach((hz, i) => chime(t + i * 0.08, hz, 0.1, 0.7));
    } else {
      chime(t, 587.33, 0.08, 0.55);
    }
  }

  function playLantern() {
    if (!ensureContext() || throttle('lantern', 0.15)) return;
    const t = ctx.currentTime + 0.004;
    chime(t, 659.25, 0.1, 0.8);
    air(t, 800, 1900, 0.09, 0.22, 0.03, 2.0);
  }

  function playCombatEnd(win) {
    if (!ensureContext() || throttle('combat_end', 0.35)) return;
    const t = ctx.currentTime + 0.005;
    if (win) {
      [392, 493.88, 587.33, 783.99].forEach((hz, i) => chime(t + i * 0.12, hz, 0.11, 0.85));
    } else {
      chime(t, 329.63, 0.1, 0.7);
      chime(t + 0.22, 220, 0.11, 0.8);
    }
  }

  function destroy() {
    if (closed) return;
    closed = true;
    if (musicTimer) {
      clearTimeout(musicTimer);
      musicTimer = null;
    }
    try {
      riverTrack?.stop();
      bedSource?.stop();
      bedLfo?.stop();
      ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    ctx = null;
    noiseBuf = null;
    masterGain = null;
    sfxGain = null;
    ambGain = null;
    musicGain = null;
    bedSource = null;
    bedFilter = null;
    bedLfo = null;
    bedLfoGain = null;
  }

  return {
    unlock,
    setSettings,
    setFocused,
    setScene,
    setMusicMode,
    playUiClick,
    playField,
    playPortal,
    playFootstep,
    playDash,
    playArtCast,
    playTelegraph,
    playHit,
    playShieldBreak,
    playCombo,
    playTalisman,
    playBossPhase2,
    playWardBlock,
    playStagger,
    playAoeBlast,
    playDodge,
    playPerfectDodge,
    playForgeHammer,
    playDebateMove,
    playBountyClaim,
    playCounterStance,
    playGauntletGong,
    playHeartMethod,
    playZitherNote,
    playCompanionAssist,
    playShadowBlink,
    playDayChime,
    playSealUnlock,
    playLearn,
    playBreakthrough,
    playCraft,
    playLantern,
    playCombatEnd,
    destroy,
  };
}
