// Background music made in code: three original loops (town, forest field, boss), written for this game.
// Town and field aim for a cozy, bouncy village feel (swing, 7th chords, marimba); nothing is taken from other games.
// Notes are MIDI numbers per eighth note ('-' holds the note, '.' is a rest). Rendered once per track
// into a looping buffer the first time it plays, so there are no audio files and nothing copyrighted.

const RATE = 22050;
const PREF = 'academia_bgm';
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

/**
 * The tracks. bpm; swing (0 = straight, 0.33 = shuffled offbeats); bars of [chord root, chord tones];
 * lead voice and melody (8 eighths per bar); comp = 'pad' (held chords) or 'stab' (short piano chords on 2 and 4);
 * bass = semitone steps from the root, one per beat; drums = 'k' kick, 's' snare, 'h' hat, '.' nothing per eighth.
 */
export const TRACKS = {
  // 모닥불 마을: cozy, relaxed and a little jazzy: swung rhythm, 7th chords, marimba melody, soft piano (C major)
  town: {
    bpm: 100, swing: 0.3, lead: 'marimba', comp: 'stab', bass: [0, 7, 12, 7], vol: 0.55,
    chords: [[48, [64, 67, 71]], [45, [60, 64, 67]], [50, [60, 65, 69]], [43, [59, 65, 67]], [52, [62, 67, 71]], [45, [61, 64, 67]], [50, [60, 65, 69]], [43, [59, 65, 67]]],
    melody: [
      '. 67 72 - 71 72 . 67', '69 - 72 - . 69 67 64', '65 - 69 72 - 74 72 69', '71 - - . 67 - . .',
      '. 71 74 - 72 71 . 67', '69 - 73 - 76 - 73 69', '74 - 72 69 . 65 69 72', '71 - 67 - 65 - 62 .',
    ],
    drums: '. h . h . h . h',
  },
  // 새싹 숲길: bouncy walk in the woods: hopping bass, bright marimba + whistle, light shuffle (F major)
  field: {
    bpm: 132, swing: 0.22, lead: 'whistle', comp: 'stab', bass: [0, 7, 0, 7], vol: 0.5,
    chords: [[41, [65, 69, 72]], [46, [62, 65, 70]], [43, [62, 65, 70]], [48, [64, 67, 70]], [41, [65, 69, 72]], [38, [62, 65, 69]], [46, [62, 65, 70]], [48, [64, 67, 70]]],
    melody: [
      '72 . 69 . 72 74 72 69', '70 . 74 . 77 - 74 .', '72 70 67 . 70 72 70 67', '72 - - . 76 . 79 .',
      '77 . 72 . 77 79 77 72', '74 . 72 69 . 65 69 72', '74 76 77 - 74 - 70 -', '72 - 76 - 79 - . .',
    ],
    drums: 'k h s h k k s h',
  },
  // 문지기의 방: tense and driving (E minor)
  boss: {
    bpm: 144, swing: 0, lead: 'square', comp: 'pad', bass: [0, 7, 0, 7], vol: 0.42,
    chords: [[40, [64, 67, 71]], [36, [64, 67, 72]], [38, [62, 66, 69]], [35, [63, 66, 71]], [40, [64, 67, 71]], [36, [64, 67, 72]], [38, [62, 66, 69]], [35, [63, 66, 71]]],
    melody: [
      '64 . 64 67 . 64 71 69', '67 . 67 64 . 60 64 67', '66 . 66 69 . 66 74 72', '71 - - 63 66 - 71 -',
      '76 - 74 71 - 69 67 69', '72 - 71 67 - 64 67 72', '74 - 72 69 - 66 69 74', '75 - 71 - 66 - 63 -',
    ],
    drums: 'k h s h k k s h',
  },
};

/**
 * Tracks recorded as files (composed on the art PC, approved by the teacher 2026-12-02): assets/audio/<file>.mp3.
 * len = exact loop length in seconds (from the original WAV), so the MP3's silent lead-in is skipped when looping.
 * When a place has a file track it is used; otherwise the code track of the same name plays.
 */
export const FILE_TRACKS = {
  town: { file: 'town_cozy', len: 76.8, vol: 0.5 },
  field: { file: 'field_bright', len: 58.181814, vol: 0.5 },
  opening: { file: 'opening_theme', len: 83.478231, vol: 0.5 },
  home: { file: 'town_theme', len: 61.935465, vol: 0.45 },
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
  if (kind === 'marimba') {  // wooden mallet: sine with a bright 4th partial that dies fast
    return (Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(2 * Math.PI * f * 4 * t) * Math.exp(-t * 18)) * Math.min(1, t * 400) * Math.exp(-t * 5);
  }
  if (kind === 'whistle') { // breathy whistle on top of a marimba hit, short vibrato
    const vib = 1 + 0.006 * Math.sin(2 * Math.PI * 5.5 * t) * Math.min(1, t * 4);
    const w = Math.sin(2 * Math.PI * f * vib * t) * Math.min(1, t * 30) * (t < dur ? 1 : Math.exp(-(t - dur) * 25));
    return w * 0.55 + voice('marimba', f, t, dur) * 0.6;
  }
  if (kind === 'keys') {    // soft electric-piano stab
    return (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(2 * Math.PI * f * 2 * t) * Math.exp(-t * 8)) * Math.min(1, t * 300) * Math.exp(-t * 7);
  }
  if (kind === 'bass') { const tri = 4 * Math.abs(ph - 0.5) - 1; return tri * Math.min(1, t * 80) * Math.exp(-t * 2.5); }
  // pad: two slightly detuned sines that swell in and out over the bar
  const env = Math.sin(Math.PI * Math.min(1, t / dur));
  return (Math.sin(2 * Math.PI * f * t) + Math.sin(2 * Math.PI * f * 1.003 * t)) * 0.5 * env;
}

/** Renders a track into one looping Float32Array (two passes of the 8 bars; the second adds a bell arpeggio). */
export function renderTrack(tr) {
  const e8 = 60 / tr.bpm / 2, bars = tr.chords.length, passes = 2, barLen = 8 * e8;
  const at = (k) => k * e8 + (k % 2 ? (tr.swing ?? 0) * e8 : 0);   // start of the k-th eighth in a bar (swung offbeats)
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
    if (tr.comp === 'stab') for (const k of [2, 6]) for (const m of tones) add(t0 + at(k), e8, 0.4, (t) => voice('keys', hz(m - 12), t, e8), 0.07);
    else for (const m of tones) add(t0, barLen, 0.05, (t) => voice('pad', hz(m - 12), t, barLen), 0.05);
    const steps = tr.bass ?? [0, 7, 0, 7];
    for (let q = 0; q < 4; q++) add(t0 + q * 2 * e8, 2 * e8, 0.05, (t) => voice('bass', hz(root + steps[q]), t, 2 * e8), 0.16);
    // melody
    let x = 0;
    for (const [m, len] of parseBar(tr.melody[b])) { if (m != null) { const d = len * e8; add(t0 + at(x), d, 0.3, (t) => voice(tr.lead, hz(m), t, d), 0.17); } x += len; }
    // second pass: a quiet bell arpeggio an octave up
    if (p === 1) tones.forEach((m, k) => add(t0 + at(k * 2 + 1), e8, 0.4, (t) => Math.sin(2 * Math.PI * hz(m + 12) * t) * Math.exp(-t * 6), 0.05));
    // drums
    drums.forEach((d, k) => {
      const s = t0 + at(k);
      if (d === 'k') add(s, 0.16, 0, (t) => Math.sin(2 * Math.PI * (40 + 90 * Math.exp(-t * 30)) * t) * Math.exp(-t * 18), 0.35);
      if (d === 's') add(s, 0.12, 0, (t) => rnd() * Math.exp(-t * 28), tr.swing ? 0.07 : 0.12);   // softer, brush-like on swung tracks
      if (d === 'h') add(s, 0.04, 0, (t) => rnd() * Math.exp(-t * 90), 0.06);
    });
  }
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
  const k = peak > 0 ? 0.9 / peak : 1; for (let i = 0; i < n; i++) out[i] *= k;
  return out;
}

/** Seconds of near-silence an MP3 decoder adds before the music (at most 0.1 s), so loops stay seamless. */
function leadIn(buf) {
  const d = buf.getChannelData(0), max = Math.min(d.length, Math.round(buf.sampleRate * 0.1));
  let i = 0; while (i < max && Math.abs(d[i]) < 1e-4) i++;
  return i / buf.sampleRate;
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

  /** The track that should play now ('town' | 'field' | 'boss' | 'home' | 'opening'), or null for silence (e.g. while studying). */
  set(name) { if (name === this.want) return; this.want = name; this.#apply(); }

  #apply() {
    const name = this.enabled && this.unlocked ? this.want : null;
    if ((this.cur?.name ?? null) === name) return;
    if (this.cur?.src) { const { src, g } = this.cur, now = this.ctx.currentTime; g.gain.setTargetAtTime(0, now, 0.25); setTimeout(() => { try { src.stop(); } catch { /* stopped */ } }, 1500); }
    this.cur = null;
    if (!name || !this.ctx) return;
    const ft = FILE_TRACKS[name];
    if (ft && this.cache[name] === undefined) {   // load the file once, then start it if it is still wanted
      this.cache[name] = null;
      fetch(`assets/audio/${ft.file}.mp3`).then((r) => r.arrayBuffer()).then((a) => new Promise((ok, no) => this.ctx.decodeAudioData(a, ok, no)))
        .then((b) => { this.cache[name] = b; }).catch(() => { this.cache[name] = 'code'; }).finally(() => { if (this.want === name) { this.cur = null; this.#apply(); } });
      this.cur = { name, src: null, g: null };   // nothing plays while it loads
      return;
    }
    if (ft && this.cache[name] === null) { this.cur = { name, src: null, g: null }; return; }
    const tr = TRACKS[name] ?? TRACKS.town, file = ft && this.cache[name] !== 'code';
    if (!file && !(this.cache['code:' + name])) { const d = renderTrack(tr), b = this.ctx.createBuffer(1, d.length, RATE); b.getChannelData(0).set(d); this.cache['code:' + name] = b; }
    const buf = file ? this.cache[name] : this.cache['code:' + name];
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    if (file) { const lead = leadIn(buf); src.loopStart = lead; src.loopEnd = Math.min(buf.duration, lead + ft.len); }
    const g = this.ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime((file ? ft.vol : tr.vol) * 0.5, this.ctx.currentTime, 0.4);
    src.connect(g).connect(this.ctx.destination); src.start();
    this.cur = { name, src, g };
  }
}
