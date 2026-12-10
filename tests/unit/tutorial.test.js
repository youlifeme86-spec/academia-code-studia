import { describe, it, expect } from 'vitest';
import { TUTORIAL, newTutorial, guideView, tutorialEvent, restartTutorial, currentStep } from '../../src/play/js/core/tutorial.js';

describe('first-entry tutorial', () => {
  it('walks house → each furniture → out → campfire → nest → lab → east road', () => {
    expect(TUTORIAL.map((s) => s.spot ?? s.target ?? s.id)).toEqual(['house', 'room', 'desk', 'bench', 'chest', 'shelf', 'books', 'calendar', 'out', 'campfire', 'nest', 'lab', 'gate_east']);
  });
  it('furniture: tapping the pulsing one explains it, 다음 moves on; other furniture does nothing', () => {
    const t = newTutorial();
    tutorialEvent(t, { type: 'enter' }); tutorialEvent(t, { type: 'next' });
    expect(guideView(t, 'house')).toMatchObject({ highlight: 'desk', button: '' });
    expect(tutorialEvent(t, { type: 'spot', id: 'bench' })).toBe(false);
    tutorialEvent(t, { type: 'spot', id: 'desk' });
    expect(guideView(t, 'house')).toMatchObject({ button: '다음', highlight: '' });
    tutorialEvent(t, { type: 'next' });
    expect(guideView(t, 'house').highlight).toBe('bench');
  });
  it('standing at the 아지트 door does not count: only going in does', () => {
    const t = newTutorial();
    expect(tutorialEvent(t, { type: 'near', id: 'house' })).toBe(false);
    tutorialEvent(t, { type: 'enter' }); expect(t.step).toBe(1);
  });
  it('town: the arrow targets the next place until the student arrives', () => {
    const t = { step: TUTORIAL.findIndex((s) => s.id === 'campfire'), phase: 0, done: false };
    expect(guideView(t, 'town').target).toBe('campfire');
    expect(tutorialEvent(t, { type: 'near', id: 'nest' })).toBe(false);
    tutorialEvent(t, { type: 'near', id: 'campfire' });
    expect(guideView(t, 'town')).toMatchObject({ target: '', button: '다음' });
  });
  it('the last explain says 끝내기 and finishing hides the guide', () => {
    const t = { step: TUTORIAL.length - 1, phase: 1, done: false };
    expect(guideView(t, 'town').button).toBe('끝내기');
    tutorialEvent(t, { type: 'next' });
    expect(t.done).toBe(true); expect(guideView(t, 'town')).toBeNull();
  });
  it('leaving the house mid-tour points back to the 아지트; skip and restart work', () => {
    const t = { step: 3, phase: 0, done: false };
    expect(guideView(t, 'town')).toMatchObject({ target: 'house', button: '' });
    tutorialEvent(t, { type: 'skip' }); expect(guideView(t, 'house')).toBeNull();
    restartTutorial(t); expect(guideView(t, 'town').target).toBe('house');
  });
});

import { markTutorialDone, applyTutorialDone } from '../../src/play/js/core/tutorial.js';

describe('tutorial done mark on this phone (2026-12-10)', () => {
  it('adds and removes a student once', () => {
    const a = markTutorialDone([], 'test01');
    expect(a).toEqual(['test01']);
    expect(markTutorialDone(a, 'test01')).toEqual(['test01']);
    expect(markTutorialDone(a, 'test01', false)).toEqual([]);
  });
  it('ignores junk from storage', () => {
    expect(markTutorialDone(null, '')).toEqual(['']);
    expect(markTutorialDone([1, 'x'], 'y')).toEqual(['x', 'y']);
  });
  it('closes an unfinished tutorial only for a marked student', () => {
    const t = newTutorial();
    expect(applyTutorialDone(t, ['other'], 'test01')).toBe(false);
    expect(t.done).toBe(false);
    expect(applyTutorialDone(t, ['test01'], 'test01')).toBe(true);
    expect(currentStep(t)).toBeNull();
  });
});
