// 아카데미아 선생님 화면 (admin plan v2). Preview mode: works on example data kept in this browser.
// When config.API_URL is set (server step), the same screens will read and write the Apps Script server.
import { studentStatus, dayKey, weekKeys, daysAway, streak, patrolOrder, STATUS_RULES } from './status.js';
import { kakaoText, entryNote, consentRequest } from './kakao.js';
import { makeMock, SUBJECTS } from './mock.js';
import { CONFIG } from './config.js';
import { api, SERVER } from './api.js';

const TOKEN_KEY = 'academia_admin_token';
/** Empty state shown while the server data loads. */
const emptyData = () => ({ students: [], pending: [], homework: [], scores: [], notices: [], stamps: {}, errors: [], rules: {} });

const KEY = 'academia_admin_preview_v1';
const TABS = [['home', '현황'], ['patrol', '오늘의 순찰'], ['homework', '숙제 의뢰'], ['approve', '인증 요청'], ['scores', '시험 점수'],
  ['notice', '공지·피드백'], ['students', '학생 계정'], ['new', '계정 만들기'], ['errors', '오류 기록']];
const STAMPS = [['good', '굿'], ['fire', '불꽃'], ['grow', '성장'], ['cheer', '응원']];
const WD = '일월화수목금토';
/** Class groups (반) — same list as the game's core/town.js CLASS_GROUPS; the blackboard ranks each group. */
const CLASS_GROUPS = ['국영수', '국영수 EBS', '영수', '수학', '영어'];
const groupSel = (cur, attrs = '') => `<select ${attrs}>${CLASS_GROUPS.map((g) => `<option ${g === cur ? 'selected' : ''}>${g}</option>`).join('')}</select>`;
const LEVEL = { danger: '위험', caution: '주의', good: '좋음' };
/** Homework check modes (admin plan v2 + 12/2 request): timer minutes, 과제 완료 by the student, or 과제 완료 + teacher check. */
const HOW_PILL = {
  timer: (h) => `<span class="pill blue">타이머 ${h.amount}분 · +10</span>`,
  done: (h) => `<span class="pill">${DONE_KINDS[h.kind ?? 2]?.[0] ?? '과제 완료'} · +${DONE_KINDS[h.kind ?? 2]?.[1] ?? 30}</span>`,
  accept: (h) => `<span class="pill gray">${DONE_KINDS[h.kind ?? 3]?.[0] ?? '과제 완료'} · 선생님 확인 · +${DONE_KINDS[h.kind ?? 3]?.[1] ?? 50}</span>`,
};
/**
 * 과제 완료 kinds and the gauge each gives in the game (game balance.js doneGauge, user 12/2 23:40).
 * 요약정리 and 암기 need the teacher's check; the others are done when the student ticks them.
 */
const DONE_KINDS = [['강의 듣기', 20, false], ['요약정리', 40, true], ['심화문제', 30, false], ['암기', 50, true], ['숙제·문제집 (시간 없이 체크)', 30, false]];

/** Form value 'timer' | 'k0'..'k3' → {how, kind}. */
const howOf = (v) => (v === 'timer' ? { how: 'timer' } : { how: DONE_KINDS[+v.slice(1)]?.[2] ? 'accept' : 'done', kind: +v.slice(1) });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const $ = (sel) => document.querySelector(sel);

/** The teacher app: one state object, render() redraws the current tab. */
class AdminApp {
  constructor(root) {
    this.root = root;
    this.tab = 'home';
    this.now = new Date();
    this.signedIn = false;
    this.data = SERVER ? emptyData() : this.#load();
    this.token = '';
    this.notes = {};      // patrol one-line drafts per student
    this.flash = null;    // a box shown once after an action (new password, entry note)
    root.addEventListener('click', (e) => this.#click(e));
    root.addEventListener('submit', (e) => { e.preventDefault(); this.#submit(e.target); });
    root.addEventListener('change', (e) => {
      if (e.target.name === 'how') { const a = $('#hw-amount'); if (a) a.hidden = e.target.value !== 'timer'; return; }
      const id = e.target.dataset.group; const st = id && this.data.students.find((x) => x.id === id); if (!st) return;
      if (SERVER) { this.#op('group', { sid: id, group: e.target.value }, `${st.cname} → ${e.target.value} 반`); return; }
      st.group = e.target.value; this.#save(); this.toast(`${st.cname} → ${st.group} 반`);
    });
    root.addEventListener('input', (e) => { if (e.target.dataset.note) this.notes[e.target.dataset.note] = e.target.value; });
    this.render();
    if (SERVER) this.#resume();
  }

  /** Server mode: a teacher token kept for this browser tab logs straight back in after a reload. */
  async #resume() {
    let t = ''; try { t = sessionStorage.getItem(TOKEN_KEY) || ''; } catch { /* private mode */ }
    if (!t) return;
    this.token = t; this.signedIn = true; this.loading = true; this.render();
    await this.#op('load', {});
  }

  /**
   * Server mode: one teacher action = one request. The answer carries the whole fresh state, which replaces
   * this.data; then `after(result)` runs and `msg` is shown.
   */
  async #op(action, body, msg, after) {
    if (this.busy) { this.toast('앞의 일을 처리하고 있어요'); return; }
    this.busy = true; if (action !== 'load') this.toast('저장하는 중…');
    const r = await api('admin.' + action, { ...body, token: this.token });
    this.busy = false; this.loading = false;
    if (!r.ok) {
      if (r.relogin) { this.signedIn = false; this.token = ''; try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } }
      this.render(); this.toast(r.error || '실패했어요'); return;
    }
    this.data = r.data; this.now = new Date();
    if (after) after(r.result);
    this.render(); if (msg) this.toast(msg);
  }

  async #serverLogin(id, pw) {
    this.toast('들어가는 중…');
    const r = await api('adminLogin', { id, pw });
    if (!r.ok) { this.toast(r.error || '로그인하지 못했어요'); return; }
    this.token = r.token; try { sessionStorage.setItem(TOKEN_KEY, r.token); } catch { /* ignore */ }
    this.data = r.data; this.now = new Date(); this.signedIn = true; this.render(); this.toast('들어왔어요');
  }

  /** Server mode versions of the buttons that change data. Returns true when handled. */
  #serverClick(act, v, id, s, b) {
    switch (act) {
      case 'refresh': this.#op('load', {}, '새로 고쳤어요'); return true;
      case 'logout': this.signedIn = false; this.token = ''; try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } this.render(); return true;
      case 'stamp': this.#op('stamp', { sid: id, k: v, msg: (this.notes[id] ?? '').trim() }, `${s.cname}에게 보냈어요`); return true;
      case 'hwdel': this.#op('hwDel', { no: +v }, '숙제를 지웠어요'); return true;
      case 'accept': case 'reject': {
        const p = this.data.pending.find((x) => x.no === +v);
        this.#op('decide', { no: +v, ok: act === 'accept' }, p ? `${this.cname(p.id)} · ${p.quest} ${act === 'accept' ? '수락' : '반려'}했어요` : ''); return true;
      }
      case 'certify': { const x = this.data.scores.find((y) => y.no === +v); this.#op('certify', { no: +v }, x ? `${this.cname(x.id)}의 시험의 동굴이 열렸어요` : ''); return true; }
      case 'scoredel': this.#op('scoreDel', { no: +v }); return true;
      case 'noticedel': this.#op('noticeDel', { no: +v }); return true;
      case 'renamesave': {
        const n = (this.root.querySelector('#rename-input')?.value || '').trim().slice(0, 8);
        this.renaming = null; if (n) this.#op('rename', { sid: id, cname: n }, '이름을 바꿨어요'); else this.render(); return true;
      }
      case 'newpw': this.#op('newpw', { sid: id }, '', (r) => { this.flash = { title: `${s.cname} 새 비밀번호 (예전 로그인은 끊겨요)`, text: entryNote({ id: s.id, pw: r.pw, cname: s.cname, link: this.link() }) }; }); return true;
      case 'plink': this.#op('plink', { sid: id }, '', () => { const t = this.byId(id); this.flash = { title: `${t.cname} 보호자 링크 (새로 만들었어요. 예전 링크는 막혀요)`, text: this.plink(t) }; }); return true;
      case 'toggle': this.#op('toggle', { sid: id }, s.active ? '멈췄어요' : '다시 사용해요'); return true;
      case 'del': if (!b.dataset.sure) return false; this.#op('del', { sid: id }, '삭제했어요'); return true;
      case 'errclear': this.#op('errClear', {}, '지웠어요'); return true;
      default: return false;
    }
  }

  /** Server mode versions of the forms. Returns true when handled. */
  #serverSubmit(form, g, fd) {
    const created = (rows) => {
      const ok = rows.filter((r) => !r.error), bad = rows.filter((r) => r.error);
      this.flash = { title: `${ok.length}명 만들었어요${bad.length ? ` · ${bad.length}명 실패` : ''} · 입장 안내`,
        text: [...ok.map((r) => entryNote({ ...r, link: this.link() })), ...bad.map((r) => `${r.id} → ${r.error}`)].join('\n\n') };
    };
    switch (form) {
      case 'login': this.#serverLogin(g('id'), g('pw')); return true;
      case 'homework': {
        const days = [0, 1, 2, 3, 4, 5, 6].filter((d) => fd.get('d' + d));
        if (!days.length) { this.toast('요일을 하나 이상 골라 주세요'); return true; }
        this.#op('hwAdd', { hw: { to: g('to'), days, subject: +g('subject'), ...howOf(g('how')), amount: g('how') === 'timer' ? +g('amount') : 0, label: g('label') } }, '숙제를 냈어요'); return true;
      }
      case 'score': {
        const extra = {}; for (const n of ['사회', '과학', '한국사']) if (g('x_' + n)) extra[n] = +g('x_' + n);
        this.#op('scoreAdd', { score: { id: g('id'), exam: g('exam'), ko: +g('ko'), en: +g('en'), ma: +g('ma'), extra } }, '저장했어요. [인증]을 누르면 동굴이 열려요'); return true;
      }
      case 'notice': this.#op('noticeAdd', { notice: { kind: g('kind'), to: g('to'), text: g('text') } }, '올렸어요'); return true;
      case 'create':
        this.#op('create', { students: [{ id: g('id'), cname: g('cname'), school: g('school'), grade: +g('grade'), group: g('group'), goal: +g('goal'), consent: g('consent'), pw: g('pw') }] }, '',
          (rows) => { if (rows[0]?.error) this.toast(rows[0].error); else created(rows); }); return true;
      case 'bulk': {
        const list = g('lines').split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
          const [id, cname, school, grade, consent] = line.split(/\s*,\s*/);
          return { id, cname, school: school === '중' ? '중' : '고', grade: +grade || 1, goal: 60, consent };
        });
        this.#op('create', { students: list }, '', created); return true;
      }
      default: return false;
    }
  }

  #load() {
    try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d?.students) return d; } catch { /* private mode */ }
    return makeMock(this.now);
  }
  #save() { if (SERVER) return; try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* ignore */ } }
  #reset() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } this.data = makeMock(this.now); this.notes = {}; this.flash = null; this.render(); this.toast('예시 데이터를 처음으로 되돌렸어요'); }

  toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => t.classList.remove('on'), 1800); }
  async copy(text, what) {
    try { await navigator.clipboard.writeText(text); this.toast(`${what} 복사했어요`); } catch { this.flash = { title: what, text }; this.render(); }
  }

  status(s) { return studentStatus(s, this.now, { ...STATUS_RULES, ...(this.data.rules ?? {}) }); }
  byId(id) { return this.data.students.find((s) => s.id === id); }
  cname(id) { return id === 'all' ? '모두' : this.byId(id)?.cname ?? id; }
  today() { return dayKey(this.now); }
  stamped(s) { return !!this.data.stamps[s.id + '|' + this.today()]; }
  link() { return CONFIG.GAME_URL; }
  plink(s) { return `${CONFIG.GAME_URL}?p=${s.parentCode}`; }
  nextNo(list) { return 1 + Math.max(0, ...list.map((x) => x.no || 0)); }

  counts() {
    const act = this.data.students.filter((s) => s.active);
    const st = act.map((s) => this.status(s).level);
    return { pending: this.data.pending.length, danger: st.filter((l) => l === 'danger').length, caution: st.filter((l) => l === 'caution').length, errors: this.data.errors.length,
      patrol: act.filter((s) => !this.stamped(s)).length, scores: this.data.scores.filter((x) => !x.certified).length };
  }

  render() {
    if (!this.signedIn) { this.root.innerHTML = this.#login(); return; }
    if (this.loading) { this.root.innerHTML = '<div class="card"><h2>불러오는 중…</h2><p class="small muted">구글 시트에서 학생 기록을 가져오고 있어요.</p></div>'; return; }
    const c = this.counts();
    const badge = { approve: c.pending, patrol: c.patrol, errors: c.errors, scores: c.scores };
    const body = { home: () => this.#home(c), patrol: () => this.#patrol(), homework: () => this.#homework(), approve: () => this.#approve(), scores: () => this.#scores(),
      notice: () => this.#notice(), students: () => this.#students(), new: () => this.#newAccount(), errors: () => this.#errors() }[this.tab]();
    const flash = this.flash ? `<div class="card" style="border-color:var(--blue)"><h2>${esc(this.flash.title)}</h2><pre class="out">${esc(this.flash.text)}</pre>
      <div class="row end"><button data-act="copyflash">복사</button><button class="ghost" data-act="closeflash">닫기</button></div></div>` : '';
    this.root.innerHTML = `<div class="wrap">
      <header class="top"><h1>아카데미아 선생님 <small>${this.now.getMonth() + 1}월 ${this.now.getDate()}일 ${WD[this.now.getDay()]}요일</small></h1>
        <button data-act="refresh">새로 고침</button><button class="ghost" data-act="logout">로그아웃</button></header>
      ${CONFIG.API_URL ? '' : `<div class="preview">미리보기예요. 예시 학생 데이터는 이 브라우저에만 저장돼요. 서버를 연결하면 진짜 학생 기록으로 바뀌어요. <button data-act="reset">예시 처음으로</button></div>`}
      <nav class="tabs">${TABS.map(([k, l]) => `<button data-act="tab" data-v="${k}" aria-pressed="${this.tab === k}">${l}${badge[k] ? `<span class="n">${badge[k]}</span>` : ''}</button>`).join('')}</nav>
      ${flash}${body}</div>`;
  }

  #login() {
    return `<form class="card login" data-form="login"><h2>아카데미아 선생님</h2>
      <p class="small muted">${CONFIG.API_URL ? '선생님 아이디와 비밀번호로 들어와요.' : '미리보기예요. 아무 비밀번호나 넣고 들어가 보세요.'}</p>
      <input name="id" placeholder="아이디" value="teacher" autocomplete="username"><input name="pw" type="password" placeholder="비밀번호" autocomplete="current-password">
      <button class="primary" style="width:100%">로그인</button></form>`;
  }

  // ---------- 현황 ----------
  #home(c) {
    const act = this.data.students.filter((s) => s.active);
    const studied = act.filter((s) => (s.daily[this.today()]?.min || 0) > 0).length;
    const avg = act.length ? Math.round(act.reduce((a, s) => a + this.status(s).weekMin, 0) / act.length) : 0;
    const days = weekKeys(this.now).length;
    const week7 = Array.from({ length: 7 }, (_, i) => new Date(this.now.getFullYear(), this.now.getMonth(), this.now.getDate() - 6 + i));
    const cards = act.map((s) => {
      const st = this.status(s), today = s.daily[this.today()]?.min || 0, max = Math.max(s.goal, ...week7.map((d) => s.daily[dayKey(d)]?.min || 0));
      const bars = week7.map((d) => { const m = s.daily[dayKey(d)]?.min || 0; return `<div><i class="${m ? '' : 'zero'}" style="height:${Math.max(4, 100 * m / max)}%" title="${m}분"></i><span>${WD[d.getDay()]}</span></div>`; }).join('');
      return `<div class="stu ${st.level}"><h3>${esc(s.cname)} <small>${s.school}${s.grade} · ${esc(s.id)}</small> <span class="pill ${st.level}">${LEVEL[st.level]}</span></h3>
        <div class="small">오늘 <b>${today}</b> / ${s.goal}분 · 연속 ${streak(s, this.now)}일 · 이번 주 ${st.weekMin}분</div>
        <div class="bar"><i style="width:${Math.min(100, 100 * today / (s.goal || 1))}%"></i></div>
        <div class="week">${bars}</div>
        ${st.reasons.length ? `<div class="reasons">${st.reasons.map((r) => `<span class="pill ${st.level}">${esc(r)}</span>`).join('')}</div>` : ''}</div>`;
    }).join('');
    const R = { ...STATUS_RULES, ...(this.data.rules ?? {}) };
    return `<div class="tiles">
        <div class="tile blue"><b>${studied}/${act.length}</b><span>오늘 공부한 학생</span></div>
        <div class="tile"><b>${avg}분</b><span>이번 주 평균 (${days}일)</span></div>
        <div class="tile bad"><b>${c.danger}</b><span>위험</span></div>
        <div class="tile warn"><b>${c.caution}</b><span>주의</span></div>
        <div class="tile blue"><b>${c.pending}</b><span>기다리는 인증 요청</span></div></div>
      ${c.pending ? `<div class="card"><div class="row"><b style="flex:1">인증 요청 ${c.pending}개가 기다리고 있어요</b><button class="primary" data-act="tab" data-v="approve">확인하기</button></div></div>` : ''}
      <div class="grid">${cards || '<p class="empty">아직 학생이 없어요. [계정 만들기]에서 만들어 주세요.</p>'}</div>
      <p class="rules">위험: ${R.dangerHours}시간 동안 타이머를 끝까지 한 번도 안 함, 또는 ${WD[R.weekCheckFromDay]}요일부터 이번 주 지난 날들 목표의 ${R.weekMinRatio * 100}% 미만.
        주의: 밤 ${R.eveningHour}시에 오늘 목표의 ${R.eveningRatio * 100}% 미만, 모르겠음 하루 ${R.unsurePerDay}번, 중간에 그만둠 ${R.resetsPerDay}번, 한 과목이 이번 주의 ${R.oneSubjectShare * 100}% 넘음.</p>`;
  }

  // ---------- 오늘의 순찰 ----------
  #patrol() {
    const list = patrolOrder(this.data.students.filter((s) => s.active), (s) => this.status(s), (s) => this.stamped(s), this.now);
    const items = list.map((s) => {
      const st = this.status(s), away = daysAway(s, this.now), stamp = this.data.stamps[s.id + '|' + this.today()];
      const kakao = away >= 1 ? `<button data-act="kakao" data-v="student" data-id="${s.id}">학생 카톡 복사</button>${st.level === 'danger' ? `<button data-act="kakao" data-v="parent" data-id="${s.id}">보호자 카톡 복사</button>` : ''}` : '';
      return `<div class="patrol-item"><div class="row"><b>${esc(s.cname)}</b><span class="pill ${st.level}">${LEVEL[st.level]}</span>
          <span class="small muted">${away === 0 ? '오늘 공부함' : away >= 99 ? '기록 없음' : `${away}일 전 마지막 공부`}</span>
          ${st.reasons.map((r) => `<span class="pill ${st.level}">${esc(r)}</span>`).join('')}${stamp ? `<span class="pill blue">보냄 · ${esc(STAMPS.find((x) => x[0] === stamp.k)?.[1] ?? '')}</span>` : ''}</div>
        <div class="row stamps">${STAMPS.map(([k, l]) => `<button class="${stamp?.k === k ? 'on' : ''}" data-act="stamp" data-v="${k}" data-id="${s.id}">${l}</button>`).join('')}
          <input class="note" data-note="${s.id}" placeholder="세라 킴 박사 이름으로 보낼 한마디 (선택)" value="${esc(this.notes[s.id] ?? stamp?.msg ?? '')}" maxlength="60" style="flex:1;min-width:180px"></div>
        <div class="row">${kakao}</div></div>`;
    }).join('');
    return `<div class="card"><h2>오늘의 순찰 <small>하루 3~5분 · 위에서부터 차례로</small></h2>
      <p class="small muted">도장을 누르면 학생이 다음에 게임을 열 때 연구소 메시지함에 세라 킴 박사 편지로 도착해요. 한마디를 먼저 쓰고 도장을 누르면 같이 가요. 오래 쉰 학생은 카톡 문구를 복사해서 보내 주세요.</p>
      ${items || '<p class="empty">학생이 없어요.</p>'}</div>`;
  }

  // ---------- 숙제 의뢰 ----------
  #homework() {
    const rows = this.data.homework.map((h) => `<tr><td>${esc(this.cname(h.to))}</td><td>${h.days.map((d) => WD[d]).join(' ')}</td><td>${SUBJECTS[h.subject]}</td>
      <td>${esc(h.label)}</td><td>${HOW_PILL[h.how]?.(h) ?? ''}</td>
      <td><button class="danger" data-act="hwdel" data-v="${h.no}">지우기</button></td></tr>`).join('');
    const today = this.now.getDay();
    const todayList = this.data.homework.filter((h) => h.days.includes(today));
    return `<div class="card"><h2>오늘(${WD[today]}) 나가는 숙제 <small>${todayList.length}개</small></h2>
        <p class="small">${todayList.map((h) => `${esc(h.label)} → ${esc(this.cname(h.to))}`).join(' · ') || '오늘은 숙제가 없어요.'}</p></div>
      <div class="card"><h2>숙제 목록</h2><div class="scroll"><table><tr><th>누구에게</th><th>요일</th><th>과목</th><th>숙제</th><th>확인 방식</th><th></th></tr>${rows}</table></div></div>
      <form class="card" data-form="homework"><h2>새 숙제</h2>
        <div class="row"><label>누구에게<select name="to"><option value="all">모두</option>${this.data.students.map((s) => `<option value="${s.id}">${esc(s.cname)}</option>`).join('')}</select></label>
          <label>과목<select name="subject">${SUBJECTS.map((n, i) => `<option value="${i}">${n}</option>`).join('')}</select></label>
          <label>확인 방식<select name="how"><option value="timer">타이머 (분) · 공부한 분 + 보너스 10</option>${DONE_KINDS.map(([n, g, t], i) => `<option value="k${i}" ${i === 4 ? 'selected' : ''}>과제 완료 · ${n} · 게이지 +${g}${t ? ' (선생님 확인)' : ''}</option>`).join('')}</select></label>
          <label id="hw-amount" hidden>타이머 분<input name="amount" type="number" min="5" max="300" value="30" style="width:90px"></label></div>
        <p class="tiny muted">시간을 안 넣으려면 [숙제·문제집 (시간 없이 체크)]를 고르세요. 타이머: 모닥불 타이머로 그 과목을 정한 분만큼 하면 자동 완료. 과제 완료: 학생이 체크하면 바로 게이지가 들어가요. 요약정리 · 암기는 학생이 체크하면 [인증 요청] 탭에 오고, 선생님이 수락해야 게이지가 들어가요. 게이지 120 = 탐험 20분 정도예요.</p>
        <div class="row" style="margin-top:8px"><label style="flex:1">숙제 이름 (게임에 보이는 글)<input name="label" placeholder="예: 수학 익힘책 4쪽" maxlength="30" required></label></div>
        <div class="days-pick" style="margin-top:8px">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<label><input type="checkbox" name="d${d}" ${d >= 1 && d <= 5 ? 'checked' : ''}>${WD[d]}</label>`).join('')}</div>
        <div class="row end"><button class="primary">숙제 내기</button></div></form>`;
  }

  // ---------- 인증 요청 ----------
  #approve() {
    const rows = this.data.pending.map((p) => { const t = new Date(p.at); return `<tr><td><b>${esc(this.cname(p.id))}</b></td><td>${esc(p.quest)} <span class="pill gray">${p.kind}</span></td>
      <td class="small muted">${t.getMonth() + 1}/${t.getDate()} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}</td>
      <td class="row"><button class="primary" data-act="accept" data-v="${p.no}">수락</button><button data-act="reject" data-v="${p.no}">반려</button></td></tr>`; }).join('');
    return `<div class="card"><h2>인증 요청 <small>요약정리(+40) · 암기(+50)는 선생님이 수락해야 게이지가 들어가요</small></h2>
      ${rows ? `<div class="scroll"><table><tr><th>학생</th><th>퀘스트</th><th>누른 시각</th><th></th></tr>${rows}</table></div>` : '<p class="empty">기다리는 요청이 없어요.</p>'}
      <p class="tiny muted">반려하면 학생 게임에 "다시 해 볼까?" 알림이 가고, 퀘스트는 다시 할 수 있는 상태로 돌아가요.</p></div>`;
  }

  // ---------- 시험 점수 ----------
  #scores() {
    const rows = this.data.scores.map((x) => {
      const ex = Object.entries(x.extra || {}).map(([k, v]) => `${k} ${v}`).join(' · ');
      return `<tr><td><b>${esc(this.cname(x.id))}</b></td><td>${esc(x.exam)}</td><td>국 ${x.ko} · 영 ${x.en} · 수 ${x.ma}${ex ? `<br><span class="small muted">${esc(ex)}</span>` : ''}</td>
        <td>${Math.round((x.ko + x.en + x.ma) / 3)}</td>
        <td>${x.certified ? `<span class="pill">인증 ${x.certified.slice(5)}</span><br><span class="tiny muted">동굴 ${x.caveUntil.slice(5)}까지</span>` : `<button class="primary" data-act="certify" data-v="${x.no}">인증</button>`}</td>
        <td><button class="danger" data-act="scoredel" data-v="${x.no}">지우기</button></td></tr>`; }).join('');
    return `<div class="card"><h2>시험 점수 <small>인증하면 그 학생의 시험의 동굴이 14일 동안 열려요</small></h2>
        <div class="scroll"><table><tr><th>학생</th><th>시험</th><th>점수</th><th>국영수 평균</th><th>인증</th><th></th></tr>${rows || '<tr><td colspan="6" class="empty">아직 없어요.</td></tr>'}</table></div></div>
      <form class="card" data-form="score"><h2>점수 넣기</h2>
        <div class="row"><label>학생<select name="id">${this.data.students.map((s) => `<option value="${s.id}">${esc(s.cname)}</option>`).join('')}</select></label>
          <label>시험<select name="exam">${['1학기 중간', '1학기 기말', '2학기 중간', '2학기 기말'].map((e) => `<option>${e}</option>`).join('')}</select></label></div>
        <div class="row" style="margin-top:8px">${['국어|ko', '영어|en', '수학|ma'].map((p) => { const [n, k] = p.split('|'); return `<label>${n}<input name="${k}" type="number" min="0" max="100" required style="width:80px"></label>`; }).join('')}
          ${['사회', '과학', '한국사'].map((n) => `<label>${n} (선택)<input name="x_${n}" type="number" min="0" max="100" style="width:80px"></label>`).join('')}</div>
        <div class="row end"><button class="primary">저장</button></div>
        <p class="tiny muted">국어·영어·수학은 과목마다 80점부터 레어 던전(90점대 에픽, 100점 레전드)이 열리고, 지난 시험보다 10점 이상 오른 과목은 준레어 던전과 성적 상승 트로피가 열려요. 사회·과학·한국사는 80점 이상이면 보너스 스테이지가 열려요.</p></form>`;
  }

  // ---------- 공지·피드백 ----------
  #notice() {
    const rows = [...this.data.notices].reverse().map((n) => `<tr><td>${n.date.slice(5)}</td><td><span class="pill ${n.kind === '피드백' ? 'blue' : 'gray'}">${n.kind}</span></td><td>${esc(this.cname(n.to))}</td><td>${esc(n.text)}</td>
      <td><button class="danger" data-act="noticedel" data-v="${n.no}">지우기</button></td></tr>`).join('');
    return `<form class="card" data-form="notice"><h2>새 글</h2>
        <div class="row"><label>종류<select name="kind"><option>공지</option><option>업데이트</option><option>피드백</option></select></label>
          <label>누구에게<select name="to"><option value="all">모두</option>${this.data.students.map((s) => `<option value="${s.id}">${esc(s.cname)}</option>`).join('')}</select></label></div>
        <textarea name="text" maxlength="200" placeholder="공지는 연구소 공지 모니터에, 피드백은 세라 킴 박사의 말로 보여요." required style="margin-top:8px"></textarea>
        <div class="row end"><button class="primary">올리기</button></div></form>
      <div class="card"><h2>올린 글</h2><div class="scroll"><table><tr><th>날짜</th><th>종류</th><th>대상</th><th>내용</th><th></th></tr>${rows}</table></div></div>`;
  }

  // ---------- 학생 계정 ----------
  #students() {
    const rows = this.data.students.map((s) => { const l = new Date(s.lastLogin); return `<tr><td>${this.renaming === s.id ? `<div class="row"><input id="rename-input" value="${esc(s.cname)}" maxlength="8" style="width:120px"><button class="primary" data-act="renamesave" data-id="${s.id}">저장</button></div>` : `<b>${esc(s.cname)}</b>`}${/^test/.test(s.id) ? ' <span class="pill blue">테스트</span>' : ''}<br><span class="small muted">${esc(s.id)}</span></td>
      <td>${s.school}${s.grade}</td><td>${groupSel(s.group ?? CLASS_GROUPS[0], `data-group="${s.id}" aria-label="${esc(s.cname)} 반"`)}</td><td class="small">${s.lastLogin ? `${l.getMonth() + 1}/${l.getDate()} ${String(l.getHours()).padStart(2, '0')}시` : '-'}</td>
      <td>${s.active ? '<span class="pill">사용 중</span>' : '<span class="pill gray">멈춤</span>'}</td>
      <td class="row"><button data-act="rename" data-id="${s.id}">이름</button><button data-act="newpw" data-id="${s.id}">새 비밀번호</button>
        <button data-act="plink" data-id="${s.id}">보호자 링크</button><button data-act="entry" data-id="${s.id}">입장 안내</button>
        <button data-act="toggle" data-id="${s.id}">${s.active ? '멈추기' : '다시 사용'}</button><button class="danger" data-act="del" data-id="${s.id}">삭제</button></td></tr>`; }).join('');
    return `<div class="card"><h2>학생 계정 <small>${this.data.students.length}명 · 화면에는 캐릭터 이름만 보여요</small></h2>
      <div class="scroll"><table><tr><th>캐릭터</th><th>학년</th><th>반</th><th>마지막 접속</th><th>상태</th><th></th></tr>${rows}</table></div>
      <p class="tiny muted">반은 마을 칠판 랭킹을 나누는 기준이에요 (국영수 / 국영수 EBS / 영수 …). 바꾸면 바로 저장돼요.</p>
      <p class="tiny muted">아이디가 test로 시작하면 테스트 계정이에요: 새 기능을 먼저 받고, 랭킹과 주간 리포트에서 빠져요.</p></div>`;
  }

  // ---------- 계정 만들기 ----------
  #newAccount() {
    const sel = (n) => `<select name="${n}"><option>중</option><option selected>고</option></select>`;
    return `<form class="card" data-form="create"><h2>한 명 만들기</h2>
        <p class="small muted">보호자 동의를 먼저 받아 주세요. 동의한 날짜가 없으면 만들 수 없어요.
          <button type="button" class="ghost" data-act="consent">📋 보호자 초대 문구 복사 (동의 요청)</button></p>
        <div class="row"><label>아이디 (영문 소문자·숫자 3~20자)<input name="id" pattern="[a-z0-9_]{3,20}" placeholder="예: moon01" required></label>
          <label>캐릭터 이름 (8자까지)<input name="cname" maxlength="8" placeholder="예: 달빛궁수 (실명 말고)" required></label>
          <label>학교${sel('school')}</label><label>학년<select name="grade"><option>1</option><option>2</option><option>3</option></select></label>
          <label>반${groupSel(CLASS_GROUPS[0], 'name="group"')}</label>
          <label>하루 목표(분)<select name="goal">${[30, 60, 90, 120, 150, 180].map((m) => `<option ${m === 60 ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
          <label>보호자 동의일 (답장 받은 날)<input name="consent" type="date" required></label>
          <label>비밀번호 (비우면 자동)<input name="pw" minlength="6" placeholder="6자 이상, 비우면 자동"></label></div>
        <div class="row end"><button class="primary">만들기</button></div></form>
      <form class="card" data-form="bulk"><h2>여러 명 한 번에</h2>
        <p class="small muted">한 줄에 한 명: 아이디, 캐릭터 이름, 중/고, 학년, 보호자 동의일(YYYY-MM-DD). 비밀번호는 자동으로 만들어요.</p>
        <textarea name="lines" placeholder="moon01, 달빛궁수, 고, 1, 2026-12-01"></textarea>
        <div class="row end"><button class="primary">모두 만들기</button></div></form>`;
  }

  // ---------- 오류 기록 ----------
  #errors() {
    const rows = this.data.errors.map((e) => { const t = new Date(e.time); return `<tr><td class="small">${t.getMonth() + 1}/${t.getDate()} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}</td>
      <td>${esc(this.cname(e.id))}</td><td>${esc(e.ver)}</td><td>${esc(e.page)}</td><td>${esc(e.msg)}</td></tr>`; }).join('');
    return `<div class="card"><h2>오류 기록 <small>학생 폰에서 생긴 문제</small></h2>
      ${rows ? `<div class="scroll"><table><tr><th>시각</th><th>학생</th><th>버전</th><th>화면</th><th>내용</th></tr>${rows}</table></div><div class="row end"><button class="danger" data-act="errclear">모두 지우기</button></div>` : '<p class="empty">오류가 없어요.</p>'}</div>`;
  }

  // ---------- actions ----------
  #click(e) {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act, v = b.dataset.v, id = b.dataset.id, D = this.data;
    const s = id ? this.byId(id) : null;
    const done = (msg) => { this.#save(); this.render(); if (msg) this.toast(msg); };
    if (SERVER && this.#serverClick(act, v, id, s, b)) return;
    switch (act) {
      case 'tab': this.tab = v; this.flash = null; this.render(); window.scrollTo(0, 0); break;
      case 'refresh': this.now = new Date(); this.render(); this.toast('새로 고쳤어요'); break;
      case 'logout': this.signedIn = false; this.render(); break;
      case 'reset': this.#reset(); break;
      case 'copyflash': this.copy(this.flash.text, this.flash.title); break;
      case 'consent': this.copy(consentRequest({ link: this.link() }), '보호자 초대 문구'); break;
      case 'closeflash': this.flash = null; this.render(); break;
      case 'stamp': D.stamps[id + '|' + this.today()] = { k: v, msg: (this.notes[id] ?? '').trim() }; done(`${s.cname}에게 보냈어요`); break;
      case 'kakao': {
        const away = daysAway(s, this.now);
        this.copy(kakaoText(v, away, { char: s.cname, link: this.link(), plink: this.plink(s) }), v === 'parent' ? '보호자 카톡' : '학생 카톡');
        break;
      }
      case 'hwdel': D.homework = D.homework.filter((h) => h.no !== +v); done('숙제를 지웠어요'); break;
      case 'accept': case 'reject': {
        const p = D.pending.find((x) => x.no === +v); D.pending = D.pending.filter((x) => x.no !== +v);
        done(`${this.cname(p.id)} · ${p.quest} ${act === 'accept' ? '수락' : '반려'}했어요`); break;
      }
      case 'certify': {
        const x = D.scores.find((y) => y.no === +v); x.certified = this.today();
        const until = new Date(this.now); until.setDate(until.getDate() + 14); x.caveUntil = dayKey(until);
        done(`${this.cname(x.id)}의 시험의 동굴이 열렸어요`); break;
      }
      case 'scoredel': D.scores = D.scores.filter((y) => y.no !== +v); done(); break;
      case 'noticedel': D.notices = D.notices.filter((y) => y.no !== +v); done(); break;
      case 'rename': this.renaming = id; this.render(); this.root.querySelector('#rename-input')?.focus(); break;
      case 'renamesave': {
        const n = (this.root.querySelector('#rename-input')?.value || '').trim().slice(0, 8);
        this.renaming = null; if (n) { s.cname = n; done('이름을 바꿨어요'); } else this.render(); break;
      }
      case 'newpw': { const pw = randomPw(); this.flash = { title: `${s.cname} 새 비밀번호`, text: pw }; done(); break; }
      case 'plink': s.parentCode = Math.random().toString(36).slice(2, 10); this.flash = { title: `${s.cname} 보호자 링크 (새로 만들었어요. 예전 링크는 막혀요)`, text: this.plink(s) }; done(); break;
      case 'entry': this.flash = { title: `${s.cname} 입장 안내`, text: entryNote({ id: s.id, pw: '(새 비밀번호를 만들어 넣어 주세요)', cname: s.cname, link: this.link() }) }; this.render(); break;
      case 'toggle': s.active = !s.active; done(s.active ? '다시 사용해요' : '멈췄어요'); break;
      case 'del':
        if (b.dataset.sure) { D.students = D.students.filter((x) => x.id !== id); done('삭제했어요'); }
        else { b.dataset.sure = '1'; b.textContent = '정말 삭제'; }
        break;
      case 'errclear': D.errors = []; done('지웠어요'); break;
    }
  }

  #submit(f) {
    const D = this.data, fd = new FormData(f), g = (k) => String(fd.get(k) ?? '').trim();
    if (SERVER && this.#serverSubmit(f.dataset.form, g, fd)) return;
    switch (f.dataset.form) {
      case 'login': this.signedIn = true; this.render(); break;
      case 'homework': {
        const days = [0, 1, 2, 3, 4, 5, 6].filter((d) => fd.get('d' + d));
        if (!days.length) { this.toast('요일을 하나 이상 골라 주세요'); return; }
        D.homework.push({ no: this.nextNo(D.homework), to: g('to'), days, subject: +g('subject'), ...howOf(g('how')), amount: g('how') === 'timer' ? +g('amount') : 0, label: g('label') });
        this.#save(); this.render(); this.toast('숙제를 냈어요'); break;
      }
      case 'score': {
        const extra = {}; for (const n of ['사회', '과학', '한국사']) if (g('x_' + n)) extra[n] = +g('x_' + n);
        D.scores.push({ no: this.nextNo(D.scores), id: g('id'), exam: g('exam'), ko: +g('ko'), en: +g('en'), ma: +g('ma'), extra, certified: '', caveUntil: '' });
        this.#save(); this.render(); this.toast('저장했어요. [인증]을 누르면 동굴이 열려요'); break;
      }
      case 'notice':
        D.notices.push({ no: this.nextNo(D.notices), kind: g('kind'), to: g('to'), text: g('text'), date: this.today() });
        this.#save(); this.render(); this.toast('올렸어요'); break;
      case 'create': {
        const r = this.#addStudent({ id: g('id'), cname: g('cname'), school: g('school'), grade: +g('grade'), group: g('group'), goal: +g('goal'), consent: g('consent'), pw: g('pw') });
        if (r.error) { this.toast(r.error); return; }
        this.flash = { title: `${r.cname} 계정을 만들었어요 · 입장 안내`, text: entryNote({ ...r, link: this.link() }) };
        this.#save(); this.render(); break;
      }
      case 'bulk': {
        const out = [], bad = [];
        for (const line of g('lines').split('\n').map((l) => l.trim()).filter(Boolean)) {
          const [id, cname, school, grade, consent] = line.split(/\s*,\s*/);
          const r = this.#addStudent({ id, cname, school: school === '중' ? '중' : '고', grade: +grade || 1, goal: 60, consent });
          if (r.error) bad.push(`${line} → ${r.error}`); else out.push(entryNote({ ...r, link: this.link() }));
        }
        this.flash = { title: `${out.length}명 만들었어요${bad.length ? ` · ${bad.length}줄 실패` : ''}`, text: [...out, ...bad].join('\n\n') };
        this.#save(); this.render(); break;
      }
    }
  }

  #addStudent({ id, cname, school, grade, group, goal, consent, pw }) {
    id = String(id ?? '').toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(id)) return { error: '아이디는 영문 소문자·숫자·_ 3~20자로 해 주세요' };
    if (!cname) return { error: '캐릭터 이름을 넣어 주세요' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(consent ?? '')) return { error: '보호자 동의일을 넣어 주세요' };
    if (this.byId(id)) return { error: '이미 있는 아이디예요' };
    if (pw && pw.length < 6) return { error: '비밀번호는 6자 이상이에요' };
    const s = { id, cname: cname.slice(0, 8), school, grade, group: CLASS_GROUPS.includes(group) ? group : CLASS_GROUPS[0], goal, consent, created: this.today(), lastLogin: '', active: true, parentCode: Math.random().toString(36).slice(2, 10), daily: {}, lastFinish: null, title: '', region: 1 };
    this.data.students.push(s);
    return { id, cname: s.cname, pw: pw || randomPw() };
  }
}

/** A readable random password: 3 letters + 3 digits, no look-alike characters. */
function randomPw() {
  const L = 'abcdefghjkmnpqrstuvwxyz', N = '23456789', pick = (s) => s[Math.floor(Math.random() * s.length)];
  return pick(L) + pick(L) + pick(L) + pick(N) + pick(N) + pick(N);
}

window.academiaAdmin = new AdminApp(document.getElementById('app'));
