// Chapter story (2026-12-07, story doc v1): every region is a chapter of the clock-tower story.
// Parts: intro (first time the student walks into that region's field), mid (first time they reach
// section 3 of that field, shown as a talk box over the game) and ending (first region boss win).
// The opening is chapter 0. Pure data + state helpers; game/story.js draws the cards.
//
// Card shape: {bg, pics, who, text, clock?, title?, face?, choices?}
//   pics    = [{sheet|hero|partner|building, x, y, h, flip, filter}] in % of the stage
//   face    = sheet key shown in the talk box ('hero' / 'partner' for the student's picks)
//   choices = [{label, reply: {who, text, face?}}] — a choice only changes the next line, never the plot
// {name} / {partner} are filled with the student's character name and partner name.

/** 견습생 루미 is drawn with the 신입 (여) cardigan outfit sheet until her own sheet exists. */
export const LUMI = { sheet: 'hero_f_cardigan', filter: '' };
/** The masked rival 공백 is a black silhouette until revealed in chapter 6. */
/** 톱니 기사 벨로크 has no sheet of its own yet: the exam golem, rusted (same tint as the boss fight in world.js). */
export const BELLOC_TINT = 'sepia(1) saturate(3.2) hue-rotate(-28deg) brightness(0.62) contrast(1.35)';
/** 물그림자 여왕 리플라 copies the student: their own look, turned to water (also the boss fight and town guardian). */
export const RIPPLA_TINT = 'grayscale(1) sepia(1) hue-rotate(165deg) saturate(2.6) brightness(1.05) drop-shadow(0 0 6px #7fd8ff)';

export const MASK = { sheet: 'hero_base', filter: 'brightness(0) drop-shadow(0 0 6px #b06bff)' };

const lumi = (x, y, h, flip) => ({ ...LUMI, x, y, h, flip });

/** Chapters by region. intro/mid/ending = card lists. */
export const CHAPTERS = Object.freeze([
  {
    region: 1, title: '1장 · 새싹 숲길',
    intro: [
      { bg: 'forest', pics: [{ hero: true, x: 34, y: 92, h: 44 }, { partner: true, x: 54, y: 56, h: 24, flip: true }],
        who: '', text: '마을 동쪽, 새싹 숲길. 처음 무언가를 시작하려던 마음들이 씨앗처럼 묻혀 있는 숲이다.' },
      { bg: 'forest', pics: [{ hero: true, x: 30, y: 92, h: 42 }, lumi(66, 92, 42, true)],
        who: '견습생 루미', face: 'lumi', text: '거기 너! 새로 온 연구원이지? 난 루미, 지도 그리는 견습생이야. 사람을 좀 찾고 있어.',
        choices: [
          { label: '누굴 찾는데?', reply: { who: '견습생 루미', face: 'lumi', text: '우리 오빠. 이 섬 어딘가에 있을 거야. 지도를 다 그리면 찾을 수 있겠지?' } },
          { label: '같이 올라가자', reply: { who: '견습생 루미', face: 'lumi', text: '좋아! 몬스터는 네가 맡아. 길은 내가 맡을게.' } },
        ] },
      { bg: 'forest', pics: [{ sheet: 'noise_slime', x: 30, y: 86, h: 26 }, { sheet: 'noise_slime', x: 52, y: 88, h: 22, flip: true }, { sheet: 'sleepy_bat', x: 74, y: 46, h: 24 }],
        who: '세라 킴 박사', face: 'chaian', text: '노이즈 슬라임은 쓰이지 못한 시간이 썩어서 생겨. 하나는 약해도 쌓이면 길을 막아.' },
      { bg: 'red', pics: [{ sheet: 'gate_warden', x: 50, y: 92, h: 64 }],
        who: '세라 킴 박사', face: 'chaian', text: '숲 꼭대기의 감시자는 원래 조각을 지키던 수호자야. 노이즈에 먹혔지만, 이기면 정신을 차릴 거야.' },
      { bg: 'night', pics: [{ hero: true, x: 40, y: 92, h: 44 }, { building: 'campfire', x: 64, y: 92, h: 24 }],
        who: '{partner}', face: 'partner', text: '{name}, 모닥불에서 모아 온 불꽃이 전부 힘이 돼. 한 칸씩 올라가 보자!' },
    ],
    mid: [
      { who: '견습생 루미', face: 'lumi', text: '잠깐! 이 나무에 화살표 세 개가 새겨져 있어. 오빠가 쓰던 표시야!',
        choices: [
          { label: '정말?', reply: { who: '견습생 루미', face: 'lumi', text: '응. 오빠는 늘 먼저 가서 표시를 남겼어. 기다려 주진 않았지만.' } },
          { label: '더 올라가 보자', reply: { who: '견습생 루미', face: 'lumi', text: '응! 표시가 위쪽으로 이어져 있어.' } },
        ] },
      { who: '{partner}', face: 'partner', text: '{name}, 위쪽에서 큰 노이즈가 느껴져. 조심해!' },
    ],
    ending: [
      { bg: 'red', pics: [{ sheet: 'gate_warden', x: 64, y: 92, h: 60, flip: true }, { hero: true, x: 30, y: 92, h: 42 }],
        who: '첫 관문의 감시자', text: '…버텼군. 시작했다는 증거, 분명히 보았다. 나는… 무엇을 지키고 있었지?' },
      { bg: 'fog', pics: [{ ...MASK, x: 64, y: 70, h: 40, flip: true }, { hero: true, x: 28, y: 92, h: 40 }],
        who: '???', text: '늦었네, 새 연구원. 첫 조각은 양보하지. 다음엔 내가 먼저야.' },
      { bg: 'forest', pics: [lumi(40, 92, 44)],
        who: '견습생 루미', face: 'lumi', text: '방금 그 가면 쓴 사람… 목도리가 어디서 많이 본 건데. 기분 탓이겠지?' },
      { bg: 'day', pics: [{ sheet: 'npc_toby', x: 40, y: 92, h: 46 }, { building: 'lab', x: 74, y: 86, h: 50 }],
        who: '시계공 토비', face: 'npc_toby', text: '조각 하나 끼웠다! 들었냐? 시계탑 종이 100년 만에 울렸어.' },
      { bg: 'lab', pics: [{ sheet: 'chaian', x: 66, y: 90, h: 46, flip: true }, { hero: true, x: 34, y: 92, h: 42 }],
        who: '세라 킴 박사', face: 'chaian', text: '감시자는 이제 마을 입구를 지켜 줄 거야. 다음은 망각의 성벽. 장비 평균이 2가 되면 길이 열려.' },
    ],
  },
  {
    region: 2, title: '2장 · 망각의 성벽',
    intro: [
      { bg: 'stone', pics: [{ sheet: 'chronos_wall', x: 62, y: 88, h: 62, flip: true }, { hero: true, x: 26, y: 92, h: 40 }],
        who: '', text: '배웠지만 다시 보지 않은 것들은 벽돌이 된다. 그렇게 쌓인 벽, 망각의 성벽.' },
      { bg: 'stone', pics: [{ sheet: 'kang_doyun', x: 64, y: 92, h: 46, flip: true }, { hero: true, x: 30, y: 92, h: 42 }],
        who: '강도윤', face: 'kang_doyun', text: '…새로 온 연구원? 여긴 내가 지켜. 혼자서도 돼.',
        choices: [
          { label: '같이 지키자', reply: { who: '강도윤', face: 'kang_doyun', text: '…마음대로 해. 대신 뒤처지지 마.' } },
          { label: '왜 혼자야?', reply: { who: '강도윤', face: 'kang_doyun', text: '한 번 자리를 비웠다가 벽이 무너졌어. 그 뒤로는 혼자 해.' } },
        ] },
      { bg: 'lab', pics: [{ sheet: 'chaian', x: 50, y: 90, h: 50 }],
        who: '세라 킴 박사', face: 'chaian', text: '성벽의 주인 크로노스는 사람들의 이름을 지키던 수호자야. 너무 오래 서 있다가 지키는 이유를 잊었어.' },
      { bg: 'stone', pics: [{ sheet: 'procrastination_mushroom', x: 30, y: 88, h: 28 }, { sheet: 'alert_bee', x: 66, y: 44, h: 24, flip: true }],
        who: '{partner}', face: 'partner', text: '여기 몬스터는 더 끈질겨. 그래도 한 번 가 본 길은 두 번째가 훨씬 쉬워!' },
    ],
    mid: [
      { who: '', text: '성벽 틈에서 지지직 소리가 난다. 돌 사이에 로봇 하나가 끼어 있다.' },
      { who: '로키 R-07', face: 'loki_r07', text: '기록 재생: "어서 와." "고마워." "그게 왜?" …오류. 마지막 말의 뜻을 찾을 수 없습니다.',
        choices: [
          { label: '괜찮아, 같이 찾자', reply: { who: '로키 R-07', face: 'loki_r07', text: '…"같이". 기록했습니다. 뜻은 나중에 알려 주세요.' } },
          { label: '너 누구야?', reply: { who: '로키 R-07', face: 'loki_r07', text: '로키 R-07. 연구소 작전 로봇. 그 밖의 기록은… 망가졌습니다.' } },
        ] },
      { who: '강도윤', face: 'kang_doyun', text: '로봇은 내가 들게. 너는 앞으로 가.' },
    ],
    ending: [
      { bg: 'stone', pics: [{ sheet: 'chronos_wall', x: 62, y: 90, h: 54, flip: true }, { hero: true, x: 30, y: 92, h: 42 }],
        who: '망각의 성벽 크로노스', text: '나는… 무엇을 지키고 있었더라. 아, 이름이었지. 사람들의 이름.' },
      { bg: 'stone', pics: [{ sheet: 'chaian', x: 50, y: 70, h: 36, filter: 'sepia(1) brightness(0.8)' }],
        who: '', text: '무너진 성벽 안쪽에 오래된 벽화가 드러났다. 일곱 수호자, 그리고 흰 가운을 입은 여자.' },
      { bg: 'stone', pics: [{ hero: true, x: 40, y: 92, h: 44 }, { partner: true, x: 60, y: 56, h: 24, flip: true }],
        who: '{name}', face: 'hero', text: '이 얼굴… 세라 킴 박사님이잖아? 100년 전 그림인데, 어떻게?' },
      { bg: 'stone', pics: [{ sheet: 'kang_doyun', x: 36, y: 92, h: 44 }, { sheet: 'loki_r07', x: 64, y: 92, h: 44, flip: true }],
        who: '강도윤', face: 'kang_doyun', text: '…다음에도 부르면 와 줄게. 로키도 같이.' },
      { bg: 'lab', pics: [{ sheet: 'chaian', x: 66, y: 90, h: 46, flip: true }],
        who: '세라 킴 박사', face: 'chaian', text: '두 번째 조각이구나, 고생했어. …벽화? 다음 이야기는 녹슨 톱니 도시에서 하자.' },
    ],
  },
  {
    region: 3, title: '3장 · 녹슨 톱니 도시',
    intro: [
      { bg: 'rust', pics: [{ sheet: 'exam_golem', filter: BELLOC_TINT, x: 64, y: 88, h: 60, flip: true }, { hero: true, x: 28, y: 92, h: 40 }],
        who: '', text: '녹슨 톱니 도시. 끝내지 못한 기계들이 멈춘 채 녹슬어 가는 곳. 마무리되지 못한 것들은 모두 여기로 흘러온다.' },
      { bg: 'rust', pics: [{ sheet: 'han_seoyun', x: 64, y: 92, h: 46, flip: true }, { hero: true, x: 30, y: 92, h: 42 }],
        who: '한서윤', face: 'han_seoyun', text: '거기 멈춰. 다리 아직 안 끝났어. …이음새가 0.3밀리 틀어졌거든.',
        choices: [
          { label: '건너 봐도 돼?', reply: { who: '한서윤', face: 'han_seoyun', text: '안 돼. 완벽하지 않으면 무너질지도 몰라. …아마도.' } },
          { label: '몇 번째 짓는 거야?', reply: { who: '한서윤', face: 'han_seoyun', text: '마흔일곱 번째. 이번엔 진짜 완벽하게 할 거야.' } },
        ] },
      { bg: 'lab', pics: [{ sheet: 'chaian', x: 50, y: 90, h: 50 }],
        who: '세라 킴 박사', face: 'chaian', text: '톱니 기사 벨로크는 이 도시의 다리를 지키던 수호자야. 끝까지 해낸 것만 건너게 했지. 지금은… 아무것도 못 건너게 해.' },
      { bg: 'rust', pics: [lumi(40, 92, 44)],
        who: '견습생 루미', face: 'lumi', text: '이상해. 지도에 다리가 하나도 안 그려져. 오빠는 여길 어떻게 지나갔지?' },
      { bg: 'rust', pics: [{ hero: true, x: 40, y: 92, h: 44 }, { partner: true, x: 60, y: 56, h: 24, flip: true }],
        who: '{partner}', face: 'partner', text: '{name}, 여기 몬스터는 단단해. 철 장비를 맞춰 온 보람이 있겠다!' },
    ],
    mid: [
      { who: '', text: '멈춘 톱니 사이로 바람이 분다. 누군가 부채를 한 번 휘두르자, 녹슨 문이 덜컹 열렸다.' },
      { who: '서단휘', face: 'hero_wuxia', text: '길 막혔지? 지나가는 김에 열어 뒀어. 우리 쪽 시계도 멈췄거든.',
        choices: [
          { label: '어디서 왔어?', reply: { who: '서단휘', face: 'hero_wuxia', text: '동쪽 바다 건너 섬. 거기도 23시 59분이야. 원인을 찾으러 왔어.' } },
          { label: '고마워!', reply: { who: '서단휘', face: 'hero_wuxia', text: '인사는 됐어. 빚은 부채에 적어 둘게. 나중에 받으러 올 거야.' } },
        ] },
      { who: '한서윤', face: 'han_seoyun', text: '…다리도 없이 그냥 지나갔어? 저 사람, 무섭지도 않나.' },
    ],
    ending: [
      { bg: 'rust', pics: [{ sheet: 'exam_golem', filter: BELLOC_TINT, x: 64, y: 90, h: 56, flip: true }, { hero: true, x: 28, y: 92, h: 42 }],
        who: '톱니 기사 벨로크', text: '완벽하지 않은 다리인데… 너는 건넜구나. 흔들려도, 건널 수는 있었던 건가.' },
      { bg: 'fog', pics: [{ ...MASK, x: 64, y: 70, h: 40, flip: true }, { hero: true, x: 28, y: 92, h: 40 }],
        who: '???', text: '이번엔 내가 먼저였어. 조각 반쪽은 가져가. 나머지 반은… 쓸 데가 있거든.' },
      { bg: 'rust', pics: [{ hero: true, x: 40, y: 92, h: 44 }, { partner: true, x: 60, y: 56, h: 24, flip: true }],
        who: '{name}', face: 'hero', text: '조각이 반으로 쪼개졌어…! 잠깐, 저 목도리 끝이 이상하게 짧은데?' },
      { bg: 'fog', pics: [lumi(40, 92, 44)],
        who: '견습생 루미', face: 'lumi', text: '…저 목도리, 내가 오빠 생일에 떠 준 거야. 한쪽 끝을 내가 실수로 짧게 떴거든. 설마… 오빠야?' },
      { bg: 'rust', pics: [{ sheet: 'han_seoyun', x: 36, y: 92, h: 44 }, { hero: true, x: 64, y: 92, h: 42, flip: true }],
        who: '한서윤', face: 'han_seoyun', text: '마흔일곱 번째 다리, 그냥 건너 볼게. 완벽하지 않아도. …너처럼.' },
      { bg: 'lab', pics: [{ sheet: 'chaian', x: 66, y: 90, h: 46, flip: true }, { sheet: 'npc_toby', x: 34, y: 92, h: 44 }],
        who: '세라 킴 박사', face: 'chaian', text: '반쪽 조각이라도 시계는 한 칸 움직였어. 벨로크는 마을에서 게시판을 지켜 주겠대. 다음은 쌍달 호수야.' },
    ],
  },
  {
    region: 4, title: '4장 · 쌍달 호수',
    intro: [
      { bg: 'lake', pics: [{ hero: true, x: 30, y: 92, h: 42 }, { hero: true, filter: RIPPLA_TINT, x: 66, y: 92, h: 46, flip: true }],
        who: '', text: '쌍달 호수. 하늘에 달이 둘 뜨는 곳. 하나는 진짜 달, 하나는 물에 비친 "조금 더 잘난" 달이다.' },
      { bg: 'lake', pics: [{ sheet: 'yoon_harin', x: 64, y: 92, h: 46, flip: true }, { hero: true, x: 30, y: 92, h: 42 }],
        who: '윤하린', face: 'yoon_harin', text: '쉿, 움직이지 마. 물속의 내가 그리는 중이야. 저쪽이 나보다 훨씬 잘 그려.',
        choices: [
          { label: '그건 그냥 그림자잖아', reply: { who: '윤하린', face: 'yoon_harin', text: '그림자가 나보다 잘 그리면, 나는 뭐가 되는데?' } },
          { label: '너는 뭘 그리는데?', reply: { who: '윤하린', face: 'yoon_harin', text: '…요즘은 아무것도. 저쪽을 따라 그리다가 붓을 놓았어.' } },
        ] },
      { bg: 'lab', pics: [{ sheet: 'chaian', x: 50, y: 90, h: 50 }],
        who: '세라 킴 박사', face: 'chaian', text: '물그림자 여왕 리플라는 원래 호수에 비친 달을 지키던 수호자야. 지금은 비추는 모든 걸 한 걸음 앞서 베끼지.' },
      { bg: 'lake', pics: [lumi(40, 92, 44)],
        who: '견습생 루미', face: 'lumi', text: '벨로크가 그랬어. 가면 쓴 사람이 반쪽 조각을 들고 이쪽으로 왔대. …오빠라고 확신하는 건 아직 아니야.' },
      { bg: 'lake', pics: [{ hero: true, x: 40, y: 92, h: 44 }, { partner: true, x: 60, y: 56, h: 24, flip: true }],
        who: '{partner}', face: 'partner', text: '{name}, 물에 비친 네가 나보다 빨리 움직이는 것 같아. 기분 탓이겠지?' },
    ],
    mid: [
      { who: '', text: '호수 위에 또 하나의 네가 서 있다. 장비는 더 반짝이고, 걸음은 더 빠르다.' },
      { who: '???', text: '거울이랑 싸우지 마. 이길 수 없어. 나도 해 봤거든.',
        choices: [
          { label: '너, 루미 오빠지?', reply: { who: '???', text: '…지도 그리는 애한테 전해. 화살표는 이제 안 남긴다고.' } },
          { label: '그럼 어떻게 해?', reply: { who: '???', text: '어제 네가 어디 서 있었는지 봐. 거기서부터 재.' } },
        ] },
      { who: '윤하린', face: 'yoon_harin', text: '방금 그 사람… 물에 안 비쳤어. 그림자가 없는 사람도 있나?' },
    ],
    ending: [
      { bg: 'lake', pics: [{ hero: true, filter: RIPPLA_TINT, x: 64, y: 92, h: 60, flip: true }, { hero: true, x: 28, y: 92, h: 42 }],
        who: '물그림자 여왕 리플라', face: 'rippla', text: '나는 언제나 너보다 한 걸음 앞의 너. 그런데 너는… 어제의 너보다 한 걸음 앞이구나.' },
      { bg: 'lake', pics: [{ hero: true, x: 40, y: 92, h: 44 }, { partner: true, x: 60, y: 56, h: 24, flip: true }],
        who: '{name}', face: 'hero', text: '물에 비친 쪽이 더 앞에 있어도 괜찮아. 어제의 나는 저기 뒤에 있으니까.' },
      { bg: 'lake', pics: [{ sheet: 'yoon_harin', x: 50, y: 92, h: 50 }],
        who: '윤하린', face: 'yoon_harin', text: '…어제 그린 그림, 다시 꺼내 볼래. 그때보다 나아졌는지는 나만 알 수 있으니까.' },
      { bg: 'fog', pics: [{ sheet: 'chaian', x: 50, y: 80, h: 46, filter: 'sepia(1) hue-rotate(170deg) brightness(0.9)' }],
        who: '', text: '마지막 물결이 가라앉자 호수가 거울처럼 굳었다. 그 안에 100년 전, 정지의 밤이 비친다.' },
      { bg: 'fog', pics: [{ sheet: 'chaian', x: 50, y: 80, h: 46, filter: 'sepia(1) hue-rotate(170deg) brightness(0.9)' }],
        who: '', text: '거울 속 젊은 세라 킴이 커다란 장치의 스위치를 누른다. 시계탑의 바늘이 23시 59분에서 멈춘다.' },
      { bg: 'lake', pics: [{ hero: true, x: 40, y: 92, h: 44 }, lumi(64, 92, 42, true)],
        who: '{name}', face: 'hero', text: '…저 사람, 세라 킴 박사님?',
        choices: [
          { label: '직접 물어볼래', reply: { who: '견습생 루미', face: 'lumi', text: '응. 근데 박사님 얼굴, 저 거울 속이랑 하나도 안 변했어. 그게 더 무서워.' } },
          { label: '뭔가 이유가 있을 거야', reply: { who: '견습생 루미', face: 'lumi', text: '…그랬으면 좋겠다. 우리 오빠도, 박사님도.' } },
        ] },
      { bg: 'lab', pics: [{ sheet: 'chaian', x: 66, y: 90, h: 46, flip: true }, { hero: true, x: 34, y: 92, h: 42 }],
        who: '세라 킴 박사', face: 'chaian', text: '조각 하나 더. …호수에서 뭘 봤니? 아니, 지금은 말하지 않아도 돼. 잿빛 사구에서, 이번엔 내가 먼저 이야기할게.' },
    ],
  },
]);

/** The chapter for a region, or null when its story is not written yet. */
export const chapterOf = (region) => CHAPTERS.find((c) => c.region === region) ?? null;

/** A fresh story state (saved as D.story). See core/storyline.js for the other fields. */
export const newStoryState = () => ({ seen: [], met: [], bond: {}, bondDay: -1, bondSeen: [], fire: { day: -1, seen: [] } });

const SUFFIX = { intro: 'in', mid: 'mid', ending: 'end' };
/** The seen-key of a chapter part, e.g. 'r1in', 'r2mid'. */
export const partKey = (region, part) => `r${region}${SUFFIX[part]}`;

/**
 * The cards to play now, or null. part = 'intro' | 'mid' | 'ending'.
 * Marks the part as seen so it plays once.
 */
export function takeChapter(st, region, part) {
  const c = chapterOf(region);
  if (!c?.[part] || !st) return null;
  const k = partKey(region, part);
  if (st.seen.includes(k)) return null;
  st.seen.push(k);
  return c[part];
}

/** Cards of one part for replay (ignores seen). */
export const chapterCards = (region, part) => chapterOf(region)?.[part] ?? null;

const LABEL = { intro: '시작', mid: '중간', ending: '끝' };
/** Replay list for the 기록 tab: [{region, part, label, open}]. */
export function chapterList(st) {
  const seen = st?.seen ?? [];
  return CHAPTERS.flatMap((c) => ['intro', 'mid', 'ending'].filter((p) => c[p]).map((part) => ({
    region: c.region, part, label: `${c.title} ${LABEL[part]}`, open: seen.includes(partKey(c.region, part)),
  })));
}
