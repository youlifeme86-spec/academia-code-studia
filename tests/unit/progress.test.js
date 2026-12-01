import { describe, it, expect } from 'vitest';
import * as P from '../../src/play/js/core/progress.js';

describe('regions and bosses', () => {
  it('needs a gear score of the region number for the region boss', () => {
    const p = P.newProgress();
    expect(P.canFightRegionBoss(p, 0.67)).toBe(false);
    expect(P.canFightRegionBoss(p, 1)).toBe(true);
  });
  it('unlocks the next region after boss and gear, then resets the boss flag', () => {
    const p = P.newProgress();
    expect(P.tryUnlockNext(p, 1)).toBe(false);
    P.onRegionBossDefeated(p);
    expect(P.tryUnlockNext(p, 0.9)).toBe(false);
    expect(P.tryUnlockNext(p, 1)).toBe(true);
    expect(p.unlockedRegion).toBe(2);
    expect(p.regionBossDefeated).toBe(false);
  });
  it('stops at the last built region', () => {
    const p = { ...P.newProgress(), unlockedRegion: P.LAST_BUILT_REGION, regionBossDefeated: true };
    expect(P.tryUnlockNext(p, 5)).toBe(false);
  });
  it('pays the weekly boss once per week', () => {
    const p = P.newProgress();
    expect(P.canFightWeekly(p, 48)).toBe(true);
    P.onWeeklyBossDefeated(p, 48);
    expect(P.canFightWeekly(p, 48)).toBe(false);
    expect(P.canFightWeekly(p, 49)).toBe(true);
  });
});
