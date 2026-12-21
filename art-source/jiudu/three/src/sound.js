import { smooth } from './ground.js';

// Decoded on the first gesture. Only the three loop gains change with position.
export class Sound {
  constructor(links) {
    this.links = links;
    this.enabled = true;
    this.focused = true;
    this.nextBird = 4.5;
    this.step = -1;
    this.clock = 0;
    this.tracks = {};
    this.beds = {};
  }
  sync() {
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(
      this.enabled && this.focused ? 1 : 0,
      this.ctx.currentTime,
      0.025,
    );
  }
  enable(value) {
    this.enabled = value;
    this.sync();
  }
  focus(value) {
    this.focused = value;
    this.sync();
  }
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    if (!window.AudioContext) return;
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.sync();
    for (const [key, b64] of Object.entries(this.links)) {
      const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
      ctx
        .decodeAudioData(bytes.buffer)
        .then((buffer) => {
          this.tracks[key] = buffer;
          if (['wind', 'water', 'fire'].includes(key))
            this.beds[key] = this.play(key, 0, true);
        })
        .catch((err) => console.warn(key, err));
    }
  }
  play(id, level, loop) {
    const a = this.ctx.createBufferSource(),
      vol = this.ctx.createGain();
    a.buffer = this.tracks[id];
    a.loop = loop;
    if (!loop && id !== 'chime')
      a.playbackRate.value = 0.91 + Math.random() * 0.18;
    vol.gain.value = level;
    a.connect(vol);
    vol.connect(this.master);
    a.onended = () => {
      a.disconnect();
      vol.disconnect();
    };
    a.start();
    return vol;
  }
  trigger(id, level = 0.43) {
    if (!this.enabled || !this.focused || !this.tracks[id]) return;
    if (id === 'stone' || id === 'wood') {
      if (this.clock - this.step < 0.09) return;
      this.step = this.clock;
    }
    this.play(id, level, false);
  }
  mix_world(dt, place, p) {
    if (!this.ctx || !this.enabled || !this.focused) return;
    this.clock += dt;
    const room = place === 'room',
      creek = place === 'bridge' ? 0.13 : 0.89 * smooth((1290 - p.x) / 619);
    const fire =
      place === 'village'
        ? smooth(1 - Math.hypot(p.x - 1350, p.y - 274) / 546)
        : 0;
    const swell =
      1 +
      Math.sin(this.clock * 1.4) * 0.085 +
      Math.sin(this.clock * 2.5) * 0.065;
    const gains = {
      water: room ? 0.013 : (0.026 + creek * 0.32) * swell,
      fire: (room ? 0.147 : fire * 0.105) * (2 - swell),
      wind: (room ? 0.024 : 0.114) * (1 + Math.sin(this.clock * 0.72) * 0.17),
    };
    for (const [id, vol] of Object.entries(this.beds))
      vol.gain.setTargetAtTime(gains[id], this.ctx.currentTime, 0.18);
    if (this.clock > this.nextBird && !room) {
      this.trigger('birds', 0.22);
      this.nextBird = this.clock + 7 + Math.random() * 9;
    }
  }
}
