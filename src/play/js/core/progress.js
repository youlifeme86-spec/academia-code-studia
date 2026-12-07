// Regions, region bosses and the weekly boss.
import { canUnlockNext } from './gear.js';

/** Highest region that exists so far. */
export const LAST_BUILT_REGION = 2;

/** Fresh progress (plain object). */
export const newProgress = () => ({ unlockedRegion: 1, regionBossDefeated: false, weeklyBossWeek: -1 });

/** The region boss can be fought once the gear score reaches the region number. */
export const canFightRegionBoss = (p, score) => !p.regionBossDefeated && score >= p.unlockedRegion - 0.0001;
/** The weekly boss pays once per week. */
export const canFightWeekly = (p, week) => p.weeklyBossWeek !== week;
/** Marks the weekly boss done for a week. */
export function onWeeklyBossDefeated(p, week) { p.weeklyBossWeek = week; }
/** Marks the current region boss down. */
export function onRegionBossDefeated(p) { p.regionBossDefeated = true; }

/** Opens the next region when allowed. Resets the boss flag for the new region. */
export function tryUnlockNext(p, score) {
  if (p.unlockedRegion >= LAST_BUILT_REGION) return false;
  if (!canUnlockNext(p.unlockedRegion, score, p.regionBossDefeated)) return false;
  p.unlockedRegion++;
  p.regionBossDefeated = false;
  return true;
}

/** Region display name. */
export function regionName(r) {
  return ({ 1: '새싹 숲길', 2: '망각의 성벽', 3: '녹슨 톱니 도시', 4: '쌍달 호수', 5: '잿빛 사구', 6: '잠든 별의 서고', 7: '멈춘 첨탑' })[r] ?? r + '지역';
}
