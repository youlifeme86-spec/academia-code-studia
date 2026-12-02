// Every tunable number in one place (design doc v0.3/v1.0). Change values here, not in the code.

/** Default balance values. */
export const BALANCE = Object.freeze({
  // daily goal (minutes)
  goalMin: 30, goalMax: 180, goalStep: 30,
  // gauge earning
  gaugePerStudyMinute: 1,
  interruptedUnitMinutes: 25,
  questGauge: 10,
  summaryGauge: 5,
  goalBonusGauge: 20,
  gaugeCap: 300,
  // timer
  timerChoices: [30, 60, 90],
  // 쉬는 시간 at the campfire after a finished timer (minutes; no gauge)
  restChoices: [5, 10],
  maxPauses: 2,
  maxPauseSeconds: 600,
  // exploration
  exploreCost: 30,
  exploreSeconds: 300,
  petSecondsPerTier: 20,
  playerHearts: 5,
  deathKeepRatio: 0.5,
  attackReach: 2.6,
  fieldSections: 7,
  slimesBase: 3,
  moveSpeed: 5.5,
  breakReach: 1.7,
  // bosses
  bossCost: 40,
  bossSeconds: 120,
  goalBuffMultiplier: 1.5,
  // gear
  enhanceStep: 0.2,
});

/** Clamps a goal to [goalMin, goalMax] in goalStep steps. */
export function clampGoal(minutes, b = BALANCE) {
  let m = Math.min(b.goalMax, Math.max(b.goalMin, minutes));
  const steps = Math.round((m - b.goalMin) / b.goalStep);
  return b.goalMin + steps * b.goalStep;
}
