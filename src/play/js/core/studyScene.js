// The little study scene under the campfire clock: the student shows thinking bubbles
// (! ? … 💡) while the timer runs, and 세라 킴 박사 now and then steps up to a small
// blackboard and teaches. Pure timing rules so the screen and the tests agree.

/** Bubble order: 느낌표 → 물음표 → 고민 → 느낌표 → 아이디어 → 땀 → 반짝. */
export const EMOTES = Object.freeze([
  { id: 'exclaim', text: '!' }, { id: 'question', text: '?' }, { id: 'think', text: '…' },
  { id: 'exclaim', text: '!' }, { id: 'idea', text: '💡' }, { id: 'sweat', text: '💧' }, { id: 'sparkle', text: '✨' },
]);
/** Seconds per bubble (shown for the first `EMOTE_SHOW` of them). */
export const EMOTE_EVERY = 5, EMOTE_SHOW = 3.2;

/** The bubble at `sec` seconds into the timer, or null between bubbles. */
export function emoteAt(sec) {
  const s = Math.max(0, sec), i = Math.floor(s / EMOTE_EVERY);
  if (s - i * EMOTE_EVERY > EMOTE_SHOW) return null;
  return EMOTES[i % EMOTES.length];
}

/** 세라 킴 teaches for SERA_ON seconds out of every SERA_EVERY (from the start of the timer). */
export const SERA_EVERY = 120, SERA_ON = 45;
/** True while 세라 킴 is at the blackboard. */
export const seraAt = (sec) => Math.max(0, sec) % SERA_EVERY < SERA_ON;

/** Chalk lines she writes; the first is always the student's topic (or subject). */
const CHALK = ['핵심만 3줄로!', '틀린 문제 = 보물', '모르면 표시 → 질문!', '소리 내서 설명해 봐', '쉬운 것부터 하나씩'];
/** The chalk line for this teaching visit. */
export function chalkAt(sec, topic) {
  const visit = Math.floor(Math.max(0, sec) / SERA_EVERY);
  return visit === 0 ? topic : CHALK[(visit - 1) % CHALK.length];
}
