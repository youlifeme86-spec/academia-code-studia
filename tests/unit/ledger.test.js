import { describe, it, expect } from 'vitest';
import { BALANCE, clampGoal } from '../../src/play/js/core/balance.js';
import { Subject } from '../../src/play/js/core/subjects.js';
import * as G from '../../src/play/js/core/ledger.js';

describe('focus gauge ledger', () => {
  it('earns nothing without a goal', () => {
    const L = G.newLedger();
    expect(G.addStudy(L, Subject.Math, 60, true)).toBe(0);
    expect(L.gauge).toBe(0);
  });
  it('fills the gauge on a finished timer and pays the goal bonus once', () => {
    const L = G.newLedger();
    G.setGoal(L, 90);
    G.addStudy(L, Subject.Math, 60, true);
    expect(L.gauge).toBe(60);
    G.addStudy(L, Subject.English, 30, true);
    expect(L.gauge).toBe(90 + BALANCE.goalBonusGauge);
    G.addStudy(L, Subject.English, 30, true);
    expect(L.gauge).toBe(110);
    expect(L.studiedToday).toBe(120);
  });
  it('counts only whole 25-minute units for a stopped timer', () => {
    const L = G.newLedger(); G.setGoal(L, 90);
    expect(G.addStudy(L, Subject.Math, 47, false)).toBe(25);
    expect(G.addStudy(L, Subject.Math, 20, false)).toBe(0);
  });
  it('carries the gauge into a new day but never past the cap', () => {
    const L = G.newLedger();
    G.setGoal(L, 180); G.addStudy(L, Subject.Math, 180, true);
    G.newDay(L);
    expect(L.gauge).toBe(200);
    expect(G.hasGoal(L)).toBe(false);
    G.setGoal(L, 180); G.addStudy(L, Subject.Math, 180, true);
    expect(L.gauge).toBe(BALANCE.gaugeCap);
  });
  it('lets the goal rise but never drop within a day', () => {
    const L = G.newLedger();
    expect(G.setGoal(L, 90)).toBe(true);
    expect(G.setGoal(L, 60)).toBe(false);
    expect(G.setGoal(L, 120)).toBe(true);
    expect(L.goalMinutes).toBe(120);
  });
  it('clamps goals to 30..180 in 30-minute steps', () => {
    expect(clampGoal(5)).toBe(30);
    expect(clampGoal(500)).toBe(180);
    expect(clampGoal(95)).toBe(90);
  });
  it('refuses to spend more gauge than stored', () => {
    const L = G.newLedger(); L.gauge = 20;
    expect(G.trySpend(L, 30)).toBe(false);
    expect(G.trySpend(L, 20)).toBe(true);
    expect(L.gauge).toBe(0);
  });
  it('picks the subject studied most today as dominant', () => {
    const L = G.newLedger(); G.setGoal(L, 120);
    G.addStudy(L, Subject.English, 30, true);
    G.addStudy(L, Subject.Science, 60, true);
    expect(G.dominantSubjectToday(L)).toBe(Subject.Science);
  });
});

describe('lowering today\'s goal', () => {
  it('lowers down to one step above what was studied and never pays the bonus by itself', async () => {
    const L = await import('../../src/play/js/core/ledger.js');
    const { BALANCE: b } = await import('../../src/play/js/core/balance.js');
    const led = L.newLedger(); L.setGoal(led, 150, b);
    expect(L.changeGoal(led, 30, b)).toBe(true); expect(led.goalMinutes).toBe(30);   // nothing studied yet
    L.setGoal(led, 150, b); L.addStudy(led, 2, 60, true, b);
    expect(L.lowestGoal(led, b)).toBe(90);
    expect(L.changeGoal(led, 60, b)).toBe(false);
    expect(L.changeGoal(led, 90, b)).toBe(true); expect(led.goalBonusGiven).toBe(false);
    L.addStudy(led, 2, 30, true, b); expect(led.goalBonusGiven).toBe(true);
    expect(L.changeGoal(led, 30, b)).toBe(false);   // after the goal is met, only up
    expect(L.changeGoal(led, 120, b)).toBe(true);
  });
});
