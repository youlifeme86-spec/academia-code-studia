// Words shown in the lab and the room's 도감: notices, update notes, pet list, dungeon guide.
// Later the teacher's own notices come from the server (Google Sheets); these are the built-in ones.

/** Built-in notices from 세라 킴 박사. Newest first. */
export const NOTICES = [
  { date: '12월 1일', title: '시험의 동굴이 생겼어요', body: '중간·기말 점수를 선생님이 넣고 인증하면 2주 동안 마을 왼쪽 위 동굴이 열려요. 국어·영어·수학 80점 이상이면 레어 던전, 지난 시험보다 10점 이상 오르면 준레어 던전에 들어갈 수 있어요.' },
  { date: '12월 1일', title: '공부는 모닥불 앞에서', body: '집중 타이머가 마을 가운데 모닥불로 옮겨졌어요. 모닥불 앞에 앉아 과목과 시간을 고르면 돼요. 중간에 일어나면 타이머가 처음으로 돌아가요.' },
  { date: '12월 1일', title: '출석 선물 상자', body: '연구소에 오면 하루 한 번 선물 상자를 열 수 있어요. 매일 오면 7일째에 보스 정수가 들어 있어요.' },
];

/** Game update notes. Newest first. */
export const UPDATES = [
  { ver: 'v1.5', date: '12월 2일', items: ['캐릭터 고르기: 신입 남·여, 무협 검객 서단휘, 에이전트 7명 중에서 골라요', '머리색 15가지 (신입 남·여)', '파트너: 드론 또는 요정', '아지트 작업대 → 외형 바꾸기로 언제든 다시 골라요', '오프닝 스토리 8컷 (기록 탭에서 다시 보기)', '배경 음악: 오프닝 · 마을 · 숲길 · 아지트 · 보스 (오른쪽 ♪ 버튼으로 끄기)', '무기 6종 추가: 해머 · 창 · 활 · 지팡이 · 쌍단검 · 건틀릿 (나무 · 구리 · 철). 종류마다 사거리 · 공격 속도가 달라요'] },
  { ver: 'v1.4', date: '12월 1일', items: ['작업대에 장비창: 가운데 캐릭터, 양옆 장비 칸 6개 (날개 · 보물 칸 새로 생김), 기본 정보 · 전투 정보 표', '시험의 동굴 보물을 장착하면 능력치가 올라가요 (초록 숫자)', '칭호: 업적을 깨면 칭호가 생기고 트로피장에서 달 수 있어요', '제작 목록 · 가방 · 트로피 제목 앞에 아이콘'] },
  { ver: 'v1.3', date: '12월 1일', items: ['가방 · 도감 · 트로피를 아이콘 칸으로 바꿈 (누르면 설명 카드)', '스킬 도감 (탐험 레벨업 스킬 6가지)', '보물 도감 12칸'] },
  { ver: 'v1.2', date: '12월 1일', items: ['학생 집 → 나의 아지트, 방에 가구 추가 (가구를 누르면 기능이 열려요)', '모닥불 집중 타이머', '시험의 동굴 (레어 / 준레어 던전)', '연구소 안 차이안: 공지 · 출석 · 피드백 · 랭킹 · 업적 · 친구 메시지', '탐험 중에도 오늘 숙제 표시', '도감과 던전 가이드'] },
  { ver: 'v1.1', date: '12월 1일', items: ['유니티에서 만든 주인공 캐릭터 적용'] },
  { ver: 'v1.0', date: '12월 1일', items: ['웹 게임 첫 버전: 마을, 숲길 탐험, 주간·지역 보스, 작업대'] },
];

/** Pets and partners for the pet 도감. egg = comes from the grade cave. */
export const PETS = [
  { id: 'drone', name: '파트너 드론', from: '처음부터 함께해요', desc: '탐험할 때 머리 위를 따라다니며 길을 밝혀요.' },
  { id: 'egg_en', name: '단어 펫 알', from: '시험의 동굴 · 영어 레어 던전', desc: '공부 300분을 하면 부화해요 (부화는 다음 버전).', egg: true },
  { id: 'egg_en_epic', name: '반짝이는 회화 펫 알', from: '시험의 동굴 · 영어 에픽 던전', desc: '영어 90점 이상만 얻을 수 있어요.', egg: true },
  { id: 'egg_en_legend', name: '전설의 원어민 펫 알', from: '시험의 동굴 · 영어 레전드 던전', desc: '영어 100점의 증표.', egg: true },
];

/** Dungeon guide: where each dungeon is and how it opens. */
export const DUNGEON_GUIDE = [
  { name: '새싹 숲길 (1지역)', where: '마을 오른쪽 길', open: '포커스 게이지 30', drop: '구리 결정, 젤, 점토, 과목 결정' },
  { name: '망각의 성벽 (2지역)', where: '마을 오른쪽 길 → 탐험지 바꾸기', open: '장비 점수 1.00 + 1지역 보스 처치', drop: '철광석, 보스 정수' },
  { name: '주간 보스 · 폰 유혹 킹', where: '마을 아래쪽 던전 길', open: '매주 한 번, 게이지 40', drop: '보스 정수 4, 젤 3' },
  { name: '시험의 동굴 · 레어 던전', where: '마을 왼쪽 위 동굴', open: '국·영·수 80점 이상 + 선생님 인증, 2주 동안', drop: '국어 날개, 영어 펫 알, 수학 무기 (점수가 새겨져요)' },
  { name: '시험의 동굴 · 준레어 던전', where: '마을 왼쪽 위 동굴', open: '지난 시험보다 10점 이상 상승 + 선생님 인증', drop: '준레어 장신구 + 성적 상승 트로피' },
];

/** Example friends for the ranking and message screens until the server step adds real classmates. */
export const SAMPLE_FRIENDS = [
  { name: '별빛토끼', week: 640, streak: 9 },
  { name: '수학요정', week: 515, streak: 6 },
  { name: '새벽기차', week: 380, streak: 4 },
  { name: '라면한그릇', week: 210, streak: 2 },
];
