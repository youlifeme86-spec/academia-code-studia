// First-entry tutorial (user request 2026-12-04): into the 아지트, each piece of furniture one by one,
// then outside to the campfire, pet nest, lab and the east road, with an arrow pointing the way.
// Pure state: the app feeds it events and draws what step() says.

/** Who speaks in the guide bubble. */
export const GUIDE_NAME = '세라 킴 박사';

/**
 * Steps. where: 'town' or 'house'.
 *  - target: town spot id the arrow points to; reaching it shows `explain`.
 *  - spot: room furniture id that pulses; tapping it opens it and shows `explain`.
 *  - on: event that finishes the step without an explain card ('enter' = walked into the 아지트, 'leave' = walked out).
 *  - next: true = the ask text has its own [다음] button.
 */
export const TUTORIAL = Object.freeze([
  { id: 'go_house', where: 'town', target: 'house', on: 'enter', ask: '반가워! 나는 세라 킴 박사야. 화살표를 따라 먼저 너의 아지트로 들어가 보자.' },
  { id: 'room', where: 'house', next: true, ask: '여기가 너의 아지트야. 반짝이는 가구를 하나씩 눌러 보면서 알려 줄게.' },
  { id: 'desk', where: 'house', spot: 'desk', ask: '반짝이는 책상을 눌러 봐.', explain: '책상은 오늘 할 일이야. 오늘 목표 시간을 정하고, 선생님 숙제와 셀프 퀘스트(하루 3개까지)를 체크해. 목표 시간이 곧 오늘 포커스 게이지 크기야.' },
  { id: 'bench', where: 'house', spot: 'bench', ask: '이번엔 작업대를 눌러 봐.', explain: '작업대에서는 탐험에서 모은 재료로 무기와 장비를 만들고 끼울 수 있어. 캐릭터 외형과 옷도 여기서 바꿔.' },
  { id: 'chest', where: 'house', spot: 'chest', ask: '가방 상자를 눌러 봐.', explain: '가방에는 탐험에서 주운 재료와 물건이 들어 있어.' },
  { id: 'shelf', where: 'house', spot: 'shelf', ask: '트로피 장식장을 눌러 봐.', explain: '업적을 깨면 칭호를 받고, 시험 점수가 오르면 트로피가 여기 진열돼.' },
  { id: 'books', where: 'house', spot: 'books', ask: '도감 책장을 눌러 봐.', explain: '도감에는 펫, 장비, 보물, 던전 가이드가 있어. 아직 못 본 건 ?로 보여.' },
  { id: 'calendar', where: 'house', spot: 'calendar', ask: '마지막으로 달력을 눌러 봐.', explain: '기록에는 공부한 날과 시간이 쌓여. 로그아웃도 여기서 해.' },
  { id: 'out', where: 'house', on: 'leave', ask: '방 구경 끝! 위쪽 [마을로 나가기]를 눌러 밖으로 나가 보자.' },
  { id: 'campfire', where: 'town', target: 'campfire', ask: '화살표를 따라 마을 가운데 모닥불(스터디 공간)로 가 봐.', explain: '모닥불 스터디 공간에서 공부 타이머를 켜. 30·60·90분 중에 골라 공부하면 1분이 게이지 1이 돼. 중간에 일어나면 처음부터니까 끝까지 해 보자!' },
  { id: 'nest', where: 'town', target: 'nest', ask: '다음은 펫 둥지야. 화살표를 따라가 봐.', explain: '알을 둥지에 넣어 두면 네가 공부할수록 따뜻해져서 태어나. 밥 주고 놀아 주면 펫이 자라.' },
  { id: 'lab', where: 'town', target: 'lab', ask: '이번엔 스터디코드 연구소! 내가 있는 곳이야.', explain: '연구소에서는 선생님 공지와 편지, 도장, 출석 선물, 랭킹을 볼 수 있어. 자주 들러 줘!' },
  { id: 'road', where: 'town', target: 'gate_east', ask: '마지막! 오른쪽 길 끝으로 가 봐.', explain: '게이지가 30 모이면 여기서 숲길 탐험을 떠나. 몬스터를 잡고 재료를 모아 장비를 만들자. 튜토리얼 끝, 화이팅!' },
]);

/** A new tutorial state (saved as D.tut). phase 0 = asking, 1 = explaining. */
export const newTutorial = () => ({ step: 0, phase: 0, done: false });

/** The current step, or null when finished or skipped. */
export function currentStep(t) {
  if (!t || t.done) return null;
  return TUTORIAL[t.step] ?? null;
}

/**
 * What the guide shows now (place = 'town' or 'house' where the student is): null, or { step, text, button } where button is '다음', '끝내기' or '' (wait for an action).
 * highlight = furniture id to pulse, target = town spot id for the arrow (only while asking).
 */
export function guideView(t, place = '') {
  const s = currentStep(t);
  if (!s) return null;
  // the student wandered off: point back to where the step happens
  if (place && s.where !== place && t.phase === 0) {
    return s.where === 'house'
      ? { step: s, text: '아지트로 돌아가서 이어서 보자. 화살표를 따라가 봐.', button: '', highlight: '', target: 'house' }
      : { step: s, text: '위쪽 [마을로 나가기]를 눌러 밖에서 이어서 보자.', button: '', highlight: '', target: '' };
  }
  const last = t.step === TUTORIAL.length - 1;
  if (t.phase === 1) return { step: s, text: s.explain, button: last ? '끝내기' : '다음', highlight: '', target: '' };
  return { step: s, text: s.ask, button: s.next ? '다음' : '', highlight: s.spot ?? '', target: s.target ?? '' };
}

/**
 * Feeds one event and returns true when the state changed.
 * Events: { type: 'next' } (button), { type: 'spot', id } (furniture tapped), { type: 'near', id } (walked up to a town spot),
 * { type: 'enter' } (into the 아지트), { type: 'leave' } (out to the town), { type: 'skip' }.
 */
export function tutorialEvent(t, e) {
  const s = currentStep(t);
  if (!s) return false;
  if (e.type === 'skip') { t.done = true; return true; }
  const advance = () => { t.step++; t.phase = 0; if (t.step >= TUTORIAL.length) t.done = true; return true; };
  if (t.phase === 1) return e.type === 'next' ? advance() : false;
  if (e.type === 'next' && s.next) return advance();
  if (s.on && e.type === s.on) return advance();
  if (s.spot && e.type === 'spot' && e.id === s.spot) { t.phase = 1; return true; }
  if (s.target && !s.on && e.type === 'near' && e.id === s.target) { t.phase = 1; return true; }   // 'on' steps wait for their event (standing at the door is not going in)
  // walked into the house early (or out of it): jump to the matching part so the student is never stuck
  if (e.type === 'enter' && s.where === 'town' && t.step < 1) return advance();
  return false;
}

/** Starts the tutorial again from the top (아지트 기록 tab button). */
export function restartTutorial(t) { t.step = 0; t.phase = 0; t.done = false; }

/** How close (in tiles) counts as "arrived" at a town target. */
export const ARRIVE_DIST = 2.2;

/**
 * Tutorial finished on this phone, per student (user 2026-12-10: once read or skipped, never again, even if an older save
 * comes back from the server). `list` = owner ids from localStorage ('' = no login). Returns the new list.
 */
export function markTutorialDone(list, owner = '', done = true) {
  const ids = Array.isArray(list) ? list.filter((x) => typeof x === 'string') : [];
  const has = ids.includes(owner);
  if (done && !has) return [...ids, owner];
  if (!done && has) return ids.filter((x) => x !== owner);
  return ids;
}

/** Applies the phone's "already finished" mark to a loaded tutorial state; true when it changed. */
export function applyTutorialDone(t, list, owner = '') {
  if (!t || t.done || !Array.isArray(list) || !list.includes(owner)) return false;
  t.done = true; return true;
}
