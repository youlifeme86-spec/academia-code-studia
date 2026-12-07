// Chapter story (2026-12-07): every region is a chapter with a short intro (first time the student walks
// into that region's field) and an ending (first win against the region boss). The opening is chapter 0.
// Pure data + state helpers; game/story.js draws the cards. Cards use the same shape as OPENING.

/**
 * Chapters by region. intro/ending = cards {bg, pics, who, text, clock?, title?}.
 * {name} / {partner} are filled with the student's picks.
 */
export const CHAPTERS = Object.freeze([
  {
    region: 1, title: '1장 · 새싹 숲길',
    intro: [
      { bg: 'forest', pics: [{ hero: true, x: 34, y: 92, h: 44 }, { partner: true, x: 54, y: 56, h: 24, flip: true }],
        who: '', text: '마을 동쪽, 새싹 숲길. 처음 무언가를 시작하려던 마음들이 여기 씨앗처럼 묻혀 있다.' },
      { bg: 'forest', pics: [{ sheet: 'noise_slime', x: 30, y: 86, h: 26 }, { sheet: 'noise_slime', x: 52, y: 88, h: 22, flip: true }, { sheet: 'sleepy_bat', x: 74, y: 46, h: 24 }],
        who: '세라 킴 박사', text: '노이즈 슬라임은 "나중에 하지 뭐"에서 태어나. 하나하나는 약하지만 쌓이면 길을 막아.' },
      { bg: 'red', pics: [{ sheet: 'gate_warden', x: 50, y: 92, h: 64 }],
        who: '세라 킴 박사', text: '숲 꼭대기에는 첫 관문의 감시자가 있어. 그는 네가 정말 시작했는지, 그 증거를 보고 싶어 해.' },
      { bg: 'night', pics: [{ hero: true, x: 40, y: 92, h: 44 }, { building: 'campfire', x: 64, y: 92, h: 24 }],
        who: '{partner}', text: '{name}, 오늘 앉아 있던 시간이 전부 힘이 돼. 무리하지 말고, 한 칸씩 올라가 보자!' },
    ],
    ending: [
      { bg: 'red', pics: [{ sheet: 'gate_warden', x: 64, y: 92, h: 60, flip: true }, { hero: true, x: 30, y: 92, h: 42 }],
        who: '첫 관문의 감시자', text: '…버텼군. 시작했다는 증거, 분명히 확인했다.' },
      { bg: 'lab', pics: [{ sheet: 'chaian', x: 66, y: 90, h: 46, flip: true }, { hero: true, x: 34, y: 92, h: 42 }],
        who: '세라 킴 박사', text: '감시자가 놓고 간 건 "시간의 조각"이야. 마을 시계탑이 아주 조금, 다시 움직이기 시작했어.' },
      { bg: 'fog', pics: [{ sheet: 'chronos_wall', x: 56, y: 88, h: 60 }],
        who: '세라 킴 박사', text: '다음은 망각의 성벽. 장비 평균이 2가 되면 길이 열려. 지금처럼만 하면 돼.' },
    ],
  },
  {
    region: 2, title: '2장 · 망각의 성벽',
    intro: [
      { bg: 'stone', pics: [{ sheet: 'chronos_wall', x: 62, y: 88, h: 62, flip: true }, { hero: true, x: 26, y: 92, h: 40 }],
        who: '', text: '배웠지만 다시 보지 않은 것들은 벽돌이 된다. 그렇게 쌓인 벽, 망각의 성벽.' },
      { bg: 'stone', pics: [{ sheet: 'procrastination_mushroom', x: 30, y: 88, h: 28 }, { sheet: 'alert_bee', x: 66, y: 44, h: 24, flip: true }],
        who: '{partner}', text: '여기 몬스터는 더 끈질겨. 그래도 한 번 본 건 두 번째가 훨씬 쉬워. 복습이랑 똑같아!' },
      { bg: 'lab', pics: [{ sheet: 'chaian', x: 50, y: 90, h: 50 }],
        who: '세라 킴 박사', text: '성벽의 주인 크로노스는 사람들이 잊은 시간을 먹고 커졌어. 다시 꺼내 보는 힘으로 이겨 보자.' },
    ],
    ending: [
      { bg: 'stone', pics: [{ sheet: 'chronos_wall', x: 62, y: 90, h: 54, flip: true }, { hero: true, x: 30, y: 92, h: 42 }],
        who: '망각의 성벽 크로노스', text: '나는… 무엇을 지키고 있었더라. 너무 오래 서 있어서 그것마저 잊었구나.' },
      { bg: 'day', pics: [{ hero: true, x: 40, y: 92, h: 44 }, { partner: true, x: 60, y: 56, h: 24, flip: true }],
        who: '{name}', text: '잊는 건 잘못이 아니야. 다시 보면 돌아와. 그러니까 매일 조금씩 보면 돼.' },
      { bg: 'lab', pics: [{ sheet: 'chaian', x: 66, y: 90, h: 46, flip: true }],
        who: '세라 킴 박사', text: '두 번째 시간의 조각이야. 저 너머 "마감의 폐허"에서 이상한 기운이 느껴져. 다음 이야기는 곧 열릴 거야.' },
    ],
  },
]);

/** The chapter for a region, or null when its story is not written yet. */
export const chapterOf = (region) => CHAPTERS.find((c) => c.region === region) ?? null;

/** A fresh story state (saved as D.story). seen = keys like 'r1in', 'r1end'. */
export const newStoryState = () => ({ seen: [] });

const key = (region, part) => `r${region}${part === 'intro' ? 'in' : 'end'}`;

/**
 * The cards to play now, or null. part = 'intro' (entering the field) or 'ending' (first region boss win).
 * Marks the part as seen so it plays once.
 */
export function takeChapter(st, region, part) {
  const c = chapterOf(region);
  if (!c || !st) return null;
  const k = key(region, part);
  if (st.seen.includes(k)) return null;
  st.seen.push(k);
  return c[part];
}

/** Cards of one part for replay (ignores seen). */
export const chapterCards = (region, part) => chapterOf(region)?.[part] ?? null;

/** Replay list for the 기록 tab: [{region, part, label, open}]. */
export function chapterList(st) {
  const seen = st?.seen ?? [];
  return CHAPTERS.flatMap((c) => ['intro', 'ending'].map((part) => ({
    region: c.region, part, label: `${c.title} ${part === 'intro' ? '시작' : '끝'}`, open: seen.includes(key(c.region, part)),
  })));
}
