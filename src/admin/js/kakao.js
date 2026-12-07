// KakaoTalk texts the teacher copies (admin plan v2, section 말투). Students: 반말 with the character name.
// Parents: 존댓말, "자녀" only, never a name. {n} days away picks the line: the last row whose day count is reached.

/** [minimum days away, text] per audience. */
export const KAKAO = {
  student: [
    [1, '{char}, 어제 기록이 비어 있더라. 오늘 모닥불 30분만 켜고 가자. 게이지 채워 두면 숲길이 기다리고 있어.\n👉 입장하기 {link}'],
    [3, '{char}, {n}일째 접속이 없네. 노이즈 슬라임들이 마을 앞까지 왔대. 오늘 딱 한 판만 하고 가자.\n👉 입장하기 {link}'],
    [7, '{char}, 일주일 만이야. 혼내려는 거 아니고 그냥 걱정돼서 보내. 이번 주 숙제 하나만 같이 정하자. 답장 줘.\n👉 입장하기 {link}'],
  ],
  parent: [
    [1, '안녕하세요, 아카데미아 담당 선생님입니다. 자녀의 공부 기록이 {n}일째 없어 연락드려요. 오늘 저녁에 한 번만 들어가 보도록 말씀해 주세요.\n📊 자녀 기록 보기 {plink}'],
    [3, '안녕하세요, 아카데미아 담당 선생님입니다. 자녀의 공부 기록이 {n}일째 없어요. 오늘 30분만 해 보도록 응원 부탁드려요.\n📊 자녀 기록 보기 {plink}'],
    [7, '안녕하세요, 아카데미아 담당 선생님입니다. 자녀의 공부 기록이 일주일 넘게 없어 연락드려요. 다음 수업 전에 잠깐 통화 가능하실까요?\n📊 자녀 기록 보기 {plink}'],
  ],
};

/** The text for an audience ('student' | 'parent') and days away, with {char} {n} {link} {plink} filled. */
export function kakaoText(kind, days, vars) {
  const rows = KAKAO[kind];
  const row = rows.filter((r) => days >= r[0]).pop() ?? rows[0];
  return row[1].replace(/\{(\w+)\}/g, (_, k) => (k === 'n' ? String(days) : vars[k] ?? ''));
}

/** Entry note for a new account (pasted into KakaoTalk for the student). The password is shown once. */
export function entryNote({ id, pw, cname, link }) {
  return `[아카데미아 입장 안내]\n${cname}, 환영해! 아래로 들어와서 홈 화면에 추가해 두면 앱처럼 쓸 수 있어.\n👉 ${link}\n아이디: ${id}\n비밀번호: ${pw}\n비밀번호는 다른 사람한테 보여 주지 마.`;
}

/**
 * Consent request the teacher sends a parent before making the account (2026-12-07, user request).
 * 존댓말, plain words: what is kept, where, who sees it, how to stop. {link} = the game address.
 */
export function consentRequest({ link }) {
  return `[아카데미아 초대 · 이용 동의 요청]
안녕하세요, 담당 선생님입니다. 자녀의 공부 습관을 돕는 학습 게임 "아카데미아"를 함께 쓰려고 합니다.

📌 어떤 서비스인가요?
공부 타이머로 집중한 시간만큼 게임 속 캐릭터가 성장해요. 선생님이 낸 숙제를 확인하고, 보호자께는 공부 기록 리포트 링크를 따로 드려요.

📌 저장하는 정보
· 게임 캐릭터 이름 (실명은 쓰지 않아요)
· 학교 구분(중/고)과 학년
· 날짜별 공부 시간, 과목, 숙제 확인 여부
· 선생님이 입력하는 시험 점수 (국·영·수)

📌 보관과 공개
· 담당 선생님의 구글 시트에만 보관하고, 다른 곳에 주거나 팔지 않아요.
· 같은 반 친구들에게는 캐릭터 이름과 이번 주 공부 시간만 보여요.
· 그만두기를 원하시면 언제든 말씀해 주세요. 바로 모든 기록을 지워 드려요.

👉 초대 링크: ${link}

동의하시면 "동의합니다"라고 답장 부탁드립니다. 답장 받은 날짜로 계정을 만들어 드릴게요. 감사합니다.`;
}
