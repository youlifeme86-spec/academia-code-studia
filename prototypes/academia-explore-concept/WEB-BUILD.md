<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# 웹 버전 만들기 (학생 폰에서 링크로 열기)

Unity 6.6 기준입니다. 처음 한 번은 30분쯤 걸려요. 막히면 그 화면을 찍어서 보내 주세요.

## 0. 준비: 새 zip 넣기
1. Unity에서 `Assets/Academia`와 `Assets/Tests` 폴더를 지워요. `Scenes/AcademiaProto`는 지우지 마세요.
2. 새 zip의 `Academia`, `Tests` 폴더를 Assets로 끌어다 놓아요.
3. `Assets/Academia/Resources/Fonts`에 한글 글꼴 2개(NanumSquareRoundR, NanumSquareRoundB)가 들어 있으면 돼요.

## 1. Web 모듈 설치 (처음 한 번)
1. 위 메뉴 **File → Build Profiles**를 열어요.
2. 왼쪽 Platforms에서 **Web**을 눌러요.
3. "모듈이 설치되지 않았어요"라는 안내와 **Install with Unity Hub** 버튼이 보이면 눌러요.
   Unity Hub에서 **Web Build Support**에 체크하고 설치해요. 끝나면 Unity를 껐다 켜요.

## 2. Web으로 바꾸기
1. File → Build Profiles → **Web**을 고르고 **Switch Platform**을 눌러요. 몇 분 걸려요.
2. 같은 창에서 **Scene List**를 열어요.
   - AcademiaProto 장면을 연 상태에서 **Add Open Scenes**를 눌러요.
   - Campus, SampleScene은 체크를 꺼요. **AcademiaProto 하나만** 체크돼 있어야 해요.

## 3. Player Settings (같은 창의 Player Settings 버튼)
- **Product Name**: `아카데미아`
- **Resolution and Presentation → WebGL Template**: **PWA**를 골라요. 홈 화면에 앱처럼 추가돼요.
- **Publishing Settings → Compression Format**: **Disabled**
  (무료 호스팅에서 바로 열리게 하려고 압축을 꺼요.)

## 4. 빌드
1. Build Profiles 창에서 **Build**를 눌러요.
2. 바탕화면에 `AcademiaWeb` 같은 새 폴더를 만들고 그 폴더를 골라요.
3. 끝나면 폴더 안에 `index.html`, `Build` 폴더 등이 생겨요.
   - 폴더 크기가 100MB를 넘으면 알려 주세요. SPUM 그림이 전부 들어갔을 수 있어서 줄이는 방법을 알려 드릴게요.

## 5. 인터넷에 올리기 (무료, Netlify Drop)
1. 인터넷 창에서 `app.netlify.com/drop`에 들어가요. 무료로 가입해요 (이메일이나 구글).
2. 빌드한 `AcademiaWeb` 폴더를 통째로 그 화면에 끌어다 놓아요.
3. 1~2분 뒤 `무작위이름.netlify.app` 주소가 생겨요. Site configuration에서 이름을 바꿀 수 있어요.
4. 먼저 PC 크롬에서 그 주소를 열어 잘 되는지 봐요.

## 6. 폰에서 열기
- **아이폰**: 사파리로 주소 열기 → 아래 공유 버튼 → **홈 화면에 추가**
- **안드로이드**: 크롬으로 주소 열기 → 오른쪽 위 메뉴 → **홈 화면에 추가** (또는 앱 설치)
- 폰은 **가로로** 돌려서 해요. 세로로 들면 "가로로 돌려 주세요"가 떠요.

## 알아 둘 것
- 지금은 저장이 **그 폰의 그 브라우저 안에만** 돼요. 학생 계정과 선생님 화면 연결은 나중 단계(서버 연결)에서 해요.
- 새 버전을 올릴 때는 다시 빌드해서 Netlify 사이트의 **Deploys** 화면에 새 폴더를 끌어다 놓으면 같은 주소가 바뀌어요.
- 글꼴: 나눔스퀘어라운드 (NAVER, SIL Open Font License 1.1). 라이선스 전문은 `Resources/Fonts/LICENSE-NanumSquareRound.txt`.
