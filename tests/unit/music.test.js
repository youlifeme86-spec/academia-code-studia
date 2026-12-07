import { describe, it, expect } from 'vitest';
import { TRACKS, parseBar, renderTrack } from '../../src/play/js/game/music.js';
import { OPENING, fillText } from '../../src/play/js/game/story.js';

describe('music', () => {
  it('parses holds and rests', () => {
    expect(parseBar('72 - 69 . 67')).toEqual([[72, 2], [69, 1], [null, 1], [67, 1]]);
  });
  it('every melody bar is 8 eighths long and every track has 8 bars', () => {
    for (const tr of Object.values(TRACKS)) {
      expect(tr.melody).toHaveLength(8); expect(tr.chords).toHaveLength(8);
      for (const bar of tr.melody) expect(parseBar(bar).reduce((a, [, n]) => a + n, 0)).toBe(8);
    }
  });
  it('renders a loop of 16 bars without clipping', () => {
    const tr = TRACKS.boss, d = renderTrack(tr);
    expect(d.length).toBe(Math.round((60 / tr.bpm / 2) * 8 * 16 * 22050));
    expect(Math.max(...d.subarray(0, 50000).map(Math.abs))).toBeLessThanOrEqual(0.9001);
  });
});

describe('opening story', () => {
  it('has 9 cards (with 피코) and fills the names', () => {
    expect(OPENING).toHaveLength(9);
    expect(fillText('{name}, {partner}이야', { name: '서단휘', partner: '요정' })).toBe('서단휘, 요정이야');
  });
});
