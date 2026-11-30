// PROTOTYPE - NOT FOR PRODUCTION
// Google Apps Script 웹 앱으로 띄우는 최소 코드.
// 1) Apps Script 프로젝트에 이 파일(Code.gs)과 HTML 파일 'index'(index.html 내용 붙여넣기)를 만든다.
// 2) 배포 > 새 배포 > 유형: 웹 앱 > 액세스: 링크가 있는 모든 사용자.
function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('아카데미아 캠퍼스 레이드')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
