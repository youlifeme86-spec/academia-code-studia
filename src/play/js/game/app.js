// The app: save data, days and weeks, the study timer, the student's house, the lab and road panels.
// The world (town, forest, boss hall) lives in world.js.
import { BALANCE, clampGoal } from '../core/balance.js';
import { SUBJECT_COUNT, subjectName, zeroSubjects } from '../core/subjects.js';
import * as Ledger from '../core/ledger.js';
import { newLoadout, RECIPES, SLOT_NAMES, findItem, materialName, countOf, addMat, canCraft, craft, gearScore, canUnlockNext, formatMinutes, engravingOf } from '../core/gear.js';
import { newProgress, canFightWeekly, onWeeklyBossDefeated, onRegionBossDefeated, tryUnlockNext, regionName, LAST_BUILT_REGION } from '../core/progress.js';
import { MASTER_QUESTS, SELF_KINDS, MAX_SELF_PER_DAY, byTimer, selfNeedsAccept, selfTitle, completeByTimer, canAddSelf } from '../core/dailyQuests.js';
import { WEEKLY_BOSS, bossForRegion } from '../core/bosses.js';
import { StudyAudio } from './audio.js';
import { Ui, esc, bindActions } from './ui.js';
import { World } from './world.js';

const SAVE_KEY = 'academia_web_v1';
const UNDERSTAND = ['완벽', '대충', '모르겠음'];
const WEEK0 = Date.UTC(2026, 0, 5);   // a Monday

function freshSave() {
  return {
    ledger: Ledger.newLedger(), loadout: newLoadout(), progress: newProgress(),
    dungeonBroken: [], lastDay: '', lastWeek: -1, dayOffset: 0, exploreRegion: 1,
    masterLog: [], questState: MASTER_QUESTS.map(() => 0), selfQuests: [], expeditions: 0, inHouse: false,
    timer: { state: 'idle', subject: 2, minutes: 60, elapsed: 0, paused: 0, pauses: 0, away: 0, lastTick: 0, finishGauge: 0 },
  };
}

/** Everything outside the walkable world. */
export class AcademiaApp {
  constructor(els) {
    this.balance = BALANCE;
    this.els = els;
    this.ui = new Ui(els.modal, els.toast);
    this.audio = new StudyAudio();
    this.testSpeed = false;
    /** Test tools (gauge +100, next day, ...) only with ?test=1 in the link, so students do not see them. */
    this.showTools = new URLSearchParams(location.search).has('test');
    this.tab = 0; this.goalDraft = 90; this.selfSubject = 2; this.selfKind = 0;
    this.#load();
    this.#rollDays();
    this.world = new World(this, els.canvas, els.hud);
    this.world.enterTown(true);
    if (this.data.ledger.goalMinutes > 0) this.goalDraft = this.data.ledger.goalMinutes;
    bindActions(els.house, () => this.houseActions);
    els.toolsBtn.hidden = !this.showTools;
    els.toolsBtn.addEventListener('click', () => this.#openTools());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.data.timer.state === 'running') { this.data.timer.away++; this.save(); } });
    this.#showHouse(this.data.inHouse);
    if (this.data.timer.state === 'check') this.#checkPopup();
    this.last = performance.now();
    const loop = (now) => { this.#frame(now); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  // ---------- save, days, weeks ----------

  #load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { d = null; }
    const f = freshSave();
    this.data = d ? { ...f, ...d, ledger: { ...f.ledger, ...d.ledger }, loadout: { ...f.loadout, ...d.loadout }, progress: { ...f.progress, ...d.progress }, timer: { ...f.timer, ...d.timer } } : f;
    const D = this.data;
    if (D.ledger.todayBySubject?.length !== SUBJECT_COUNT) D.ledger.todayBySubject = zeroSubjects();
    if (D.ledger.totalBySubject?.length !== SUBJECT_COUNT) D.ledger.totalBySubject = zeroSubjects();
    while (D.questState.length < MASTER_QUESTS.length) D.questState.push(0);
    D.exploreRegion = Math.min(Math.max(1, D.exploreRegion), D.progress.unlockedRegion);
  }

  /** Writes the save to this browser. */
  save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch { /* storage full or blocked */ } }

  /** Today's date (local), shifted by the test tool's day offset. */
  today() { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + this.data.dayOffset); return d; }
  /** yyyy-mm-dd of today. */
  todayStr() { const d = this.today(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  #utcDay() { const d = this.today(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); }
  /** Day of the year (1..366). */
  dayOfYear() { const d = this.today(); return Math.round((this.#utcDay() - Date.UTC(d.getFullYear(), 0, 1)) / 864e5) + 1; }
  /** Week number since 2026-01-05 (Mondays). */
  week() { return Math.floor((this.#utcDay() - WEEK0) / (7 * 864e5)); }

  #rollDays() {
    const D = this.data;
    if (D.lastDay !== this.todayStr()) {
      if (D.lastDay) Ledger.newDay(D.ledger);
      D.lastDay = this.todayStr();
      D.questState = MASTER_QUESTS.map(() => 0);
      D.selfQuests = [];
    }
    const w = this.week();
    if (w !== D.lastWeek) {
      if (D.lastWeek >= 0) { D.dungeonBroken = []; this.toast('새 주가 시작됐어요. 숲길 모양이 바뀌고 바위와 상자가 다시 생겼어요'); }
      D.lastWeek = w;
    }
    this.save();
  }

  /** Short message at the top. */
  toast(s) { this.ui.toast(s); }
  /** Short vibration where supported (Android). */
  buzz(ms) { try { navigator.vibrate?.(ms); } catch { /* not supported */ } }

  #log(s) {
    const t = new Date(), hm = `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
    this.data.masterLog.unshift(`${hm}  ${s}`);
    this.data.masterLog.length = Math.min(this.data.masterLog.length, 40);
  }

  // ---------- frame and timer ----------

  #frame(now) {
    const dt = Math.max(0, (now - this.last) / 1000); this.last = now;
    this.#tickTimer();
    if (!this.data.inHouse) this.world.frame(dt);
    else this.#updateTimerView();
  }

  #tickTimer() {
    const t = this.data.timer, now = Date.now();
    if (t.state !== 'running' && t.state !== 'paused') { t.lastTick = now; return; }
    const dt = Math.max(0, (now - (t.lastTick || now)) / 1000) * (this.testSpeed ? 60 : 1);
    t.lastTick = now;
    if (t.state === 'running') {
      t.elapsed += dt;
      if (t.elapsed >= t.minutes * 60) { t.elapsed = t.minutes * 60; this.#finishTimer(); return; }
    } else {
      t.paused += dt;
      if (t.paused > this.balance.maxPauseSeconds) { this.#resetTimer('일시정지가 10분을 넘어서 타이머가 처음으로 돌아갔어요'); return; }
    }
    if ((this.saveT = (this.saveT ?? 0) + 1) % 120 === 0) this.save();
  }

  #startTimer() {
    if (!Ledger.hasGoal(this.data.ledger)) { this.toast('먼저 오늘의 목표를 정해 주세요'); return; }
    const t = this.data.timer;
    Object.assign(t, { state: 'running', elapsed: 0, paused: 0, pauses: 0, away: 0, lastTick: Date.now(), finishGauge: 0, understanding: 1 });
    this.audio.play();
    this.toast('공부 시작! 중간에 방을 나가면 타이머가 처음으로 돌아가요');
    this.save(); this.renderHouse();
  }
  #pauseTimer() {
    const t = this.data.timer;
    if (t.pauses >= this.balance.maxPauses) { this.toast('일시정지는 두 번까지예요'); return; }
    t.pauses++; t.state = 'paused'; t.paused = 0; this.audio.pause(); this.save(); this.renderHouse();
  }
  #resumeTimer() { this.data.timer.state = 'running'; this.audio.play(); this.save(); this.renderHouse(); }

  /** Leaving the room or quitting: the run is thrown away, no gauge. */
  #resetTimer(why) {
    const t = this.data.timer;
    this.#log(`${subjectName(t.subject)} ${t.minutes}분 타이머 리셋 (${Math.floor(t.elapsed / 60)}분에서 멈춤, 인정 0분)`);
    t.state = 'idle'; this.audio.stop(); this.ui.closeModal();
    this.toast(why); this.save(); this.renderHouse();
  }

  /** The timer reached its end: pay the gauge, finish timer quests, ask for the check. */
  #finishTimer() {
    const D = this.data, t = D.timer, before = D.ledger.gauge;
    Ledger.addStudy(D.ledger, t.subject, t.minutes, true, this.balance);
    for (const i of completeByTimer(D.questState, D.ledger.todayBySubject)) { Ledger.addQuest(D.ledger, this.balance); this.#log('퀘스트 완료: ' + MASTER_QUESTS[i].title); }
    t.finishGauge = D.ledger.gauge - before; t.state = 'check';
    this.audio.chime(); this.buzz(200);
    this.save(); this.renderHouse(); this.#checkPopup();
  }

  #checkPopup() {
    const D = this.data, t = D.timer, b = this.balance;
    const draw = () => this.ui.modal(`<h2>공부 완료! <small>${subjectName(t.subject)} ${t.minutes}분</small></h2>
      <p class="big-gain">포커스 게이지 +${t.finishGauge} <small>(지금 ${D.ledger.gauge} / ${b.gaugeCap})</small></p>
      <p>이해도는 어땠어요?</p>
      <div class="chips">${UNDERSTAND.map((u, i) => `<button class="chip ${t.understanding === i ? 'on' : ''}" data-act="u" data-v="${i}">${u}</button>`).join('')}</div>
      <p>한 줄 요약 <small>(쓰면 게이지 +${b.summaryGauge})</small></p>
      <input id="summary" maxlength="60" placeholder="오늘 공부한 내용을 한 줄로" value="${esc(this.summaryDraft ?? '')}">
      <div class="row end"><button class="primary" data-act="send">마스터에게 보내기</button></div>`, {
      u: (el) => { this.summaryDraft = document.getElementById('summary').value; t.understanding = +el.dataset.v; draw(); },
      send: () => this.#submitCheck(document.getElementById('summary').value),
    }, { dismissable: false });
    draw();
  }

  #submitCheck(summary) {
    const D = this.data, t = D.timer, before = D.ledger.gauge, s = summary.trim();
    if (s) Ledger.addSummary(D.ledger, this.balance);
    this.#log(`${subjectName(t.subject)} ${t.minutes}분 완주 · 이해도 ${UNDERSTAND[t.understanding ?? 1]}${s ? ' · 요약: ' + s : ''} · 멈춤 ${t.pauses}회 · 자리 비움 ${t.away}회`);
    t.state = 'idle'; this.summaryDraft = '';
    const extra = D.ledger.gauge - before;
    this.ui.closeModal();
    this.toast('마스터에게 보냈어요!' + (extra > 0 ? ` 요약 보너스 게이지 +${extra}` : ''));
    this.save(); this.renderHouse();
  }

  #confirmPopup(leaving) {
    const t = this.data.timer;
    this.ui.modal(`<h2>${leaving ? '지금 나가면' : '그만하면'} 타이머가 처음으로 돌아가요</h2>
      <p>지금까지 ${Math.floor(t.elapsed / 60)}분 공부했어요. 끝까지 해야 게이지 ${t.minutes}을 받아요.</p>
      <div class="row end"><button class="primary" data-act="stay">계속 공부하기</button><button data-act="reset">${leaving ? '나가기' : '그만하기'} (리셋)</button></div>`, {
      stay: () => this.ui.closeModal(),
      reset: () => { this.#resetTimer('타이머가 처음으로 돌아갔어요'); if (leaving) this.#leaveHouse(); },
    });
  }

  // ---------- house, town and runs ----------

  #showHouse(v) {
    this.els.house.hidden = !v;
    this.world.setVisible(!v);
    if (v) this.renderHouse();
  }

  /** Walks into the house: the study room screen. */
  enterHouse() { this.data.inHouse = true; this.save(); this.#showHouse(true); }
  #leaveHouse() { this.data.inHouse = false; this.save(); this.world.enterTown(true); this.#showHouse(false); }

  /** The east road start circle: pays the gauge and starts a field run. */
  startFieldFromTown() {
    if (!Ledger.trySpend(this.data.ledger, this.balance.exploreCost)) { this.toast(`게이지가 ${this.balance.exploreCost} 필요해요. 집 책상에서 공부해서 채워 주세요!`); return; }
    this.data.expeditions++; this.save();
    this.world.startField(this.data.exploreRegion);
  }

  #startBoss(boss) {
    if (!Ledger.trySpend(this.data.ledger, this.balance.bossCost)) { this.toast(`보스전에는 게이지 ${this.balance.bossCost}이 필요해요`); return false; }
    this.data.expeditions++; this.save();
    this.world.startBoss(boss, boss.weekly ? this.data.exploreRegion : boss.region);
    return true;
  }

  /** Called by the world when a run or boss fight ends. */
  endExplore(loot, defeated) {
    const D = this.data;
    for (const [id, n] of loot) addMat(D.loadout, id, n);
    if (defeated) { if (defeated.weekly) onWeeklyBossDefeated(D.progress, this.week()); else onRegionBossDefeated(D.progress); }
    this.save();
  }

  /** What 차이안 says in town: today's state and the next thing to do. */
  masterLine() {
    const D = this.data, L = D.ledger, b = this.balance;
    const done = D.questState.filter((q) => q === 2).length;
    if (!Ledger.hasGoal(L)) return '왔구나! 오늘 목표부터 정하자. 집 책상에서 30분~180분 중에 골라. 목표가 곧 오늘 게이지 크기야.';
    if (L.goalBonusGiven) return `오늘 목표 달성! 잘했어. 오늘은 보스에게 주는 피해가 ${b.goalBuffMultiplier}배야. 위쪽 길의 주간 보스에 도전해 봐.`;
    if (done < D.questState.length) return `오늘 숙제 ${done}/${D.questState.length}개 했네. 남은 숙제를 마치면 게이지가 +${b.questGauge}씩 생겨.`;
    return `오늘 ${L.studiedToday}분 공부했어. 목표까지 ${Math.max(0, L.goalMinutes - L.studiedToday)}분 남았어. 게이지가 ${L.gauge} 있으니 숲길 탐험도 다녀와.`;
  }

  #stateText(st, q) {
    if (st === 2) return '<span class="ok">완료</span>';
    if (st === 1) return '<span class="wait">수락 대기</span>';
    return q && byTimer(q) ? '타이머로 진행' : '할 일';
  }

  /** Today's quests for the town HUD. */
  questTrackerHtml() {
    const D = this.data;
    const rows = MASTER_QUESTS.map((q, i) => {
      const st = D.questState[i], prog = byTimer(q) && st !== 2 ? ` <span class="dim">${Math.min(q.minutes, D.ledger.todayBySubject[q.subject])}/${q.minutes}분</span>` : '';
      return `<li class="${st === 2 ? 'done' : ''}">${st === 2 ? '✔' : '□'} ${esc(q.title)}${prog}${st === 1 ? ' <span class="wait">수락 대기</span>' : ''}</li>`;
    });
    D.selfQuests.forEach((s) => rows.push(`<li class="${s.state === 2 ? 'done' : ''}">${s.state === 2 ? '✔' : '□'} [셀프] ${esc(s.title)}${s.state === 1 ? ' <span class="wait">수락 대기</span>' : ''}</li>`));
    return `<b>오늘의 퀘스트</b><ul>${rows.join('')}</ul>`;
  }

  /** North road: weekly / monthly bosses, grade dungeons, next region door. */
  roadPanelHtml() {
    const D = this.data, pr = D.progress, b = this.balance, score = gearScore(D.loadout, b);
    const ok = '<span class="ok">✔</span>', no = '<span class="bad">✘</span>', wk = WEEKLY_BOSS;
    const wkOpen = canFightWeekly(pr, this.week());
    const rb = bossForRegion(pr.unlockedRegion), next = pr.unlockedRegion + 1;
    return `<div class="road">
      <div class="rowline"><div><b>주간 보스 · ${wk.name}</b><br><small>체력 ${wk.hp} · 게이지 ${b.bossCost} · 보상 ${rewardText(wk)}</small></div>
        <button class="primary" data-act="weekly" ${wkOpen ? '' : 'disabled'}>${wkOpen ? '도전' : '이번 주 완료'}</button></div>
      <div class="rowline"><div><b>월간 보스</b><br><small class="info">준비 중이에요.</small></div></div>
      <div class="rowline"><div><b>성적 동굴 (국영수 평균)</b><br><small class="info">중간·기말이 끝나고 마스터가 점수를 넣으면 2주 동안 열려요. 지금은 잠겨 있어요.</small></div></div>
      <div class="rowline"><div><b>사회·과학·한국사 보너스 스테이지</b><br><small class="info">시험 점수 80~100점일 때 열려요. 지금은 잠겨 있어요.</small></div></div>
      ${rb ? `<div class="rowline"><div><b>${pr.unlockedRegion}지역 보스 · ${rb.name}</b> <small>숲길 맨 위의 보스 문에서 도전해요</small><br>
        <small>${score >= pr.unlockedRegion - 0.0001 ? ok : no} 장비 점수 ${pr.unlockedRegion}.00 이상 (지금 ${score.toFixed(2)}) &nbsp; ${pr.regionBossDefeated ? ok : no} 보스 처치</small></div></div>` : ''}
      <div class="rowline"><div><b>${next}지역 ${regionName(next)}</b></div>
        ${pr.unlockedRegion >= LAST_BUILT_REGION ? '<small>다음 버전에서</small>' : `<button class="primary" data-act="unlock" ${canUnlockNext(pr.unlockedRegion, score, pr.regionBossDefeated) ? '' : 'disabled'}>문 열기</button>`}</div>
    </div>`;
  }

  /** Buttons of the road panel. redraw() refreshes the card; closed() is called when a fight starts. */
  roadPanelActions(redraw, closed) {
    const D = this.data;
    return {
      weekly: () => { if (canFightWeekly(D.progress, this.week())) { closed(); if (!this.#startBoss(WEEKLY_BOSS)) redraw(); } },
      unlock: () => {
        if (tryUnlockNext(D.progress, gearScore(D.loadout, this.balance))) {
          D.exploreRegion = D.progress.unlockedRegion;
          const r = D.progress.unlockedRegion;
          this.#log(`${r}지역 ${regionName(r)} 해금`);
          this.toast(`${r}지역 ${regionName(r)}이 열렸어요! 숲길 탐험에서 고를 수 있어요.`);
          this.save(); redraw();
        }
      },
    };
  }

  /** Lab: homework status and what was sent to the master. */
  labPanelHtml() {
    const D = this.data;
    const rows = MASTER_QUESTS.map((q, i) => `<li>${esc(q.title)} · ${this.#stateText(D.questState[i], q)}</li>`)
      .concat(D.selfQuests.map((s) => `<li>[셀프] ${esc(s.title)} · ${this.#stateText(s.state, null)}</li>`));
    const log = D.masterLog.slice(0, 6).map((s) => `<li>${esc(s)}</li>`).join('') || '<li class="dim">아직 보낸 기록이 없어요.</li>';
    return `<h3>오늘의 숙제</h3><ul class="plain">${rows.join('')}</ul>
      <h3>마스터에게 보낸 기록 <small class="info">나중에는 선생님 화면(구글 시트)으로 가요</small></h3><ul class="plain small">${log}</ul>`;
  }

  // ---------- the house screen ----------

  /** Redraws the study room. */
  renderHouse() {
    if (this.els.house.hidden) return;
    const D = this.data, L = D.ledger, b = this.balance, d = this.today();
    const tabs = ['책상 · 타이머', '작업대 · 장비', '가방', '마스터 기록'];
    const body = [this.#deskTab, this.#workbenchTab, this.#bagTab, this.#logTab][this.tab].call(this);
    const scroll = this.els.house.querySelector('.content')?.scrollTop ?? 0;
    this.els.house.innerHTML = `
      <header>
        <div class="ttl"><b>학생 집</b> <small>${d.getMonth() + 1}월 ${d.getDate()}일 · 탐험지 ${D.exploreRegion}지역 ${regionName(D.exploreRegion)}</small></div>
        <div class="gauge"><span>포커스 게이지</span><div class="bar"><i style="width:${100 * L.gauge / b.gaugeCap}%"></i></div><b>${L.gauge}</b><small>/ ${b.gaugeCap}</small></div>
        ${this.showTools ? '<button class="chip small" data-act="tools">테스트 도구</button>' : ''}
        <button class="primary" data-act="leave">마을로 나가기</button>
      </header>
      <nav>${tabs.map((t, i) => `<button class="chip ${this.tab === i ? 'on' : ''}" data-act="tab" data-v="${i}">${t}</button>`).join('')}</nav>
      <section class="content">${body}</section>`;
    if (this.tab === this.lastTab) this.els.house.querySelector('.content').scrollTop = scroll;
    this.lastTab = this.tab;
    this.#updateTimerView();
  }

  #updateTimerView() {
    const el = this.els.house.querySelector('#timer-left'); if (!el) return;
    const t = this.data.timer, left = Math.max(0, t.minutes * 60 - t.elapsed);
    const s = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
    if (el.textContent !== s) { el.textContent = s; const bar = this.els.house.querySelector('#timer-bar'); if (bar) bar.style.width = (100 * t.elapsed / (t.minutes * 60)) + '%'; }
  }

  #deskTab() {
    const D = this.data, L = D.ledger, b = this.balance, t = D.timer;
    const subjChips = (cur, act) => Array.from({ length: SUBJECT_COUNT }, (_, i) => `<button class="chip ${cur === i ? 'on' : ''}" data-act="${act}" data-v="${i}">${subjectName(i)}</button>`).join('');
    let timer;
    if (t.state === 'idle' || t.state === 'check') {
      timer = `<div class="chips">${subjChips(t.subject, 'tsubj')}</div>
        <div class="chips">${b.timerChoices.map((m) => `<button class="chip ${t.minutes === m ? 'on' : ''}" data-act="tmin" data-v="${m}">${m}분</button>`).join('')}
          <button class="primary" data-act="start">공부 시작</button>
          <button class="chip ${this.audio.enabled ? 'on' : ''}" data-act="sound">${this.audio.enabled ? '♪ 소리 켜짐' : '소리 꺼짐'}</button></div>
        <p class="dim">끝까지 하면 ${t.minutes}분만큼 게이지가 들어와요. <span class="warn">중간에 방을 나가면 타이머가 처음으로 돌아가요.</span></p>`;
    } else {
      timer = `<div class="clock"><b id="timer-left">--:--</b> <span>${subjectName(t.subject)} ${t.minutes}분${t.state === 'paused' ? ' <span class="warn">일시정지</span>' : ''}</span></div>
        <div class="bar wide"><i id="timer-bar" style="width:0%"></i></div>
        <div class="chips">${t.state === 'running' ? `<button class="chip" data-act="pause">일시정지 (${b.maxPauses - t.pauses}번 남음)</button>` : '<button class="primary" data-act="resume">다시 시작</button>'}
          <button class="chip" data-act="quit">그만하기</button>
          <button class="chip ${this.audio.enabled ? 'on' : ''}" data-act="sound">${this.audio.enabled ? '♪ 소리 켜짐' : '소리 꺼짐'}</button></div>
        <p class="warn">지금 방을 나가거나 그만하면 타이머가 처음으로 돌아가고 게이지를 받지 못해요.</p>`;
    }
    const quests = MASTER_QUESTS.map((q, i) => {
      const st = D.questState[i];
      const how = byTimer(q) ? `<small>(${subjectName(q.subject)} 타이머 ${Math.min(q.minutes, L.todayBySubject[q.subject])}/${q.minutes}분)</small>` : q.needsAccept ? '<small>(마스터 수락 필요)</small>' : '';
      return `<div class="rowline"><div>· ${esc(q.title)} ${how} &nbsp; ${this.#stateText(st, q)}</div>
        ${!byTimer(q) && st === 0 ? `<button class="chip" data-act="qproof" data-v="${i}">인증하기</button>` : ''}</div>`;
    }).join('');
    const selfs = D.selfQuests.map((s, i) => `<div class="rowline"><div>· ${esc(s.title)} ${s.needsAccept ? '<small>(마스터 수락 필요)</small>' : ''} &nbsp; ${this.#stateText(s.state, null)}</div>
      ${s.state === 0 ? `<button class="chip" data-act="sproof" data-v="${i}">인증하기</button>` : ''}</div>`).join('');
    const addSelf = canAddSelf(D.selfQuests.length)
      ? `<div class="chips">${subjChips(this.selfSubject, 'ssubj')}</div>
         <div class="chips">${SELF_KINDS.map((k, i) => `<button class="chip ${this.selfKind === i ? 'on' : ''}" data-act="skind" data-v="${i}">${k}</button>`).join('')}
           <button class="primary" data-act="sadd">추가</button></div>`
      : '<p class="dim">오늘 셀프 퀘스트는 다 정했어요.</p>';
    return `
      <h3>1. 오늘의 목표</h3>
      ${Ledger.hasGoal(L) ? '' : '<p class="dim">목표를 정해야 게이지가 생겨요. 오늘 목표 시간이 곧 오늘 게이지의 크기예요.</p>'}
      <div class="chips"><button class="chip" data-act="gminus">−30</button><b class="goal">${this.goalDraft}분</b><button class="chip" data-act="gplus">+30</button>
        <button class="primary" data-act="goal">${Ledger.hasGoal(L) ? '목표 올리기' : '목표 정하기'}</button></div>
      ${Ledger.hasGoal(L) ? `<p>오늘 ${L.studiedToday}분 / 목표 ${L.goalMinutes}분 ${L.goalBonusGiven ? '<span class="ok">목표 달성!</span>' : ''}</p>
        <div class="bar wide green"><i style="width:${100 * Ledger.goalProgress(L)}%"></i></div>` : ''}
      <h3>2. 집중 타이머 <small class="info">과목과 시간을 고르고 시작해요. 끝까지 가면 게이지가 들어와요.</small></h3>
      ${timer}
      <h3>3. 오늘의 퀘스트 <small class="info">마스터가 준 퀘스트 · 완료하면 게이지 +${b.questGauge}</small></h3>
      ${quests}
      <h3>4. 셀프 퀘스트 <small class="info">내가 정하는 공부 · 하루 ${MAX_SELF_PER_DAY}개까지 (${D.selfQuests.length}/${MAX_SELF_PER_DAY})</small></h3>
      ${selfs}${addSelf}`;
  }

  #workbenchTab() {
    const lo = this.data.loadout, score = gearScore(lo, this.balance);
    const eq = SLOT_NAMES.map((n, s) => {
      const d = findItem(lo.equipped[s]), eng = engravingOf(lo, lo.equipped[s]);
      return `<li>${n}: <b>${esc(d.name)}</b> (${d.tier}등급) ${eng ? `<small class="eng">${esc(eng)}</small>` : ''}</li>`;
    }).join('');
    const recipes = RECIPES.map((r, i) => {
      const parts = r.inputs.map(([id, n]) => { const have = countOf(lo, id); return `<span class="${have >= n ? '' : 'bad'}">${materialName(id)} ${have}/${n}</span>`; }).join(' · ');
      return `<div class="rowline"><div><b>${esc(r.output.name)}</b> <small>(${SLOT_NAMES[r.output.slot]} ${r.output.tier}등급)</small><br><small>${parts} &nbsp; <span class="info">${esc(r.output.desc)}</span></small></div>
        <button class="primary" data-act="craft" data-v="${i}" ${canCraft(lo, r) ? '' : 'disabled'}>만들기</button></div>`;
    }).join('');
    return `<h3>장착 중인 메인 장비 <small class="info">공격템 + 방어템 + 펫템 평균이 지역 해금 기준이에요</small></h3>
      <ul class="plain">${eq}</ul><p class="score">장비 점수 <b>${score.toFixed(2)}</b></p>
      <p class="info small">다음 지역을 여는 조건은 마을 위쪽 던전 길에서 확인해요.</p>
      <h3>제작</h3>${recipes}`;
  }

  #bagTab() {
    const D = this.data, lo = D.loadout, L = D.ledger;
    const mats = Object.entries(lo.mats).filter(([, n]) => n > 0).map(([id, n]) => `<li>${materialName(id)} <b>x${n}</b></li>`).join('');
    const gear = lo.owned.map((g) => `<li>${esc(findItem(g.id).name)} <small class="eng">${esc(g.engraving)}</small> <small>· ${g.madeOn}</small></li>`).join('');
    const study = L.totalBySubject.map((m, i) => (m > 0 ? `<li>${subjectName(i)} ${formatMinutes(m)}</li>` : '')).join('');
    return `<h3>재료</h3>${mats ? `<ul class="plain grid">${mats}</ul>` : '<p class="dim">아직 재료가 없어요. 공부해서 게이지를 채우고 탐험을 떠나요.</p>'}
      <h3>만든 장비</h3>${gear ? `<ul class="plain">${gear}</ul>` : '<p class="dim">아직 없어요.</p>'}
      <h3>지금까지 공부한 시간</h3>${study ? `<ul class="plain">${study}</ul>` : '<p class="dim">아직 없어요.</p>'}
      <p class="dim">탐험 ${D.expeditions}회</p>`;
  }

  #logTab() {
    const log = this.data.masterLog.map((s) => `<li>${esc(s)}</li>`).join('');
    return `<h3>마스터에게 보낸 기록 <small class="info">나중에는 이 내용이 선생님 화면(구글 시트)으로 가요</small></h3>
      ${log ? `<ul class="plain">${log}</ul>` : '<p class="dim">아직 보낸 기록이 없어요.</p>'}`;
  }

  get houseActions() {
    const D = this.data, L = D.ledger, b = this.balance, t = D.timer, r = () => this.renderHouse();
    const proof = (q, label) => {
      if (q.needsAccept) { this.#log(`${label} 인증 요청: ${q.title}`); this.toast('마스터에게 인증을 요청했어요'); return 1; }
      const g = Ledger.addQuest(L, b); this.#log(`${label} 확정: ${q.title}`); this.toast(`${label} 완료! 게이지 +${g}`); return 2;
    };
    return {
      leave: () => {
        if (t.state === 'running' || t.state === 'paused') this.#confirmPopup(true);
        else if (t.state === 'check') this.#checkPopup();
        else this.#leaveHouse();
      },
      tab: (el) => { this.tab = +el.dataset.v; r(); },
      tools: () => this.#openTools(),
      gminus: () => { this.goalDraft = clampGoal(this.goalDraft - b.goalStep, b); r(); },
      gplus: () => { this.goalDraft = clampGoal(this.goalDraft + b.goalStep, b); r(); },
      goal: () => {
        if (Ledger.setGoal(L, this.goalDraft, b)) { this.toast(`오늘 목표 ${L.goalMinutes}분! 지키면 보너스 게이지 +${b.goalBonusGauge}`); this.save(); }
        else this.toast('오늘 정한 목표는 줄일 수 없어요');
        r();
      },
      tsubj: (el) => { t.subject = +el.dataset.v; r(); },
      tmin: (el) => { t.minutes = +el.dataset.v; r(); },
      start: () => this.#startTimer(),
      pause: () => this.#pauseTimer(),
      resume: () => this.#resumeTimer(),
      quit: () => this.#confirmPopup(false),
      sound: () => { this.audio.enabled = !this.audio.enabled; if (this.audio.enabled && t.state === 'running') this.audio.play(); r(); },
      qproof: (el) => { const i = +el.dataset.v; D.questState[i] = proof(MASTER_QUESTS[i], '퀘스트'); this.save(); r(); },
      sproof: (el) => { const s = D.selfQuests[+el.dataset.v]; s.state = proof(s, '셀프 퀘스트'); this.save(); r(); },
      ssubj: (el) => { this.selfSubject = +el.dataset.v; r(); },
      skind: (el) => { this.selfKind = +el.dataset.v; r(); },
      sadd: () => {
        const title = selfTitle(this.selfSubject, this.selfKind);
        if (D.selfQuests.some((s) => s.title === title)) this.toast('이미 같은 셀프 퀘스트가 있어요');
        else { D.selfQuests.push({ title, state: 0, needsAccept: selfNeedsAccept(this.selfKind) }); this.#log('셀프 퀘스트 추가: ' + title); this.toast('셀프 퀘스트 추가: ' + title); this.save(); }
        r();
      },
      craft: (el) => {
        const rec = RECIPES[+el.dataset.v];
        const g = craft(D.loadout, rec, L.totalBySubject.slice(), this.todayStr());
        if (g) { this.toast(`${rec.output.name} 완성! "${g.engraving}"`); this.save(); }
        r();
      },
    };
  }

  // ---------- test tools ----------

  #openTools() {
    const D = this.data, b = this.balance;
    const waiting = D.questState.filter((s) => s === 1).length + D.selfQuests.filter((s) => s.state === 1).length;
    const redraw = () => { this.save(); this.renderHouse(); this.#openTools(); };
    this.ui.modal(`<h2>테스트 도구 <small>선생님 확인용</small></h2><div class="col">
      <button class="chip ${this.testSpeed ? 'on' : ''}" data-act="speed">${this.testSpeed ? '배속 켜짐 (1초 = 1분)' : '타이머 배속 (1초 = 1분)'}</button>
      <button class="chip" data-act="gauge">게이지 +100</button>
      <button class="chip" data-act="accept" ${waiting ? '' : 'disabled'}>기다리는 인증 모두 수락 (${waiting}개)</button>
      <button class="chip" data-act="mats">재료 세트 받기</button>
      <button class="chip" data-act="day">다음 날로 넘기기</button>
      <button class="chip" data-act="wipe">저장 지우고 처음부터</button></div>
      <div class="row end"><button class="primary" data-act="close">닫기</button></div>`, {
      speed: () => { this.testSpeed = !this.testSpeed; redraw(); },
      gauge: () => { D.ledger.gauge = Math.min(b.gaugeCap, D.ledger.gauge + 100); redraw(); },
      accept: () => {
        let g = 0;
        D.questState.forEach((s, i) => { if (s === 1) { D.questState[i] = 2; g += Ledger.addQuest(D.ledger, b); } });
        D.selfQuests.forEach((s) => { if (s.state === 1) { s.state = 2; g += Ledger.addQuest(D.ledger, b); } });
        this.toast(`마스터가 수락했어요! 게이지 +${g}`); redraw();
      },
      mats: () => { [['copper', 20], ['gel', 10], ['clay', 10], ['iron', 10], ['boss_essence', 4]].forEach(([id, n]) => addMat(D.loadout, id, n)); this.toast('재료 세트를 받았어요'); redraw(); },
      day: () => { D.dayOffset++; this.#rollDays(); this.goalDraft = 90; this.toast('다음 날이에요. 남은 게이지는 그대로 이월됐어요.'); redraw(); },
      wipe: () => { localStorage.removeItem(SAVE_KEY); this.audio.stop(); this.data = freshSave(); this.#rollDays(); this.ui.closeModal(); this.world.enterTown(true); this.#showHouse(false); this.toast('처음부터 다시 시작해요'); },
      close: () => this.ui.closeModal(),
    });
  }
}

function rewardText(boss) { return boss.rewards.map(([id, n]) => `${materialName(id)} ${n}`).join(', '); }
