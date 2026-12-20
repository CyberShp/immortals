/* 山村面铺 · 声场。首次操作后才建立声道，不读资源，也不要求联网。 */
(() => {
  'use strict';
  const range = (a, b) => a + Math.random() * (b - a);
  const unit = (x) => Math.min(1, Math.max(0, Number(x) || 0));
  let ac,
    noise,
    master,
    air,
    water,
    hearth,
    calls,
    enabled = true;
  let nextMix = 0,
    nextBird = 0,
    nextPop = 0,
    nextSplash = 0,
    lastStep = -1,
    lastChime = -1;
  let hidden = document.hidden;

  function bus(dest, pan = 0) {
    const node = ac.createGain();
    node.gain.value = 0;
    if (pan && ac.createStereoPanner) {
      const stereo = ac.createStereoPanner();
      stereo.pan.value = pan;
      node.connect(stereo).connect(dest);
    } else node.connect(dest);
    return node;
  }

  // Different slices of one noise buffer form wind, water, embers and shoe friction.
  function texture(
    dest,
    center,
    q,
    level,
    time,
    duration,
    attack = 0.004,
    pan = 0,
  ) {
    const src = ac.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    src.playbackRate.value = range(0.91, 1.09);
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = center;
    filter.Q.value = q;
    const out = bus(dest, pan);
    src.connect(filter).connect(out);
    if (duration) envelope(out, level, time, duration, attack);
    else out.gain.value = level;
    src.start(time, range(0, noise.duration));
    if (duration) src.stop(time + duration + 0.012);
  }

  function envelope(node, level, time, duration, attack) {
    node.gain.setValueAtTime(0, time);
    node.gain.linearRampToValueAtTime(level, time + attack);
    node.gain.exponentialRampToValueAtTime(0.00001, time + duration);
  }

  function partial(dest, from, to, level, time, duration, attack = 0.003) {
    const osc = ac.createOscillator(),
      volume = bus(dest);
    osc.frequency.setValueAtTime(from, time);
    osc.frequency.exponentialRampToValueAtTime(to, time + duration * 0.52);
    envelope(volume, level, time, duration, attack);
    osc.connect(volume);
    osc.start(time);
    osc.stop(time + duration + 0.012);
  }

  function unlock() {
    if (!enabled || hidden) return;
    if (!ac) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      try {
        ac = new Audio();
      } catch {
        return;
      }
      noise = ac.createBuffer(
        1,
        Math.round(ac.sampleRate * 4.67),
        ac.sampleRate,
      );
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = range(-1, 1);
      master = bus(ac.destination);
      water = bus(master, -0.32);
      hearth = bus(master, 0.36);
      air = bus(master);
      calls = bus(master);
      const t = ac.currentTime;
      texture(air, 340, 0.8, 0.046, t, 0, 0, -0.56);
      texture(air, 820, 1.1, 0.015, t, 0, 0, 0.47);
      texture(water, 280, 0.53, 0.105, t);
      texture(water, 980, 1.15, 0.051, t);
      texture(water, 2970, 0.86, 0.013, t);
      texture(hearth, 145, 0.64, 0.112, t);
      texture(hearth, 510, 0.92, 0.035, t);
      texture(hearth, 2950, 1.15, 0.011, t);
      nextBird = t + range(2, 6);
    }
    if (ac.state === 'suspended' || ac.state === 'interrupted')
      ac.resume().catch(() => {});
  }

  // A short pair of distant, inflected notes, not a constant loop.
  function birdsong(t) {
    const perch = bus(calls, range(-0.82, 0.82));
    perch.gain.value = 1;
    const pitch = range(1760, 2420);
    for (let i = 0, n = range(1, 2.9); i < n; i++) {
      const f = pitch * (i === 0 ? 1 : range(0.8, 1.08));
      const length = range(0.09, 0.17);
      partial(perch, f, f * range(1.1, 1.3), 0.0055, t, length, length * 0.33);
      partial(perch, f * 2, f * 2.31, 0.00085, t, length, length * 0.32);
      texture(perch, f, 5, 0.008, t, length, length * 0.35);
      t += length + range(0.02, 0.09);
    }
  }

  function quiet(hard) {
    if (!ac) return;
    const t = ac.currentTime;
    master.gain.cancelScheduledValues(t);
    if (hard) master.gain.setValueAtTime(0, t);
    else master.gain.setTargetAtTime(0, t, 0.012);
    nextMix = 0;
  }

  function update(dt, stream, stove, inside) {
    if (!ac || !enabled || hidden) return;
    if (!(dt > 0)) {
      if (nextMix) quiet(false);
      return;
    }
    const t = ac.currentTime;
    if (t < nextMix) return;
    nextMix = t + 0.085;
    // A stopped animation frame loop also stops the audio, including a paused game.
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(1, t, 0.025);
    master.gain.setTargetAtTime(0, t + 0.34, 0.04);
    const creek = unit(stream),
      fire = unit(stove);
    const swell = 1 + 0.085 * Math.sin(t * 1.4) + 0.065 * Math.sin(t * 2.5);
    air.gain.setTargetAtTime(
      (inside ? 0.23 : 0.95) * (1 + 0.17 * Math.sin(t * 0.72)),
      t,
      0.35,
    );
    calls.gain.setTargetAtTime(inside ? 0.24 : 1, t, 0.26);
    water.gain.setTargetAtTime(
      (0.05 + 0.95 * creek) * (inside ? 0.34 : 1) * swell,
      t,
      0.22,
    );
    hearth.gain.setTargetAtTime(
      (inside ? 0.3 + 0.7 * fire : 0.15 * fire) * (2 - swell),
      t,
      0.2,
    );

    if (t >= nextSplash && creek > 0.12) {
      const f = range(480, 1280);
      texture(water, f, range(1, 3), range(0.045, 0.12), t, 0.36, 0.06);
      partial(water, f, f * 1.38, range(0.002, 0.005), t, 0.065);
      nextSplash = t + range(0.13, 0.58);
    }
    if (t >= nextPop && inside) {
      texture(
        hearth,
        range(900, 3200),
        0.9,
        range(0.042, 0.13),
        t,
        range(0.035, 0.085),
        0.001,
      );
      texture(hearth, range(190, 405), 1.4, 0.14, t, 0.13);
      if (Math.random() < 0.44)
        texture(hearth, 1400, 0.78, 0.064, t + 0.043, 0.06);
      nextPop = t + range(0.14, 1.37);
    }
    if (t >= nextBird && !inside) {
      birdsong(t + 0.01);
      nextBird = t + range(7, 16);
    }
  }

  function step(material) {
    if (!ac || !enabled || hidden) return;
    const t = ac.currentTime;
    if (t - lastStep < 0.09) return;
    lastStep = t;
    const size = range(0.9, 1.1),
      v = range(0.78, 1.08);
    const toe = t + range(0.035, 0.058);
    // Heel, then the toe rub. Damp soil, hollow planks and hard stone decay differently.
    texture(master, 156 * size, 0.86, 0.44 * v, t, 0.17, 0.007);
    if (material === 'wood') {
      partial(master, 139 * size, 113 * size, 0.064 * v, t, 0.235);
      partial(master, 257 * size, 242 * size, 0.026 * v, t, 0.159);
      texture(master, 715, 1.6, 0.22 * v, t, 0.097);
      texture(master, 1140, 0.75, 0.092 * v, toe, 0.14, 0.009);
    } else if (material === 'stone') {
      texture(master, 570, 0.76, 0.255 * v, t, 0.105, 0.002);
      texture(master, 2140, 0.78, 0.165 * v, t, 0.062, 0.0015);
      texture(master, 1460, 0.66, 0.14 * v, toe, 0.128, 0.009);
    } else {
      texture(master, 485, 0.82, 0.22 * v, t, 0.16, 0.013);
      texture(master, 1680, 0.91, 0.135 * v, toe, 0.227, 0.022);
      for (let i = 0; i < 5; i++)
        texture(
          master,
          range(880, 2930),
          1.1,
          0.056 * v,
          t + range(0.02, 0.097),
          0.038,
        );
    }
  }

  function chime() {
    if (!ac || !enabled || hidden) return;
    const t = ac.currentTime;
    if (t - lastChime < 0.24) return;
    lastChime = t;
    // Ceramic bowl touched by a chopstick.
    texture(master, 1370, 1.4, 0.12, t, 0.052);
    partial(master, 864, 861, 0.041, t, 0.83);
    partial(master, 1763, 1760, 0.013, t, 0.37);
    partial(master, 2420, 2416, 0.005, t, 0.21);
  }

  function toggle() {
    enabled = !enabled;
    if (enabled) unlock();
    else quiet(false);
    return enabled;
  }

  function visibility(off) {
    hidden = off;
    if (!ac) return;
    if (off) {
      quiet(true);
      ac.suspend().catch(() => {});
    } else if (enabled) ac.resume().catch(() => {});
  }
  document.addEventListener('visibilitychange', () =>
    visibility(document.hidden),
  );
  window.addEventListener('pagehide', () => visibility(true));
  window.addEventListener('pageshow', () => visibility(document.hidden));
  window.ShopSound = {
    unlock,
    toggle,
    get enabled() {
      return enabled;
    },
    update,
    step,
    chime,
  };
})();
