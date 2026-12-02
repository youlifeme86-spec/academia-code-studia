// Background music made in code: three original loops (town, forest field, boss), written for this game.
// Notes are MIDI numbers per eighth note ('-' holds the note, '.' is a rest). Rendered once per track
// into a looping buffer the first time it plays, so there are no audio files and nothing copyrighted.

const RATE = 22050;
const PREF = 'academia_bgm';
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

/**
 * The tracks. bpm; bars of [chord root, chord tones] for bass and pad; lead = 8 eighths per bar;
 * drums = 'k' kick, 's' snare, 'h' hat, '.' nothing per eighth (one bar, repeated).
 */
export const TRACKS = {
  // 모닥불 마을: warm, slow, plucked melody over soft chords (F major)
  town: {
    bpm: 92, lead: 'pluck', vol: 0.5,
    chords: [[41, [65, 69, 72]], [40, [64, 67, 72]], [38, [62, 65, 69]], [46, [62, 65, 70]], [41, [65, 69, 72]], [36, [64, 67, 72]], [46, [62, 65, 70]], [36, [64, 67, 72]]],
    melody: [
      '72 - 69 - 67 65 67 69', '67 - - - 64 - 65 67', '69 - 65 - 62 - 65 69', '70 - 69 67 65 - 62 -',
      '72 - 74 72 69 - 67 65', '67 - 69 67 64 - 60 -', '62 65 70 - 69 - 67 65', '67 - - - - - . .',
    ],
    drums: '. . h . . . h .',
  },
  // 새싹 숲길: light adventure, a bit faster, walking bass (D minor)
  field: {
    bpm: 124, lead: 'square', vol: 0.42,
    chords: [[38, [62, 65, 69]], [34, [62, 65, 70]], [41, [65, 69, 72]], [36, [64, 67, 72]], [38, [62, 65, 69]], [34, [62, 65, 70]], [43, [62, 67, 70]], [33, [61, 64, 69]]],
    melody: [
      '62 - 65 69 - 67 65 64', '62 - - 58 62 65 - 67', '69 - 72 - 70 69 67 65', '67 - - 64 - 60 64 67',
      '74 - 72 69 - 67 69 72', '70 - 69 67 - 65 67 69', '67 65 62 - 65 67 69 70', '69 - - 61 - 64 67 69',
    ],
    drums: 'k . h . s . h h',
  },
  // 문지기의 방: tense and driving (E minor)
  boss: {
    bpm: 144, lead: 'square', vol: 0.42,
    chords: [[40, [64, 67, 71]], [36, [64, 67, 72]], [38, [62, 66, 69]], [35, [63, 66, 71]], [40, [64, 67, 71]], [36, [64, 67, 72]], [38, [62, 66, 69]], [35, [63, 66, 71]]],
    melody: [
      '64 . 64 67 . 64 71 69', '67 . 67 64 . 60 64 67', '66 . 66 69 . 66 74 72', '71 - - 63 66 - 71 -',
      '76 - 74 71 - 69 67 69', '72 - 71 67 - 64 67 72', '74 - 72 69 - 66 69 74', '75 - 71 - 66 - 63 -',
    ],
    drums: 'k h s h k k s h',
  },
};

/** Parses one bar of the melody into [[midi|null, lengthInEighths], ...]. */
export function parseBar(bar) {
  const out = [];
  for (const tok of bar.trim().split(/\s+/)) {
    if (tok === '-' && out.length) out[out.length - 1][1]++;
    else out.push([tok === '.' || tok === '-' ? null : +tok, 1]);
  }
  return out;
}

function voice(kind, f, t, dur) {
  const ph = (f * t) % 1;
  if (kind === 'pluck') {   // soft plucked string: triangle + a touch of the octave, fast decay
    const tri = 4 * Math.abs(ph - 0.5) - 1;
    return (tri + 0.3 * Math.sin(4 * Math.PI * f * t)) * Math.exp(-t * 3.2);
  }
  if (kind === 'square') {  // gentle 25% pulse, rounded with a sine so it is not harsh
    const sq = ph < 0.25 ? 1 : -0.33;
    return (sq * 0.45 + Math.sin(2 * Math.PI * f * t) * 0.55) * Math.min(1, t * 60) * Math.exp(-t * 1.2) * (t < dur ? 1 : Math.exp(-(t - dur) * 30));
  }
  if (kind === 'bass') { const tri = 4 * Math.abs(ph - 0.5) - 1; return tri * Math.min(1, t * 80) * Math.exp(-t * 2.5); }
  // pad: two slightly detuned sines that swell in and out over the bar
  const env = Math.sin(Math.PI * Math.min(1, t / dur));
  return (Math.sin(2 * Math.PI * f * t) + Math.sin(2 * Math.PI * f * 1.003 * t)) * 0.5 * env;
}

/** Renders a track into one looping Float32Array (two passes of the 8 bars; the second adds a bell arpeggio). */
export function renderTrack(tr) {
  const e8 = 60 / tr.bpm / 2, bars = tr.chords.length, passes = 2, barLen = 8 * e8;
  const n = Math.round(barLen * bars * passes * RATE), out = new Float32Array(n);
  const add = (start, dur, tail, fn, gain) => {
    const i0 = Math.round(start * RATE), i1 = Math.min(n, Math.round((start + dur + tail) * RATE));
    for (let i = i0; i < i1; i++) { const t = (i - i0) / RATE; out[i] += fn(t) * gain; }
  };
  let seed = 3; const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) | 0) >>> 0) / 4294967296 * 2 - 1;
  const drums = tr.drums.split(/\s+/);
  for (let p = 0; p < passes; p++) for (let b = 0; b < bars; b++) {
    const t0 = (p * bars + b) * barLen, [root, tones] = tr.chords[b];
    // pad and bass
    for (const m of tones) add(t0, barLen, 0.05, (t) => voice('pad', hz(m - 12), t, barLen), 0.05);
    for (let q = 0; q < 4; q++) add(t0 + q * 2 * e8, 2 * e8, 0.05, (t) => voice('bass', hz(root + (q % 2 ? 7 : 0)), t, 2 * e8), 0.16);
    // melody
    let x = 0;
    for (const [m, len] of parseBar(tr.melody[b])) { if (m != null) { const d = len * e8; add(t0 + x * e8, d, 0.25, (t) => voice(tr.lead, hz(m), t, d), 0.17); } x += len; }
    // second pass: a quiet bell arpeggio an octave up
    if (p === 1) tones.forEach((m, k) => add(t0 + (k * 2 + 1) * e8, e8, 0.4, (t) => Math.sin(2 * Math.PI * hz(m + 12) * t) * Math.exp(-t * 6), 0.05));
    // drums
    drums.forEach((d, k) => {
      const s = t0 + k * e8;
      if (d === 'k') add(s, 0.16, 0, (t) => Math.sin(2 * Math.PI * (40 + 90 * Math.exp(-t * 30)) * t) * Math.exp(-t * 18), 0.35);
      if (d === 's') add(s, 0.12, 0, (t) => rnd() * Math.exp(-t * 28), 0.12);
      if (d === 'h') add(s, 0.04, 0, (t) => rnd() * Math.exp(-t * 90), 0.06);
    });
  }
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
  const k = peak > 0 ? 0.9 / peak : 1; for (let i = 0; i < n; i++) out[i] *= k;
  return out;
}

/** Plays one background loop at a time, with a short fade. Sound starts only after a tap (iPhone rule). */
export class Music {
  constructor() { this.ctx = null; this.cache = {}; this.cur = null; this.want = null; this.unlocked = false; }

  /** BGM on/off, remembered in this browser. */
  get enabled() { try { return localStorage.getItem(PREF) !== '0'; } catch { return true; } }
  set enabled(v) { try { localStorage.setItem(PREF, v ? '1' : '0'); } catch { /* private mode */ } this.#apply(); }

  /** Call from a tap: creates the audio context and starts what is wanted. */
  unlock() {
    if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; this.ctx = new AC(); }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.unlocked = true; this.#apply();
  }

  /** The track that should play now ('town' | 'field' | 'boss'), or null for silence (e.g. while studying). */
  set(name) { if (name === this.want) return; this.want = name; this.#apply(); }

  #apply() {
    const name = this.enabled && this.unlocked ? this.want : null;
    if ((this.cur?.name ?? null) === name) return;
    if (this.cur) { const { src, g } = this.cur, now = this.ctx.currentTime; g.gain.setTargetAtTime(0, now, 0.25); setTimeout(() => { try { src.stop(); } catch { /* stopped */ } }, 1500); this.cur = null; }
    if (!name || !this.ctx) return;
    const tr = TRACKS[name];
    if (!this.cache[name]) { const d = renderTrack(tr), b = this.ctx.createBuffer(1, d.length, RATE); b.getChannelData(0).set(d); this.cache[name] = b; }
    const src = this.ctx.createBufferSource(); src.buffer = this.cache[name]; src.loop = true;
    const g = this.ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(tr.vol * 0.5, this.ctx.currentTime, 0.4);
    src.connect(g).connect(this.ctx.destination); src.start();
    this.cur = { name, src, g };
  }
}
