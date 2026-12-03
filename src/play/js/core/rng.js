// Seeded random numbers (mulberry32). Same seed → same sequence on every device,
// so a week's forest layout is identical for everyone.

/** A small seeded random generator. */
export class Rng {
  /** @param {number} seed any integer */
  constructor(seed) { this.s = (seed | 0) ^ 0x9e3779b9; }
  /** @returns {number} a float in [0, 1) */
  next() {
    let t = (this.s = (this.s + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** @returns {number} an integer in [min, max) like C# Random.Next(min, max) */
  int(min, max) { return min + Math.floor(this.next() * (max - min)); }
}
