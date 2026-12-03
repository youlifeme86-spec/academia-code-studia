import { describe, it, expect } from 'vitest';
import { emoteAt, EMOTES, EMOTE_EVERY, seraAt, SERA_EVERY, SERA_ON, chalkAt } from '../../src/play/js/core/studyScene.js';

describe('study scene', () => {
  it('shows ! then ? then … and rests between bubbles', () => {
    expect(emoteAt(0).text).toBe('!');
    expect(emoteAt(EMOTE_EVERY).text).toBe('?');
    expect(emoteAt(EMOTE_EVERY * 2 + 1).text).toBe('…');
    expect(emoteAt(EMOTE_EVERY - 0.5)).toBeNull();
    expect(emoteAt(EMOTE_EVERY * EMOTES.length)).toEqual(EMOTES[0]);
  });
  it('brings 세라 킴 to the board for part of every cycle', () => {
    expect(seraAt(0)).toBe(true);
    expect(seraAt(SERA_ON + 1)).toBe(false);
    expect(seraAt(SERA_EVERY + 1)).toBe(true);
  });
  it('writes the topic first, then study tips', () => {
    expect(chalkAt(10, '이차함수')).toBe('이차함수');
    expect(chalkAt(SERA_EVERY + 5, '이차함수')).not.toBe('이차함수');
  });
});
