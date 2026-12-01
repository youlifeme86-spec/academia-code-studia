# 캐릭터 그림 (Unity에서 만든 PNG)

1. Unity에서 메뉴 **Academia → 웹용 스프라이트 시트 만들기**를 열어요.
2. 캐릭터 프리팹과 대기·달리기·공격 애니메이션을 넣고 **PNG 만들기**를 눌러요.
3. 프로젝트 폴더 옆 `WebExport` 폴더에 `player.png`, `player.json`이 생겨요.
4. 두 파일을 이 폴더(`src/play/assets/sprites/`)에 넣고, `sheets.json`을 `["player"]`로 바꿔요.
5. GitHub에서 Merge하면 게임 속 주인공이 그 그림으로 바뀌어요.

지금 쓰는 이름: `player` (주인공). 파일이 없으면 코드로 그린 기본 그림이 나와요.
