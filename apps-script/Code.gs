/**
 * 아카데미아: 코드 스터디아 — 선생님 서버 (Google Sheets + Apps Script).
 *
 * 설치: 새 구글 시트 → 확장 프로그램 → Apps Script → 이 파일 내용을 Code.gs에 붙여 넣기 → 저장
 *       → 시트로 돌아가 새로 고침 → 메뉴 [아카데미아] → [처음 설치] → 배포 → 웹 앱.
 *       자세한 순서: apps-script/INSTALL.md
 *
 * 게임(학생)과 관리 사이트(선생님)는 이 웹 앱 주소 하나로만 이야기해요.
 * 요청은 POST, 본문은 JSON 글자({"action": "...", ...}), 답도 JSON이에요.
 * 비밀번호는 시트에 그대로 남기지 않고 소금(salt) + SHA-256으로 바꿔 저장해요.
 * 선생님 비밀번호는 '스크립트 속성'에만 있어요. 학생 이름·점수는 이 시트에만 있어요.
 */

var VERSION = 'server-1.0';
var TZ = 'Asia/Seoul';
var ADMIN_ID = 'teacher';
var ADMIN_TOKEN_SECONDS = 21600;      // 선생님 로그인 유지 6시간 (캐시 최대)
var DAILY_DAYS = 35;                  // 관리 화면에 보내는 공부기록 날짜 수
var CAVE_DAYS = 14;                   // 시험 점수 인증 후 시험의 동굴이 열려 있는 날
var CHUNK = 45000;                    // 저장 칸 하나에 넣는 글자 수 (시트 칸 한도 50,000)
var CHUNKS = 4;
var CLASS_GROUPS = ['국영수', '국영수 EBS', '영수', '수학', '영어'];

/** 시트 탭과 칸. 타입: s 글자, n 숫자, b 예/아니오, j JSON. 모든 칸은 '일반 텍스트'로 저장돼요. */
var SCHEMA = {
  '계정': [['id', 's'], ['cname', 's'], ['school', 's'], ['grade', 'n'], ['group', 's'], ['goal', 'n'], ['consent', 's'], ['created', 's'],
    ['active', 'b'], ['lastLogin', 's'], ['lastFinish', 's'], ['title', 's'], ['region', 'n'], ['parentCode', 's'], ['salt', 's'], ['hash', 's'], ['token', 's']],
  '저장': [['id', 's'], ['updated', 's'], ['save1', 's'], ['save2', 's'], ['save3', 's'], ['save4', 's']],
  '공부기록': [['time', 's'], ['id', 's'], ['date', 's'], ['subject', 'n'], ['minutes', 'n'], ['done', 'b'], ['unsure', 'b'], ['rid', 's'], ['topic', 's'], ['note', 's']],
  '숙제': [['no', 'n'], ['to', 's'], ['days', 'j'], ['subject', 'n'], ['how', 's'], ['kind', 'n'], ['amount', 'n'], ['label', 's']],
  '인증요청': [['no', 'n'], ['id', 's'], ['quest', 's'], ['kind', 's'], ['at', 's'], ['state', 's'], ['decided', 's'], ['qid', 's'], ['day', 's']],
  '성적': [['no', 'n'], ['id', 's'], ['exam', 's'], ['ko', 'n'], ['en', 'n'], ['ma', 'n'], ['extra', 'j'], ['certified', 's'], ['caveUntil', 's']],
  '공지편지': [['no', 'n'], ['to', 's'], ['kind', 's'], ['text', 's'], ['date', 's'], ['stamp', 's']],
  '오류': [['time', 's'], ['id', 's'], ['ver', 's'], ['page', 's'], ['msg', 's']],
  '설정': [['key', 's'], ['value', 's']],
};

// ---------------------------------------------------------------- 메뉴와 설치

/** 시트를 열면 [아카데미아] 메뉴가 생겨요. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('아카데미아')
    .addItem('처음 설치', 'setupMenu')
    .addItem('선생님 비밀번호 바꾸기', 'changeAdminPasswordMenu')
    .addItem('test01 비밀번호 정하기', 'resetTestPasswordMenu')
    .addToUi();
}

/** [처음 설치]: 탭 9개를 만들고, 선생님 비밀번호를 정하고, test01 계정을 만들어요. 여러 번 눌러도 기록은 지워지지 않아요. */
function setupMenu() {
  var ui = SpreadsheetApp.getUi();
  ensureSheets_();
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('ADMIN_HASH')) {
    var pw = askPassword_(ui, '선생님 비밀번호를 정해 주세요 (8자 이상). 관리 사이트에 들어갈 때 써요.');
    if (!pw) return;
    setAdminPassword_(pw);
  }
  var msg = '설치가 끝났어요.\n\n선생님 아이디: ' + ADMIN_ID;
  if (!findAccount_('test01')) {
    var t = createStudent_({ id: 'test01', cname: '테스트연구원', school: '고', grade: 1, group: '국영수', goal: 60, consent: today_() });
    msg += '\n\n테스트 학생 계정을 만들었어요.\n아이디: test01\n비밀번호: ' + t.pw + '\n(이 창을 닫으면 다시 볼 수 없어요. 적어 두세요.)';
  }
  msg += '\n\n다음: 오른쪽 위 [배포] → [새 배포] → 웹 앱 (실행: 나, 액세스: 모든 사용자).';
  ui.alert(msg);
}

/** [선생님 비밀번호 바꾸기] */
function changeAdminPasswordMenu() {
  var pw = askPassword_(SpreadsheetApp.getUi(), '새 선생님 비밀번호 (8자 이상)');
  if (pw) { setAdminPassword_(pw); SpreadsheetApp.getUi().alert('바꿨어요. 관리 사이트에 다시 로그인해 주세요.'); }
}

/** [test01 비밀번호 정하기]: 직접 쓰면(4자 이상) 그걸로, 비워 두면 자동으로 만들어요. 테스트 계정만 짧은 비밀번호를 허용해요. */
function resetTestPasswordMenu() {
  var ui = SpreadsheetApp.getUi();
  var a = ui.prompt('아카데미아', 'test01 새 비밀번호 (4자 이상). 비워 두고 확인을 누르면 자동으로 만들어요.', ui.ButtonSet.OK_CANCEL);
  if (a.getSelectedButton() !== ui.Button.OK) return;
  var want = String(a.getResponseText() || '').trim();
  if (want && want.length < 4) { ui.alert('4자 이상으로 다시 해 주세요.'); return; }
  var r = newPassword_('test01', want);
  ui.alert(r ? 'test01 새 비밀번호: ' + r : 'test01 계정이 없어요. [처음 설치]를 먼저 눌러 주세요.');
}

function askPassword_(ui, text) {
  var r = ui.prompt('아카데미아', text, ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return '';
  var pw = String(r.getResponseText() || '').trim();
  if (pw.length < 8) { ui.alert('8자 이상으로 다시 해 주세요.'); return ''; }
  return pw;
}

function setAdminPassword_(pw) {
  var salt = Utilities.getUuid();
  var props = PropertiesService.getScriptProperties();
  props.setProperty('ADMIN_SALT', salt);
  props.setProperty('ADMIN_HASH', hash_(salt, pw));
  props.setProperty('ADMIN_EPOCH', Utilities.getUuid());   // 예전 로그인 끊기
}

/** 없는 탭과 칸 이름 줄을 만들어요. 있는 탭은 그대로 둬요. */
function ensureSheets_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SCHEMA).forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    var cols = SCHEMA[name];
    sh.getRange(1, 1, sh.getMaxRows(), cols.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, cols.length).setValues([cols.map(function (c) { return c[0]; })]);
    sh.setFrozenRows(1);
  });
}

// ---------------------------------------------------------------- 웹 앱 입구

/** 브라우저로 주소를 열면 살아 있는지만 알려 줘요. */
function doGet() { return json_({ ok: true, app: 'academia', version: VERSION }); }

/** 게임과 관리 사이트의 모든 요청. */
function doPost(e) {
  var req;
  try { req = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return json_({ ok: false, error: '요청을 읽지 못했어요' }); }
  try { return json_(handle_(req)); } catch (err) {
    try { logError_({ id: req && req.id || '', ver: VERSION, page: 'server:' + (req && req.action), msg: String(err && err.message || err).slice(0, 300) }); } catch (e2) { /* ignore */ }
    return json_({ ok: false, error: '서버에서 문제가 생겼어요. 잠시 뒤 다시 해 주세요.' });
  }
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** 요청 하나를 처리해요 (테스트에서도 바로 불러요). */
function handle_(req) {
  var a = String(req.action || '');
  if (a === 'adminLogin') return adminLogin_(req);
  if (a === 'login') return studentLogin_(req);
  if (a === 'error') { logError_({ id: '', ver: req.ver, page: req.page, msg: req.msg }); return { ok: true }; }
  if (a === 'report') return parentReport_(req);
  if (a.indexOf('admin.') === 0) {
    if (!adminOk_(req.token)) return { ok: false, error: '다시 로그인해 주세요', relogin: true };
    return withLock_(function () { return adminAction_(a.slice(6), req); });
  }
  var me = studentByToken_(req.token);
  if (!me) return { ok: false, error: '다시 로그인해 주세요', relogin: true };
  if (!me.active) return { ok: false, error: '계정이 잠시 멈춰 있어요. 선생님께 물어봐 주세요.', relogin: true };
  if (a === 'pull') {
    var out = { ok: true, profile: profile_(me), inbox: inbox_(me) };
    if (req.withSave) { var sv = saveRow_(me.id); out.save = sv ? sv.text : null; out.saveUpdated = sv ? sv.updated : ''; }
    return out;
  }
  if (a === 'push') return withLock_(function () { return studentPush_(me, req); });
  if (a === 'proof') return withLock_(function () { return studentProof_(me, req); });
  if (a === 'error.me') { logError_({ id: me.id, ver: req.ver, page: req.page, msg: req.msg }); return { ok: true }; }
  return { ok: false, error: '모르는 요청이에요: ' + a };
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

// ---------------------------------------------------------------- 로그인

/** 같은 아이디로 10분 안에 10번 틀리면 10분 동안 막아요. */
function tooManyTries_(key) { return Number(CacheService.getScriptCache().get('fail:' + key) || 0) >= 10; }
function addFail_(key) { var c = CacheService.getScriptCache(), n = Number(c.get('fail:' + key) || 0) + 1; c.put('fail:' + key, String(n), 600); }

function adminLogin_(req) {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('ADMIN_HASH')) return { ok: false, error: '아직 설치 전이에요. 시트에서 [아카데미아] → [처음 설치]를 눌러 주세요.' };
  if (tooManyTries_('admin')) return { ok: false, error: '여러 번 틀려서 10분 동안 막혔어요.' };
  if (String(req.id || '').trim() !== ADMIN_ID || hash_(props.getProperty('ADMIN_SALT'), String(req.pw || '')) !== props.getProperty('ADMIN_HASH')) {
    addFail_('admin'); return { ok: false, error: '아이디나 비밀번호가 맞지 않아요' };
  }
  var token = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put('adm:' + token, props.getProperty('ADMIN_EPOCH') || '0', ADMIN_TOKEN_SECONDS);
  return { ok: true, token: token, data: adminData_() };
}

function adminOk_(token) {
  if (!token) return false;
  var v = CacheService.getScriptCache().get('adm:' + token);
  return v !== null && v === (PropertiesService.getScriptProperties().getProperty('ADMIN_EPOCH') || '0');
}

function studentLogin_(req) {
  var id = String(req.id || '').trim().toLowerCase();
  if (tooManyTries_(id)) return { ok: false, error: '여러 번 틀려서 10분 동안 막혔어. 조금 있다가 다시 해 줘.' };
  var acc = findAccount_(id);
  if (!acc || hash_(acc.salt, String(req.pw || '')) !== acc.hash) { addFail_(id); return { ok: false, error: '아이디나 비밀번호가 맞지 않아' }; }
  if (!acc.active) return { ok: false, error: '계정이 잠시 멈춰 있어. 선생님께 물어봐 줘.' };
  return withLock_(function () {
    if (!acc.token) acc.token = Utilities.getUuid() + Utilities.getUuid();   // 폰과 PC에서 같이 쓸 수 있게 하나를 계속 써요
    acc.lastLogin = new Date().toISOString();
    writeRow_('계정', acc);
    return { ok: true, token: acc.token, profile: profile_(acc), save: readSave_(id), inbox: inbox_(acc) };
  });
}

function studentByToken_(token) {
  if (!token || String(token).length < 20) return null;
  var rows = readRows_('계정');
  for (var i = 0; i < rows.length; i++) if (rows[i].token === token) return rows[i];
  return null;
}

function hash_(salt, pw) {
  var h = salt + '|' + pw;
  for (var i = 0; i < 300; i++) h = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + '|' + salt, Utilities.Charset.UTF_8));
  return h;
}

/** 헷갈리는 글자(l, 1, 0, o)를 뺀 영문 3자 + 숫자 3자. */
function randomPw_() {
  var L = 'abcdefghjkmnpqrstuvwxyz', N = '23456789', s = '';
  for (var i = 0; i < 3; i++) s += L.charAt(Math.floor(Math.random() * L.length));
  for (var j = 0; j < 3; j++) s += N.charAt(Math.floor(Math.random() * N.length));
  return s;
}
function randomCode_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 12); }

// ---------------------------------------------------------------- 학생 (게임)

/** 게임에 보내는 내 정보. 비밀번호 칸은 절대 보내지 않아요. */
function profile_(a) { return { id: a.id, cname: a.cname, school: a.school, grade: a.grade, group: a.group, goal: a.goal, test: /^test/.test(a.id) }; }

/**
 * 게임이 받아 가는 것: 오늘까지의 숙제, 인증 요청 결과(최근 30일), 공지·피드백·도장(최근 30일), 내 시험 점수.
 */
function inbox_(a) {
  var since = dayShift_(today_(), -30);
  var mine = function (r) { return r.to === 'all' || r.to === a.id; };
  return {
    homework: readRows_('숙제').filter(mine).map(strip_),
    decisions: readRows_('인증요청').filter(function (r) { return r.id === a.id && r.state !== '대기' && r.day >= since; })
      .map(function (r) { return { no: r.no, qid: r.qid, day: r.day, quest: r.quest, ok: r.state === '수락' }; }),
    letters: readRows_('공지편지').filter(function (r) { return mine(r) && r.date >= since; }).map(strip_),
    scores: readRows_('성적').filter(function (r) { return r.id === a.id; }).map(strip_),
    board: classBoard_(a),
    serverDay: today_(),
  };
}

/**
 * 반 랭킹 칠판: 모든 반의 이번 주(월요일부터) 공부 시간. 캐릭터 이름만 보내요 (진짜 이름·아이디 없음).
 * test로 시작하는 계정은 다른 test 계정에게만 보여요. 멈춘 계정은 빠져요.
 */
function classBoard_(me) {
  var today = today_(), p = today.split('-');
  var dow = (new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay() + 6) % 7;   // 월 0 … 일 6
  var monday = dayShift_(today, -dow), since = dayShift_(today, -DAILY_DAYS);
  var meTest = /^test/.test(me.id), by = {};
  readRows_('공부기록').forEach(function (r) {
    if (!r.done || r.date < since) return;
    var o = by[r.id] = by[r.id] || { week: 0, days: {} };
    if (r.date >= monday) o.week += r.minutes;
    o.days[r.date] = true;
  });
  return readRows_('계정').filter(function (a) { return a.active && (meTest || !/^test/.test(a.id)); }).map(function (a) {
    var o = by[a.id] || { week: 0, days: {} }, streak = 0, d = o.days[today] ? today : dayShift_(today, -1);
    while (o.days[d]) { streak++; d = dayShift_(d, -1); }
    return { name: a.cname, title: a.title || '', group: a.group, week: o.week, streak: streak, me: a.id === me.id };
  });
}

/**
 * 게임이 보내는 것: save(게임 저장 전체), records(타이머 기록), summary(목표·칭호·지역).
 * 같은 기록(rid)이 두 번 와도 한 번만 적어요.
 */
function studentPush_(me, req) {
  var added = 0;
  if (req.records && req.records.length) {
    var seen = {};
    readRows_('공부기록').forEach(function (r) { if (r.id === me.id) seen[r.rid] = true; });
    req.records.slice(0, 200).forEach(function (r) {
      var rid = String(r.rid || '');
      if (!rid || seen[rid]) return;
      seen[rid] = true; added++;
      var t = r.time ? new Date(r.time) : new Date();
      if (isNaN(t.getTime())) t = new Date();
      appendRow_('공부기록', { time: t.toISOString(), id: me.id, date: dayKey_(t), subject: clampInt_(r.subject, 0, 5), minutes: clampInt_(r.minutes, 0, 300),
        done: !!r.done, unsure: !!r.unsure, rid: rid, topic: String(r.topic || '').slice(0, 30), note: String(r.note || '').slice(0, 80) });
      if (r.done && (!me.lastFinish || t.toISOString() > me.lastFinish)) me.lastFinish = t.toISOString();
    });
  }
  var s = req.summary || {};
  if (s.goal) me.goal = clampInt_(s.goal, 0, 600);
  if (s.title !== undefined) me.title = String(s.title).slice(0, 20);
  if (s.region) me.region = clampInt_(s.region, 1, 7);
  writeRow_('계정', me);
  if (req.save) writeSave_(me.id, String(req.save));
  return { ok: true, added: added, inbox: inbox_(me) };
}

/** 인증하기: 선생님 확인이 필요한 퀘스트를 '대기'로 올려요. 같은 날 같은 퀘스트는 한 번만. */
function studentProof_(me, req) {
  var qid = String(req.qid || '').slice(0, 60), day = /^\d{4}-\d{2}-\d{2}$/.test(req.day || '') ? req.day : today_();
  var dup = readRows_('인증요청').filter(function (r) { return r.id === me.id && r.qid === qid && r.day === day && r.state !== '반려'; })[0];   // 반려 뒤에는 다시 올릴 수 있어요
  if (dup) return { ok: true, no: dup.no, state: dup.state };
  var no = nextNo_('인증요청');
  appendRow_('인증요청', { no: no, id: me.id, quest: String(req.quest || '').slice(0, 60), kind: req.kind === '숙제' ? '숙제' : '스스로', at: new Date().toISOString(), state: '대기', decided: '', qid: qid, day: day });
  return { ok: true, no: no, state: '대기' };
}

function saveRow_(id) {
  var r = readRows_('저장').filter(function (x) { return x.id === id; })[0];
  if (!r) return null;
  var s = ''; for (var i = 1; i <= CHUNKS; i++) s += r['save' + i] || '';
  return s ? { text: s, updated: r.updated } : null;
}
function readSave_(id) { var r = saveRow_(id); return r ? r.text : null; }

function writeSave_(id, text) {
  if (text.length > CHUNK * CHUNKS) throw new Error('저장이 너무 커요 (' + text.length + '자)');
  var r = readRows_('저장').filter(function (x) { return x.id === id; })[0] || { id: id };
  r.updated = new Date().toISOString();
  for (var i = 1; i <= CHUNKS; i++) r['save' + i] = text.slice((i - 1) * CHUNK, i * CHUNK);
  if (r._row) writeRow_('저장', r); else appendRow_('저장', r);
}

// ---------------------------------------------------------------- 보호자 리포트

/** 보호자 링크(?p=코드): 이름 없이 '자녀'의 최근 4주 기록만. */
function parentReport_(req) {
  var code = String(req.p || '');
  if (code.length < 8) return { ok: false, error: '링크가 맞지 않아요' };
  var a = readRows_('계정').filter(function (x) { return x.parentCode === code; })[0];
  if (!a || !a.active) return { ok: false, error: '링크가 바뀌었거나 멈춘 계정이에요. 선생님께 새 링크를 받아 주세요.' };
  var notes = readRows_('공지편지').filter(function (r) { return r.to === a.id && r.kind === '피드백'; }).slice(-3).map(function (r) { return { date: r.date, text: r.text }; });
  return { ok: true, report: { school: a.school, grade: a.grade, goal: a.goal, created: a.created, lastFinish: a.lastFinish, daily: dailyOf_(a.id, recordsByStudent_()),
    scores: readRows_('성적').filter(function (r) { return r.id === a.id && r.certified; }).map(function (r) { return { exam: r.exam, ko: r.ko, en: r.en, ma: r.ma, extra: r.extra }; }),
    notes: notes, quests: questsOf_(a.id, 28) } };
}

/** 최근 n일 동안 선생님께 올린 인증 요청: {asked, ok, waiting}. */
function questsOf_(id, n) {
  var since = dayShift_(today_(), -n), q = { asked: 0, ok: 0, waiting: 0 };
  readRows_('인증요청').forEach(function (r) {
    if (r.id !== id || r.day < since) return;
    q.asked++; if (r.state === '수락') q.ok++; if (r.state === '대기') q.waiting++;
  });
  return q;
}

// ---------------------------------------------------------------- 선생님 (관리 사이트)

/** 관리 화면이 쓰는 모양 그대로 모아서 보내요 (src/admin/js/mock.js와 같은 모양). */
function adminData_() {
  var recs = recordsByStudent_();
  var students = readRows_('계정').map(function (a) {
    return { id: a.id, cname: a.cname, school: a.school, grade: a.grade, group: a.group, goal: a.goal, consent: a.consent, created: a.created,
      active: a.active, lastLogin: a.lastLogin, lastFinish: a.lastFinish || null, title: a.title, region: a.region || 1, parentCode: a.parentCode,
      daily: dailyOf_(a.id, recs) };
  });
  var stamps = {}, notices = [];
  readRows_('공지편지').forEach(function (r) {
    if (r.kind === '도장') stamps[r.to + '|' + r.date] = { k: r.stamp, msg: r.text };
    else notices.push(strip_(r));
  });
  var rules = {};
  readRows_('설정').forEach(function (r) { var n = Number(r.value); rules[r.key] = isNaN(n) ? r.value : n; });
  return {
    students: students,
    pending: readRows_('인증요청').filter(function (r) { return r.state === '대기'; }).map(function (r) { return { no: r.no, id: r.id, quest: r.quest, kind: r.kind, at: r.at }; }),
    homework: readRows_('숙제').map(strip_),
    scores: readRows_('성적').map(strip_),
    notices: notices,
    stamps: stamps,
    errors: readRows_('오류').slice(-100).reverse().map(strip_),
    rules: rules,
    serverTime: new Date().toISOString(),
  };
}

/** 선생님 버튼 하나 = 요청 하나. 끝나면 새 데이터 전체와 결과를 돌려줘요. */
function adminAction_(a, req) {
  var result = null, today = today_();
  var acc = req.sid ? findAccount_(req.sid) : null;
  var needAcc = function () { if (!acc) throw new Error('학생을 찾지 못했어요: ' + req.sid); };
  switch (a) {
    case 'load': break;
    case 'stamp': {
      var old = readRows_('공지편지').filter(function (r) { return r.kind === '도장' && r.to === req.sid && r.date === today; })[0];
      var row = old || { no: nextNo_('공지편지'), to: req.sid, kind: '도장', date: today };
      row.stamp = String(req.k || ''); row.text = String(req.msg || '').slice(0, 120);
      if (old) writeRow_('공지편지', row); else appendRow_('공지편지', row);
      break;
    }
    case 'hwAdd': {
      var h = req.hw || {};
      appendRow_('숙제', { no: nextNo_('숙제'), to: h.to || 'all', days: (h.days || []).map(Number), subject: Number(h.subject) || 0, how: h.how || 'timer',
        kind: h.kind === undefined ? '' : Number(h.kind), amount: Number(h.amount) || 0, label: String(h.label || '').slice(0, 40) });
      break;
    }
    case 'hwDel': deleteWhere_('숙제', function (r) { return r.no === Number(req.no); }); break;
    case 'decide': {
      var p = readRows_('인증요청').filter(function (r) { return r.no === Number(req.no); })[0];
      if (p && p.state === '대기') { p.state = req.ok ? '수락' : '반려'; p.decided = new Date().toISOString(); writeRow_('인증요청', p); }
      break;
    }
    case 'scoreAdd': {
      var x = req.score || {};
      appendRow_('성적', { no: nextNo_('성적'), id: x.id, exam: String(x.exam || ''), ko: Number(x.ko) || 0, en: Number(x.en) || 0, ma: Number(x.ma) || 0, extra: x.extra || {}, certified: '', caveUntil: '' });
      break;
    }
    case 'certify': {
      var sc = readRows_('성적').filter(function (r) { return r.no === Number(req.no); })[0];
      if (sc) { sc.certified = today; sc.caveUntil = dayShift_(today, CAVE_DAYS); writeRow_('성적', sc); }
      break;
    }
    case 'scoreDel': deleteWhere_('성적', function (r) { return r.no === Number(req.no); }); break;
    case 'noticeAdd': {
      var n = req.notice || {};
      appendRow_('공지편지', { no: nextNo_('공지편지'), to: n.to || 'all', kind: ['공지', '업데이트', '피드백'].indexOf(n.kind) >= 0 ? n.kind : '공지', text: String(n.text || '').slice(0, 300), date: today, stamp: '' });
      break;
    }
    case 'noticeDel': deleteWhere_('공지편지', function (r) { return r.no === Number(req.no) && r.kind !== '도장'; }); break;
    case 'rename': needAcc(); acc.cname = String(req.cname || '').trim().slice(0, 8) || acc.cname; writeRow_('계정', acc); break;
    case 'group': needAcc(); if (CLASS_GROUPS.indexOf(req.group) >= 0) { acc.group = req.group; writeRow_('계정', acc); } break;
    case 'goal': needAcc(); acc.goal = clampInt_(req.goal, 0, 600); writeRow_('계정', acc); break;
    case 'newpw': needAcc(); result = { pw: newPassword_(acc.id) }; break;
    case 'plink': needAcc(); acc.parentCode = randomCode_(); writeRow_('계정', acc); result = { parentCode: acc.parentCode }; break;
    case 'toggle': needAcc(); acc.active = !acc.active; writeRow_('계정', acc); break;
    case 'del':
      needAcc();
      ['계정', '저장', '공부기록', '인증요청', '성적'].forEach(function (t) { deleteWhere_(t, function (r) { return r.id === acc.id; }); });
      deleteWhere_('공지편지', function (r) { return r.to === acc.id; });
      break;
    case 'create': result = (req.students || []).slice(0, 60).map(function (s) { return createStudent_(s); }); break;
    case 'errClear': clearRows_('오류'); break;
    case 'rule': {
      var key = String(req.key || ''), rows = readRows_('설정'), hit = rows.filter(function (r) { return r.key === key; })[0];
      if (!key) break;
      if (hit) { hit.value = String(req.value); writeRow_('설정', hit); } else appendRow_('설정', { key: key, value: String(req.value) });
      break;
    }
    case 'resetTest': {   // test로 시작하는 계정만: 게임 저장과 공부기록을 지워 처음부터
      if (!acc || !/^test/.test(acc.id)) throw new Error('테스트 계정만 되돌릴 수 있어요');
      ['저장', '공부기록', '인증요청'].forEach(function (t) { deleteWhere_(t, function (r) { return r.id === acc.id; }); });
      acc.lastFinish = ''; writeRow_('계정', acc);
      break;
    }
    default: throw new Error('모르는 선생님 요청이에요: ' + a);
  }
  return { ok: true, result: result, data: adminData_() };
}

/** 계정 하나 만들기. 규칙은 관리 사이트와 같아요. 돌려주는 것: {id, cname, pw} 또는 {error}. */
function createStudent_(s) {
  var id = String(s.id || '').trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(id)) return { id: id, error: '아이디는 영문 소문자·숫자·_ 3~20자로 해 주세요' };
  var cname = String(s.cname || '').trim().slice(0, 8);
  if (!cname) return { id: id, error: '캐릭터 이름을 넣어 주세요' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.consent || '')) return { id: id, error: '보호자 동의일을 넣어 주세요' };
  if (findAccount_(id)) return { id: id, error: '이미 있는 아이디예요' };
  var pw = String(s.pw || '');
  if (pw && pw.length < 6) return { id: id, error: '비밀번호는 6자 이상이에요' };
  if (!pw) pw = randomPw_();
  var salt = Utilities.getUuid();
  appendRow_('계정', { id: id, cname: cname, school: s.school === '중' ? '중' : '고', grade: clampInt_(s.grade, 1, 3), group: CLASS_GROUPS.indexOf(s.group) >= 0 ? s.group : CLASS_GROUPS[0],
    goal: clampInt_(s.goal || 60, 0, 600), consent: s.consent, created: today_(), active: true, lastLogin: '', lastFinish: '', title: '', region: 1,
    parentCode: randomCode_(), salt: salt, hash: hash_(salt, pw), token: '' });
  return { id: id, cname: cname, pw: pw };
}

/** 새 비밀번호를 만들고, 예전 로그인(토큰)을 끊어요. */
function newPassword_(id, want) {
  var acc = findAccount_(id);
  if (!acc) return '';
  var pw = (want && /^test/.test(id)) ? String(want) : randomPw_();
  acc.salt = Utilities.getUuid(); acc.hash = hash_(acc.salt, pw); acc.token = '';
  writeRow_('계정', acc);
  return pw;
}

/** 공부기록 → 학생별 목록 (최근 DAILY_DAYS일). */
function recordsByStudent_() {
  var since = dayShift_(today_(), -DAILY_DAYS), by = {};
  readRows_('공부기록').forEach(function (r) { if (r.date >= since) (by[r.id] = by[r.id] || []).push(r); });
  return by;
}

/** 날짜별 {min, bySubject[6], unsure, resets}: 끝까지 한 타이머만 분으로 세요. */
function dailyOf_(id, recs) {
  var daily = {};
  (recs[id] || []).forEach(function (r) {
    var d = daily[r.date] = daily[r.date] || { min: 0, bySubject: [0, 0, 0, 0, 0, 0], unsure: 0, resets: 0 };
    if (r.done) { d.min += r.minutes; d.bySubject[r.subject] = (d.bySubject[r.subject] || 0) + r.minutes; } else d.resets++;
    if (r.unsure) d.unsure++;
  });
  return daily;
}

function logError_(e) {
  var rows = sheet_('오류').getLastRow();
  if (rows > 2000) clearRows_('오류');   // 너무 많이 쌓이면 비워요
  appendRow_('오류', { time: new Date().toISOString(), id: String(e.id || '').slice(0, 20), ver: String(e.ver || '').slice(0, 20), page: String(e.page || '').slice(0, 40), msg: String(e.msg || '').slice(0, 300) });
}

// ---------------------------------------------------------------- 시트 읽고 쓰기

function sheet_(name) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sh) { ensureSheets_(); sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name); }
  return sh;
}

function decode_(type, v) {
  if (Object.prototype.toString.call(v) === '[object Date]') v = dateText_(v);   // 시트가 날짜로 바꿔 둔 칸(예전 줄)도 글자로 되돌려 읽어요
  v = v === null || v === undefined ? '' : String(v);
  if (type === 'n') return v === '' ? 0 : Number(v);
  if (type === 'b') return v === 'true' || v === 'TRUE' || v === '1';
  if (type === 'j') { try { return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  return v;
}
/**
 * 칸에 넣을 글자. 앞에 ' 를 붙이면 구글 시트가 날짜·숫자·TRUE로 바꾸지 않고 글자 그대로 둬요
 * (' 는 화면과 읽기 결과에는 안 보여요).
 */
function encode_(type, v) {
  var t;
  if (type === 'j') t = JSON.stringify(v === undefined ? null : v);
  else if (type === 'b') t = v ? 'true' : 'false';
  else t = v === null || v === undefined ? '' : String(v);
  return t === '' ? '' : "'" + t;
}

/** 날짜로 바뀐 칸: 자정이면 yyyy-MM-dd, 아니면 ISO 시각. */
function dateText_(d) {
  var hm = Utilities.formatDate(d, TZ, 'HH:mm:ss');
  return hm === '00:00:00' ? dayKey_(d) : d.toISOString();
}

/** 탭 전체를 [{칸이름: 값, _row: 줄 번호}]로 읽어요. */
function readRows_(name) {
  var sh = sheet_(name), cols = SCHEMA[name], n = sh.getLastRow() - 1;
  if (n <= 0) return [];
  var vals = sh.getRange(2, 1, n, cols.length).getValues(), out = [];
  for (var i = 0; i < vals.length; i++) {
    if (vals[i].join('') === '') continue;
    var o = { _row: i + 2 };
    for (var c = 0; c < cols.length; c++) o[cols[c][0]] = decode_(cols[c][1], vals[i][c]);
    out.push(o);
  }
  return out;
}

function rowValues_(name, o) { return SCHEMA[name].map(function (c) { return encode_(c[1], o[c[0]]); }); }
function appendRow_(name, o) { var sh = sheet_(name); sh.appendRow(rowValues_(name, o)); o._row = sh.getLastRow(); }
function writeRow_(name, o) { sheet_(name).getRange(o._row, 1, 1, SCHEMA[name].length).setValues([rowValues_(name, o)]); }

/** 조건에 맞는 줄을 아래에서부터 지워요 (줄 번호가 밀리지 않게). */
function deleteWhere_(name, test) {
  var sh = sheet_(name), rows = readRows_(name).filter(test);
  for (var i = rows.length - 1; i >= 0; i--) sh.deleteRow(rows[i]._row);
}
function clearRows_(name) { var sh = sheet_(name), n = sh.getLastRow() - 1; if (n > 0) sh.deleteRows(2, n); }

function nextNo_(name) { return readRows_(name).reduce(function (m, r) { return Math.max(m, r.no || 0); }, 0) + 1; }
function findAccount_(id) { return readRows_('계정').filter(function (r) { return r.id === id; })[0] || null; }
function strip_(r) { var o = {}; for (var k in r) if (k !== '_row') o[k] = r[k]; return o; }
function clampInt_(v, lo, hi) { var n = Math.round(Number(v) || 0); return Math.max(lo, Math.min(hi, n)); }

// ---------------------------------------------------------------- 날짜 (서울 시간)

function dayKey_(d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); }
function today_() { return dayKey_(new Date()); }
function dayShift_(key, days) {
  var p = key.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + days));
  return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
}
