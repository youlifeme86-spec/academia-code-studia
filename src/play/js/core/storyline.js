// Story layer beyond the chapters (story doc v1, step 1, 2026-12-07):
//   - meeting unlocks: an agent's look opens on the select screen once the student met them in the story
//   - 모닥불 대화: one short talk after the daily goal is reached
//   - 인연: +1 per goal day for each met agent in today's AI party; acts open at BOND_ACT_NEED
//   - 잃어버린 페이지: lore pages found as chapter parts are seen
// Pure data + state helpers (state lives in D.story, created by chapters.newStoryState).

import { newStoryState } from './chapters.js';

/** Bodies open from the start. */
export const BASE_BODIES = ['hero_m', 'hero_f'];

/** Where each agent is met: a story seen-key ('open' = the opening). */
export const MEET_AT = Object.freeze({
  pico: 'open', kang_doyun: 'r2in', loki: 'r2mid', han_seoyun: 'r3in', wuxia: 'r3mid',
  yoon_harin: 'r4in', baek_soyul: 'r5in', ma_dohyun: 'r6in',
});

/** Short name of the place for a seen-key, for '2장에서 만나요'. */
export const meetLabel = (key) => (key === 'open' ? '오프닝' : `${key.match(/^r(\d+)/)?.[1] ?? '?'}장`);

/**
 * Repairs a saved story state (older saves only had seen). Saves that already picked a look and
 * played the opening keep their body: it counts as met, so nobody loses a look they chose.
 */
export function fixStory(st, look) {
  const f = newStoryState(), s = { ...f, ...(st ?? {}) };
  for (const k of ['seen', 'met']) if (!Array.isArray(s[k])) s[k] = [];
  if (!s.bond || typeof s.bond !== 'object') s.bond = {};
  if (!s.fire || !Array.isArray(s.fire.seen)) s.fire = f.fire;
  if (typeof s.bondDay !== 'number') s.bondDay = -1;
  if (!Array.isArray(s.bondSeen)) s.bondSeen = [];
  if (look?.picked) {
    if (!s.seen.includes('open')) s.seen.push('open');
    if (look.body && !BASE_BODIES.includes(look.body) && !s.met.includes(look.body)) s.met.push(look.body);
  }
  return s;
}

/** True when the body can be picked on the select screen. */
export function isBodyOpen(id, st) {
  if (BASE_BODIES.includes(id)) return true;
  return !!st && (st.met.includes(id) || (MEET_AT[id] != null && st.seen.includes(MEET_AT[id])));
}

/** Bodies that a seen-key opens (for the '새 외형이 열렸어요' toast). */
export const bodiesMetAt = (key) => Object.keys(MEET_AT).filter((id) => MEET_AT[id] === key);

/** Marks a story key as seen (opening etc.); returns true when it was new. */
export function markSeen(st, key) {
  if (st.seen.includes(key)) return false;
  st.seen.push(key); return true;
}

// ---------- 모닥불 대화 ----------

/**
 * Talks after the daily goal. need = seen-key that must be seen first ('' = always).
 * Cards use the talk-box shape of chapters.js (who, face, text, choices).
 */
export const CAMPFIRE_TALKS = Object.freeze([
  { id: 'partner1', need: '', cards: [
    { who: '{partner}', face: 'partner', text: '{name}, 오늘 끝까지 앉아 있었지. 나 그거 다 봤다?',
      choices: [
        { label: '힘들었어', reply: { who: '{partner}', face: 'partner', text: '힘든데 해냈으니까 더 대단한 거야. 오늘은 푹 쉬어.' } },
        { label: '별거 아냐', reply: { who: '{partner}', face: 'partner', text: '별거 맞거든! 내일도 여기서 기다릴게.' } },
      ] }] },
  { id: 'pico1', need: 'open', cards: [
    { who: '피코 B-12', face: 'pico_b12', text: '삐빅! 오늘 불꽃 진짜 많이 모았다. 시계탑 종이 아주 살짝 떨렸어. 나만 느꼈나?' }] },
  { id: 'sera1', need: 'open', cards: [
    { who: '세라 킴 박사', face: 'chaian', text: '불꽃은 오래 타는 것보다 매일 켜지는 게 중요해. …나는 그걸 너무 늦게 알았지.' }] },
  { id: 'lumi1', need: 'r1in', cards: [
    { who: '견습생 루미', face: 'lumi', text: '지도에 오늘 간 길을 그려 넣었어. 조금씩 넓어지는 게 보여. 너도 그렇지?' }] },
  { id: 'toby1', need: 'r1end', cards: [
    { who: '시계공 토비', face: 'npc_toby', text: '시계는 한 번에 고쳐지지 않아. 톱니 하나씩이지. 오늘 네 몫의 톱니는 끼웠다.' }] },
  { id: 'kang1', need: 'r2in', cards: [
    { who: '강도윤', face: 'kang_doyun', text: '…오늘도 왔네. 그거면 돼. 매일 오는 게 제일 어려운 거야.' }] },
  { id: 'loki1', need: 'r2mid', cards: [
    { who: '로키 R-07', face: 'loki_r07', text: '오늘의 기록: {name}, 목표 달성. 뜻은… "잘했다". 맞습니까?',
      choices: [
        { label: '맞아', reply: { who: '로키 R-07', face: 'loki_r07', text: '기록했습니다. 이번에는 뜻까지 함께.' } },
        { label: '정답!', reply: { who: '로키 R-07', face: 'loki_r07', text: '정답. 이 단어, 마음에 듭니다.' } },
      ] }] },
]);

/**
 * Today's campfire talk, or null when one was already shown today. Unseen talks come first (in
 * order); after all were seen they repeat by day. Marks it as shown.
 */
export function takeCampfireTalk(st, day) {
  if (!st || st.fire.day === day) return null;
  const ok = CAMPFIRE_TALKS.filter((t) => !t.need || st.seen.includes(t.need));
  if (!ok.length) return null;
  const t = ok.find((x) => !st.fire.seen.includes(x.id)) ?? ok[((day % ok.length) + ok.length) % ok.length];
  st.fire.day = day;
  if (!st.fire.seen.includes(t.id)) st.fire.seen.push(t.id);
  return t;
}

// ---------- 인연 ----------

/** 인연 needed for acts 1, 2, 3. */
export const BOND_ACT_NEED = [3, 6, 10];

/**
 * Bond acts per agent. reward: title (wearable 칭호), keepsake (stands on the 아지트 shelf),
 * aura (a glow under the student's feet while they wear that agent's look). Cards use the chapter card shape.
 */
export const BONDS = Object.freeze({
  kang_doyun: { name: '강도윤', acts: [
    { title: '혼자 지키는 성벽', reward: { title: '성벽의 이웃' }, cards: [
      { bg: 'stone', pics: [{ sheet: 'kang_doyun', x: 50, y: 92, h: 50 }], who: '', text: '밤의 망각의 성벽. 강도윤이 혼자서 균열을 막고 있다.' },
      { bg: 'stone', pics: [{ sheet: 'kang_doyun', x: 64, y: 92, h: 46, flip: true }, { hero: true, x: 30, y: 92, h: 42 }],
        who: '강도윤', face: 'kang_doyun', text: '…또 왔어? 여긴 나 혼자서도 돼.',
        choices: [
          { label: '둘이 막으면 더 빨라', reply: { who: '강도윤', face: 'kang_doyun', text: '…둘? 그래, 왼쪽 균열부터 맡아.' } },
          { label: '그냥 옆에 있을게', reply: { who: '강도윤', face: 'kang_doyun', text: '…마음대로 해.' } },
        ] },
      { bg: 'night', pics: [{ sheet: 'kang_doyun', x: 40, y: 92, h: 44 }, { hero: true, x: 62, y: 92, h: 42, flip: true }], who: '', text: '균열 세 곳을 함께 막고 나니 하늘이 밝아 온다.' },
      { bg: 'day', pics: [{ sheet: 'kang_doyun', x: 50, y: 92, h: 50 }],
        who: '강도윤', face: 'kang_doyun', text: '혼자 할 때보다… 덜 무겁네. 고마워. 다음에도 부르면 갈게.' },
    ] },
    { title: '무너진 날의 진실', reward: { keepsake: { name: '낙서된 방패', icon: 'iron_armor' } }, cards: [
      { bg: 'stone', pics: [{ sheet: 'kang_doyun', x: 50, y: 92, h: 50 }],
        who: '강도윤', face: 'kang_doyun', text: '그날… 동생이 열이 많이 났어. 그래서 자리를 비웠지. 돌아와 보니 벽이 무너져 있더라.' },
      { bg: 'stone', pics: [{ sheet: 'chronos_wall', x: 66, y: 90, h: 50, flip: true }, { hero: true, x: 30, y: 92, h: 42 }],
        who: '이름 기록관 크로노스', text: '성벽 기록을 찾았다. 그 벽은 무너지기 한 달 전부터 금이 가 있었다. 하루 때문이 아니다.' },
      { bg: 'stone', pics: [{ sheet: 'kang_doyun', x: 64, y: 92, h: 46, flip: true }, { hero: true, x: 30, y: 92, h: 42 }],
        who: '강도윤', face: 'kang_doyun', text: '…진짜 그렇게 적혀 있어?',
        choices: [
          { label: '네 탓이 아니었어', reply: { who: '강도윤', face: 'kang_doyun', text: '…그렇구나. 몇 년을 내 탓인 줄 알았어.' } },
          { label: '돌아온 게 더 중요해', reply: { who: '강도윤', face: 'kang_doyun', text: '…그래. 돌아오긴 했지. 그건 내가 한 거야.' } },
        ] },
      { bg: 'day', pics: [{ sheet: 'kang_doyun', x: 50, y: 92, h: 50 }],
        who: '강도윤', face: 'kang_doyun', text: '이거, 내가 처음 들었던 방패야. 동생이 낙서를 해 놨어. 네 방에 둬 줘.' },
    ] },
    { title: '다시 오면 돼', reward: { title: '교대 보초', aura: '#6fb7ff' }, cards: [
      { bg: 'stone', pics: [{ sheet: 'kang_doyun', x: 40, y: 92, h: 46 }, { hero: true, x: 64, y: 92, h: 42, flip: true }], who: '', text: '성벽 위에 작은 초소가 생겼다. 문 옆에 이름표 두 개가 걸려 있다.' },
      { bg: 'stone', pics: [{ sheet: 'kang_doyun', x: 50, y: 92, h: 50 }],
        who: '강도윤', face: 'kang_doyun', text: '교대 보초 자리를 만들었어. 혼자 다 막으려다 또 무너지면 안 되니까. 첫 교대자는 너야.' },
      { bg: 'night', pics: [{ sheet: 'kang_doyun', x: 40, y: 92, h: 44 }, { hero: true, x: 62, y: 92, h: 42, flip: true }],
        who: '강도윤', face: 'kang_doyun', text: '쉬었다 와도 돼. 며칠 비워도 돼. 다시 오기만 하면.' },
    ] },
  ] },
  loki: { name: '로키 R-07', acts: [
    { title: '고장 난 기억', reward: { title: '로키 전용 관객' }, cards: [
      { bg: 'day', pics: [{ sheet: 'loki_r07', x: 50, y: 92, h: 50 }], who: '', text: '로키가 마을 사람들의 말을 하나도 빠짐없이 따라 하고 있다.' },
      { bg: 'day', pics: [{ sheet: 'loki_r07', x: 64, y: 92, h: 46, flip: true }, { hero: true, x: 30, y: 92, h: 42 }],
        who: '로키 R-07', face: 'loki_r07', text: '제빵사: "빵 잘 구워졌다!" 사서 루아: "쉿." 피코: "삐빅!" …전부 기록했습니다.',
        choices: [
          { label: '그 말들이 무슨 뜻인데?', reply: { who: '로키 R-07', face: 'loki_r07', text: '오류. 기록은 있는데 뜻이 없습니다. 이상합니다.' } },
          { label: '대단한데?', reply: { who: '로키 R-07', face: 'loki_r07', text: '감사합니다. 그런데 사람들이 왜 웃는지는 모릅니다.' } },
        ] },
      { bg: 'day', pics: [{ sheet: 'loki_r07', x: 50, y: 92, h: 50 }],
        who: '로키 R-07', face: 'loki_r07', text: '{name}, 질문을 하나 기록해도 됩니까? "왜"라는 단어를 배우고 싶습니다.' },
    ] },
    { title: '이해 실험', reward: { keepsake: { name: '질문 상자', icon: 'chest' } }, cards: [
      { bg: 'day', pics: [{ sheet: 'loki_r07', x: 50, y: 92, h: 50 }], who: '로키 R-07', face: 'loki_r07', text: '실험 개시. 마을 사람 세 명에게 "왜 그렇게 합니까?"를 묻겠습니다.' },
      { bg: 'day', pics: [{ sheet: 'villager_baker', x: 40, y: 92, h: 46 }, { sheet: 'loki_r07', x: 66, y: 92, h: 44, flip: true }], who: '제빵사 모모', text: '아침에 빵 냄새가 나면 다들 웃잖아. 그래서 굽지!' },
      { bg: 'day', pics: [{ sheet: 'npc_lua', x: 40, y: 92, h: 46 }, { sheet: 'loki_r07', x: 66, y: 92, h: 44, flip: true }], who: '사서 루아', face: 'npc_lua', text: '조용해야 생각이 들리거든. 그래서 쉿 하는 거야.' },
      { bg: 'day', pics: [{ sheet: 'pico_b12', x: 40, y: 92, h: 44 }, { sheet: 'loki_r07', x: 66, y: 92, h: 44, flip: true }], who: '피코 B-12', face: 'pico_b12', text: '삐빅! 몰라! 근데 재밌어!' },
      { bg: 'day', pics: [{ sheet: 'loki_r07', x: 64, y: 92, h: 46, flip: true }, { hero: true, x: 30, y: 92, h: 42 }],
        who: '로키 R-07', face: 'loki_r07', text: '결론: 이유를 모르는 사람도 있습니다. 그런데도 계속합니다. …이해할 수 없습니다.',
        choices: [
          { label: '모르는 걸 아는 게 시작이야', reply: { who: '로키 R-07', face: 'loki_r07', text: '기록했습니다. "모름 = 시작". 이 상자에 질문을 모으겠습니다. 당신 방에 두세요.' } },
          { label: '우리도 다 몰라', reply: { who: '로키 R-07', face: 'loki_r07', text: '…안심이 됩니다. 이 상자에 질문을 모으겠습니다. 당신 방에 두세요.' } },
        ] },
    ] },
    { title: '처음 고른 이름', reward: { title: '로키의 첫 친구', aura: '#5fffe0' }, cards: [
      { bg: 'lab', pics: [{ sheet: 'loki_r07', x: 50, y: 92, h: 50 }], who: '', text: '로키가 연구소 명단 앞에 서 있다. 이름 칸에는 "R-07"이라고만 적혀 있다.' },
      { bg: 'lab', pics: [{ sheet: 'loki_r07', x: 64, y: 92, h: 46, flip: true }, { hero: true, x: 30, y: 92, h: 42 }],
        who: '로키 R-07', face: 'loki_r07', text: 'R-07은 연구소가 붙인 번호입니다. 오늘부터 명단에 "로키"라고 써 주세요.' },
      { bg: 'day', pics: [{ sheet: 'loki_r07', x: 50, y: 92, h: 50 }],
        who: '로키', face: 'loki_r07', text: '이 이름은 외운 게 아닙니다. 제가 고른 겁니다. 그 차이를, 이제는 압니다.' },
    ] },
  ] },
});

/** Marks a bond act as watched (rewards count from then on). Returns true when it was new. */
export function markBondSeen(st, id, act) {
  const k = `${id}.${act}`;
  st.bondSeen ??= [];
  if (st.bondSeen.includes(k)) return false;
  st.bondSeen.push(k); return true;
}

/** Rewards of the watched acts: {titles:[{id,name,desc}], keepsakes:[{name,icon}], auras:{bodyId: colour}}. */
export function bondRewards(st) {
  const out = { titles: [], keepsakes: [], auras: {} };
  for (const k of st?.bondSeen ?? []) {
    const [id, i] = k.split('.'), b = BONDS[id], a = b?.acts[+i];
    if (!a?.reward) continue;
    if (a.reward.title) out.titles.push({ id: `bond_${id}_${i}`, name: a.reward.title, desc: `${b.name} 인연 ${+i + 1}막 「${a.title}」을 봤어요` });
    if (a.reward.keepsake) out.keepsakes.push(a.reward.keepsake);
    if (a.reward.aura) out.auras[id] = a.reward.aura;
  }
  return out;
}

/** What an act gives, in words (for the 기록 tab and the end toast). */
export function bondRewardText(r) {
  if (!r) return '';
  return [r.title ? `칭호 [${r.title}]` : '', r.keepsake ? `아지트 장식 「${r.keepsake.name}」` : '', r.aura ? '그 요원 외형일 때 발밑 빛' : ''].filter(Boolean).join(' · ');
}

// ---------- 돌아온 수호자 ----------

/**
 * Region guardians that come back to town after their chapter ends. need = seen-key; scale = sheet
 * scale in town (boss sheets are large); lines rotate by day.
 */
export const GUARDIANS = Object.freeze({
  guard_warden: { name: '문지기 감시자', title: '마을 입구 문지기 · 1장의 수호자', sheet: 'gate_warden', need: 'r1end', scale: 0.42, lines: [
    '오늘도 시작했나? …그래, 그거면 통과다.',
    '시작하지 않은 시간은 노이즈가 된다. 나는 그걸 너무 오래 지켜봤지.',
    '숲에서 잃었던 정신을 네 덕에 되찾았다. 문은 내가 지키마.',
    '처음 한 걸음이 제일 무겁다. 두 번째부터는 다리가 기억한다.',
    '가면 쓴 자가 지나갔다. 숲 쪽이 아니라 성벽 쪽으로. 조심해라.',
  ] },
  guard_chronos: { name: '이름 기록관 크로노스', title: '칠판 옆 기록관 · 2장의 수호자', sheet: 'chronos_wall', need: 'r2end', scale: 0.36, lines: [
    '이름은 잊혀도 다시 불리면 돌아온다. 그래서 나는 적는다.',
    '오늘 칠판에 네 이름 옆 숫자가 늘었더군. 기록해 두었다.',
    '명부 끝의 지워진 이름… "루"로 시작한다. 누가 지웠는지는 아직 모른다.',
    '한 번 본 것을 다시 보는 자는 잊히지 않는다. 벽돌도, 사람도.',
    '세라 킴이라는 이름은 100년 전 명부에도 있다. 같은 글씨로.',
  ] },
});

/** True when a guardian has come back to town. */
export const guardianHere = (id, st) => !!GUARDIANS[id] && !!st?.seen?.includes(GUARDIANS[id].need);

/** Today's line of a guardian. */
export const guardianLine = (id, day) => { const l = GUARDIANS[id].lines; return l[((day % l.length) + l.length) % l.length]; };

/**
 * Counts one goal day for the met agents in today's party (once per day). Returns the acts that
 * just opened: [{id, act}] (act = 0-based index).
 */
export function addBondDay(st, partyIds, day) {
  if (!st || st.bondDay === day) return [];
  st.bondDay = day;
  const opened = [];
  for (const id of partyIds) {
    if (!isBodyOpen(id, st) || BASE_BODIES.includes(id)) continue;
    const n = (st.bond[id] ?? 0) + 1; st.bond[id] = n;
    const act = BOND_ACT_NEED.indexOf(n);
    if (act >= 0 && BONDS[id]?.acts[act]) opened.push({ id, act });
  }
  return opened;
}

/** Bond rows for the 기록 tab: [{id, name, bond, met, acts: [{title, open, need}]}]. */
export function bondList(st) {
  return Object.entries(BONDS).map(([id, b]) => ({
    id, name: b.name, bond: st?.bond?.[id] ?? 0, met: isBodyOpen(id, st),
    acts: BOND_ACT_NEED.map((need, i) => ({ title: b.acts[i]?.title ?? '준비 중', written: !!b.acts[i], need, open: !!b.acts[i] && (st?.bond?.[id] ?? 0) >= need, seen: !!st?.bondSeen?.includes(`${id}.${i}`), reward: b.acts[i]?.reward ?? null })),
  }));
}

// ---------- 잃어버린 페이지 ----------

/** Lore pages; a page is found once its seen-key is seen. */
export const LOST_PAGES = Object.freeze([
  { id: 'p1', after: 'r1in', title: '세라의 연구 노트 #1', text: '사람들은 배우는 데 너무 오래 걸린다. 시간을 건너뛰는 길이 있다면? 오늘 "지름길 장치" 설계를 시작했다.' },
  { id: 'p2', after: 'r1mid', title: '찢긴 지도 조각', text: '반듯한 글씨: "길은 먼저 간 사람이 표시하는 것. 동생이 따라올 수 있게, 화살표 셋."' },
  { id: 'p3', after: 'r1end', title: '감시자의 수첩', text: '시작한 사람만 통과시켜라. 시작하지 않은 시간은 노이즈가 된다. — 시계공 협회' },
  { id: 'p4', after: 'r2in', title: '세라의 연구 노트 #2', text: '장치가 완성됐다. 조수가 첫 실험을 자원했다. 결과는 내일 아침에 확인한다. 내일은 분명히 올 테니까.' },
  { id: 'p5', after: 'r2mid', title: '로키의 손상된 기록', text: '…록 7342: 박사님이 울고 있다. 시계탑 소리가 멈췄다. 시각 23시 59분. 기록 끝.' },
  { id: 'p6', after: 'r2end', title: '크로노스의 이름 명부', text: '명부 맨 끝에 지워진 이름이 하나 있다. 남은 글자는 "루"뿐. 누군가 일부러 지운 흔적이다.' },
]);

/** Pages found so far. */
export const pagesFound = (st) => LOST_PAGES.filter((p) => st?.seen?.includes(p.after));

/** The page a seen-key reveals, or null. */
export const pageAt = (key) => LOST_PAGES.find((p) => p.after === key) ?? null;
