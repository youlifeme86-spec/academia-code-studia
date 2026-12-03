// Study-timer sounds made in code (no audio files, nothing copyrighted):
// a soft looping pad (4 slow chords, 16 s), a quiet clock tick-tock, and a bell at the end.

const RATE = 22050;
const PREF = 'academia_study_sound';
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

function makePad() {
  const chords = [[48, 55, 64, 71], [45, 52, 60, 67], [41, 48, 57, 64], [43, 50, 59, 64]];
  const seg = 4, len = seg * chords.length, half = 3, n = len * RATE;
  const data = new Float32Array(n);
  chords.forEach((notes, c) => {
    const center = c * seg + seg / 2;
    for (const note of notes) {
      const f = Math.round(hz(note) * len) / len;   // whole cycles per loop: no click at the seam
      for (let i = 0; i < n; i++) {
        const t = i / RATE;
        let d = Math.abs(t - center); d = Math.min(d, len - d);
        if (d >= half) continue;
        const w = 0.5 * (1 + Math.cos((Math.PI * d) / half));
        const ph = 2 * Math.PI * f * t;
        data[i] += w * (Math.sin(ph) + 0.25 * Math.sin(2 * ph)) * 0.09;
      }
    }
  });
  return data;
}

function makeTick() {
  const data = new Float32Array(RATE * 2);
  let seed = 7;
  const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) | 0) >>> 0) / 4294967296;
  for (let k = 0; k < 2; k++) {
    const f = k === 0 ? 2600 : 2000, start = k * RATE, dur = (0.025 * RATE) | 0;
    for (let i = 0; i < dur; i++) {
      const t = i / RATE, env = Math.exp(-t * 260), noise = (rnd() * 2 - 1) * 0.35;
      data[start + i] = env * (Math.sin(2 * Math.PI * f * t) * 0.65 + noise) * 0.6;
    }
  }
  return data;
}

function makeBell() {
  const n = (2.2 * RATE) | 0, data = new Float32Array(n), fs = [hz(76), hz(83), hz(88)];
  for (let i = 0; i < n; i++) {
    const t = i / RATE; let s = 0;
    fs.forEach((f, k) => { const st = k * 0.18; if (t >= st) { const u = t - st; s += Math.sin(2 * Math.PI * f * u) * Math.exp(-u * 2.4) * 0.28; } });
    data[i] = s;
  }
  return data;
}

/** Plays the study music, the clock and the finish bell. Needs a tap before the first sound (iPhone rule). */
export class StudyAudio {
  constructor() { this.ctx = null; this.loops = []; this.buffers = null; }

  /** Sound on/off, remembered in this browser. */
  get enabled() { try { return localStorage.getItem(PREF) !== '0'; } catch { return true; } }
  set enabled(v) { try { localStorage.setItem(PREF, v ? '1' : '0'); } catch { /* private mode */ } if (!v) this.stop(); }

  #ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      const buf = (data, vol) => {
        const b = this.ctx.createBuffer(1, data.length, RATE); b.getChannelData(0).set(data); return { b, vol };
      };
      this.buffers = { pad: buf(makePad(), 0.22), tick: buf(makeTick(), 0.18), bell: buf(makeBell(), 0.35) };
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  #play(name, loop) {
    const { b, vol } = this.buffers[name];
    const src = this.ctx.createBufferSource(); src.buffer = b; src.loop = loop;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(g).connect(this.ctx.destination); src.start();
    return src;
  }

  /** Starts the music and the clock (if sound is on). Call from a tap. */
  play() {
    if (!this.enabled || this.loops.length || !this.#ensure()) return;
    this.loops = [this.#play('pad', true), this.#play('tick', true)];
  }
  /** Pauses the loops. */
  pause() { this.stop(); }
  /** Stops the loops. */
  stop() { this.loops.forEach((s) => { try { s.stop(); } catch { /* already stopped */ } }); this.loops = []; }
  /** The finish bell. */
  chime() { this.stop(); if (this.enabled && this.#ensure()) this.#play('bell', false); }
}
