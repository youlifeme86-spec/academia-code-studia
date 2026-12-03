# 아카데미아 웹 게임 (src/play)

학생이 휴대폰 링크로 여는 게임이에요. Unity 시제품 v5.1(마을, 숲길 7구간, 몬스터 5종, 보스 3종, 퀘스트, 타이머와 소리)을
HTML + JavaScript로 옮긴 버전이에요. 설치나 빌드가 필요 없어요.

- 주소: `https://youlifeme86-spec.github.io/academia-code-studia/play/` (main에 Merge하면 자동으로 바뀌어요)
- 선생님 확인용 테스트 도구: 주소 끝에 `?test=1`을 붙이면 나와요 (게이지 +100, 다음 날, 타이머 배속, 인증 수락).
- 아이폰: 사파리로 열기 → 공유 → **홈 화면에 추가**. 안드로이드: 크롬 메뉴 → **홈 화면에 추가**. 가로·세로 둘 다 돼요.
- 저장: 지금은 그 휴대폰의 그 브라우저 안에만 저장돼요. 다음 단계(앱스크립트 서버)에서 선생님 화면과 연결해요.

## 구조
- `js/core/` 게임 규칙 (게이지, 퀘스트, 장비, 지역, 맵 생성, 몬스터). 화면과 상관없어서 `tests/unit/`에서 테스트해요.
- `js/core/balance.js` 숫자를 바꾸는 곳 (목표 시간, 게이지, 탐험 비용, 보스 체력 등).
- `js/game/` 화면: `world.js` 마을·숲길·보스방, `app.js` 학생 집·타이머·연구소, `art.js` 코드로 그린 픽셀 그림, `audio.js` 타이머 음악.
- `assets/sprites/` Unity에서 내보낸 캐릭터 PNG를 넣는 곳 (안내는 그 폴더의 README).
- 글꼴: 나눔스퀘어라운드 (SIL Open Font License 1.1, `fonts/LICENSE-NanumSquareRound.txt`).

## 테스트
```
npm install
npm test
```
