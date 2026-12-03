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
