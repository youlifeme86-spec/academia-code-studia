// Town extras: the class blackboard ranking, NPC study tips, the doctor's daily master buff,
// the pet nest (egg hatching) and save points. Pure rules only; the screens live in game/.

/**
 * Class groups the teacher sets per student account (반 / 수업 종류).
 * The blackboard shows one ranking per group.
 */
export const CLASS_GROUPS = Object.freeze(['국영수', '국영수 EBS', '영수', '수학', '영어']);

/** Sample classmates (labelled 예시 in the game) until the teacher server sends the real class list. */
export const SAMPLE_CLASSMATES = Object.freeze([
  { name: '별빛토끼', group: '국영수', week: 640, streak: 9 },
  { name: '수학요정', group: '국영수', week: 515, streak: 6 },
  { name: '새벽기차', group: '국영수', week: 380, streak: 4 },
  { name: '라면한그릇', group: '국영수', week: 210, streak: 2 },
  { name: '파란연필', group: '국영수 EBS', week: 720, streak: 12 },
  { name: '밤하늘', group: '국영수 EBS', week: 455, streak: 5 },
  { name: '조용한곰', group: '국영수 EBS', week: 300, streak: 3 },
  { name: '바람결', group: '영수', week: 410, streak: 7 },
  { name: '작은불씨', group: '영수', week: 260, streak: 2 },
  { name: '새벽달', group: '영수', week: 190, streak: 1 },
  { name: '공식사냥꾼', group: '수학', week: 350, streak: 4 },
  { name: '단어수집가', group: '영어', week: 280, streak: 6 },
]);

/**
 * Ranks rows by weekly minutes (then streak, then name). Equal minutes and streak share a rank.
 * @param {{name:string, week:number, streak:number}[]} rows
 * @returns {Array<object & {rank:number}>} new sorted array
 */
export function rankRows(rows) {
  const sorted = [...rows].sort((a, b) => b.week - a.week || b.streak - a.streak || a.name.localeCompare(b.name, 'ko'));
  let rank = 0;
  return sorted.map((r, i) => {
    const prev = sorted[i - 1];
    if (!prev || prev.week !== r.week || prev.streak !== r.streak) rank = i + 1;
    return { ...r, rank };
  });
}

/** The rows of one group's board (classmates of that group plus me, when I am in it). */
export function boardFor(group, classmates, me) {
  const rows = classmates.filter((c) => c.group === group);
  if (me && me.group === group) rows.push({ ...me, me: true });
  return rankRows(rows);
}

/** Town NPCs who give study tips. Their line changes every day. */
export const TIP_NPCS = Object.freeze({
  npc_lua: {
    name: '사서 루아', kind: 2, title: '마을 도서관 사서', emote: 'think', sheet: 'npc_lua',
    intro: '조용히 해 줄래? …농담이야. 나는 루아, 마을 도서관을 지키고 있어. 외우기, 정리하기라면 뭐든 물어봐.',
    talk: [
      '도서관 책은 전부 내가 정리했어. 정리를 잘하면, 찾을 때 머리가 덜 아프거든. 공책도 똑같아.',
      '어릴 땐 나도 단어를 진짜 못 외웠어. 그래서 매일 10개씩, 자기 전에 한 번 더 봤지. 그게 다야.',
      '토비는 시끄럽지만 좋은 애야. 시계 소리가 도서관까지 들리는 건 좀 곤란하지만.',
      '세라 킴 박사님은 가끔 도서관에 와서 아무 말 없이 세 시간씩 읽다 가셔. 멋있지?',
      '책갈피 리본은 엄마가 준 거야. 이걸 꽂으면 어디까지 읽었는지 절대 안 잊어버려.',
    ],
    ask: [
      ['단어가 안 외워져요', '한 번에 많이 말고, 20개를 세 번 나눠 봐. 아침에 보고, 점심에 가리고 말해 보고, 자기 전에 틀린 것만 다시. 다음 날 틀린 것부터 시작!'],
      ['요약정리는 어떻게 해요?', '교과서를 덮고 기억나는 것부터 써. 그다음 책을 펴서 빠진 걸 다른 색으로 채워. 그 다른 색이 네가 다시 볼 곳이야.'],
      ['집중이 금방 깨져요', '책상 위에 오늘 할 것 하나만 올려 둬. 폰은 다른 방에. 처음 5분만 버티면 머리가 알아서 따라와.'],
    ],
    gifts: [[3, 'gel', 2, '책 사이에 끼워 둔 말린 젤이야. 펫 간식으로 딱이지.'], [7, 'crystal_korean', 2, '오래된 사전에서 나온 결정이야. 너한테 더 필요할 것 같아.']],
    tips: [
      '목표 시간은 “조금 아쉬운” 정도가 좋아. 매일 채울 수 있어야 연속 기록이 쌓이거든.',
      '모닥불에서 주제를 적고 시작해 봐. “수학 공부”보다 “이차함수 연습문제 10개”가 훨씬 잘 끝나.',
      '외운 건 자기 전에 한 번, 다음 날 아침에 한 번 더 봐. 그게 제일 오래 남아.',
      '어려운 과목은 하루 중 머리가 맑은 시간에 먼저 해. 쉬운 건 피곤할 때 해도 돼.',
      '틀린 문제는 다시 풀 날짜를 정해 두면 돼. 3일 뒤에 다시 풀면 진짜 내 것이 돼.',
      '셀프 퀘스트는 하루 3개까지야. 많이 만드는 것보다 다 끝내는 게 더 멋져.',
      '요약 정리는 교과서를 덮고 기억나는 것부터 써 봐. 빈 곳이 바로 다시 볼 곳이야.',
    ],
  },
  npc_toby: {
    name: '시계공 토비', kind: 4, title: '마을 시계 수리공', emote: 'idea', sheet: 'npc_toby',
    intro: '어이, 왔구나! 나는 토비, 마을 시계는 다 내가 고쳐. 모닥불 타이머도 내가 맞춰 둔 거라고!',
    talk: [
      '시계는 거짓말을 안 해. 30분은 언제나 30분이지. 문제는 그 30분 동안 네가 뭘 하느냐야!',
      '이 고글? 작은 톱니를 볼 때 써. 공부할 때도 작은 데부터 보면 큰 게 보여.',
      '루아는 내가 시끄럽대. 근데 루아 도서관 벽시계도 내가 고쳐 줬거든? 흥.',
      '모닥불 타이머가 멈추는 건 고장이 아니야. 네가 자리를 떠서 그래. 시계는 정직하다니까.',
      '나도 예전엔 미루기 버섯한테 자주 졌어. 그래서 시작 시간을 정해 두고 종이 울리면 무조건 앉았지.',
    ],
    ask: [
      ['타이머는 몇 분이 좋아요?', '처음엔 30분! 끝까지 해냈다는 느낌이 제일 중요해. 일주일 연속 성공하면 45분, 그다음 60분으로 늘려.'],
      ['쉬는 시간엔 뭐 해요?', '눈 감고 스트레칭, 물 한 잔, 창밖 보기. 폰은 안 돼! 5분 쉬려다 50분 사라지는 마법을 봤거든.'],
      ['언제 공부하는 게 좋아요?', '매일 같은 시간에 시작하는 게 최고야. 시계처럼! 몸이 그 시간을 기억하면 앉는 게 쉬워져.'],
    ],
    gifts: [[3, 'copper', 3, '시계 고치다 남은 구리야. 작업대에서 쓸 수 있을걸?'], [7, 'iron', 2, '특별히 아끼던 철 부품이야. 좋은 무기 만들어!']],
    tips: [
      '30분 타이머로 시작해 봐. 익숙해지면 45분, 60분으로 늘리면 돼.',
      '공부가 끝나면 5분 쉬기를 꼭 눌러. 쉬는 것도 실력이야.',
      '타이머 도중에 폰을 보면 시계가 알아챈다고. 알림은 잠깐 꺼 두자.',
      '같은 과목만 오래 하면 지쳐. 두 번째 타이머는 다른 과목으로 바꿔 봐.',
      '시작이 제일 어려워. 일단 모닥불 앞에 앉기만 해도 반은 한 거야.',
      '저녁 9시 전에 오늘 목표의 반을 채우면 마음이 훨씬 편해.',
      '주말엔 60분짜리 하나로 길게 집중해 봐. 게이지도 크게 차.',
    ],
  },
});

/** Friendship with a town NPC: +1 for the first talk of each day, up to NPC_BOND_MAX. */
export const NPC_BOND_MAX = 10;
/**
 * Records today's talk. state = {bond, day, got:[levels]} (changed in place).
 * @returns {{first:boolean, gift:null|[number,string,number,string]}} gift = [level, material, count, line] newly reached
 */
export function talkToNpc(npcId, state, day) {
  const n = TIP_NPCS[npcId];
  if (!n || state.day === day) return { first: false, gift: null };
  state.day = day; state.bond = Math.min(NPC_BOND_MAX, (state.bond ?? 0) + 1); state.got ??= [];
  const gift = n.gifts.find(([lv]) => state.bond >= lv && !state.got.includes(lv)) ?? null;
  if (gift) state.got.push(gift[0]);
  return { first: true, gift };
}

/** The tip an NPC gives on a day (day = any whole day number). */
export function tipFor(npcId, day) {
  const n = TIP_NPCS[npcId];
  if (!n) return '';
  return n.tips[((day % n.tips.length) + n.tips.length) % n.tips.length];
}

/**
 * 세라 킴 박사's master buffs. Once a day, after today's goal or every teacher quest is done,
 * the student picks one of three; it lasts the rest of that day for field and dungeon runs.
 */
export const MASTER_BUFFS = Object.freeze([
  { id: 'time', name: '집중의 모래시계', desc: '탐험 시간 +60초', seconds: 60 },
  { id: 'power', name: '박사님의 응원', desc: '공격력 +1', attack: 1 },
  { id: 'guard', name: '보호막 노트', desc: '하트 +1', hearts: 1 },
  { id: 'luck', name: '꼼꼼한 정리', desc: '상자·바위에서 재료 +1', loot: 1 },
]);

/** The three buffs offered on a day (rotates so a different one is left out each day). */
export function buffOffer(day) {
  const skip = ((day % MASTER_BUFFS.length) + MASTER_BUFFS.length) % MASTER_BUFFS.length;
  return MASTER_BUFFS.filter((_, i) => i !== skip);
}

/**
 * Can the student receive today's buff?
 * @param {{goal:number, studied:number, questStates:number[]}} s questStates: 2 = done
 * @returns {{ok:boolean, why:string}}
 */
export function buffReady({ goal, studied, questStates }) {
  if (goal > 0 && studied >= goal) return { ok: true, why: '오늘 목표 달성' };
  if (questStates.length > 0 && questStates.every((q) => q === 2)) return { ok: true, why: '오늘 숙제 모두 완료' };
  const left = goal > 0 ? Math.max(0, goal - studied) : 0;
  return { ok: false, why: goal > 0 ? `오늘 목표까지 ${left}분 남았어요. 아니면 선생님 숙제를 모두 끝내도 돼요.` : '오늘 목표를 정하고 채우면 받을 수 있어요.' };
}

/** Today's chosen buff ({id,...} from MASTER_BUFFS) or null. saved = {day, id}. */
export function activeBuff(saved, today) {
  if (!saved || saved.day !== today) return null;
  return MASTER_BUFFS.find((b) => b.id === saved.id) ?? null;
}

/** Stat extra from a buff, shaped like gradeCave.sumBonus plus loot. */
export function buffBonus(buff) {
  return { speed: 0, attack: buff?.attack ?? 0, seconds: buff?.seconds ?? 0, hearts: buff?.hearts ?? 0, loot: buff?.loot ?? 0 };
}

/** Study minutes an egg needs in the nest before it hatches. */
export const HATCH_MINUTES = 300;

/** Pets that hatch from cave eggs, by egg tier. sheet = sprite-gen sheet name. */
export const HATCHED_PETS = Object.freeze({
  starter: { name: '새싹 펫', sheet: 'word_pet', seconds: 10 },
  rare: { name: '단어 펫', sheet: 'word_pet_v2', seconds: 20 },
  epic: { name: '회화 펫', sheet: 'talk_pet', seconds: 30 },
  legend: { name: '원어민 펫', sheet: 'native_pet', seconds: 45 },
});

/**
 * Hatch progress of an egg put in the nest.
 * @param {{start:number}} slot nest slot (start = total study minutes when it was put in)
 * @param {number} totalNow total study minutes now
 * @returns {{done:number, need:number, ready:boolean, pct:number}}
 */
export function hatchProgress(slot, totalNow, need = HATCH_MINUTES) {
  const done = Math.max(0, Math.min(need, totalNow - (slot?.start ?? totalNow)));
  return { done, need, ready: done >= need, pct: Math.round((done / need) * 100) };
}

/** The starter egg every student gets at the nest hatches sooner. */
export const STARTER_HATCH_MINUTES = 60;

/** Sections of a field run that have a save stone (waystone). */
export const WAYSTONE_SECTIONS = Object.freeze([3, 5]);
