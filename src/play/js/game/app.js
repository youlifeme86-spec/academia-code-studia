// The app: save data, days and weeks, the study timer, the student's house, the lab and road panels.
// The world (town, forest, boss hall) lives in world.js.
import { BALANCE, clampGoal } from '../core/balance.js';
import { SUBJECT_COUNT, subjectName, zeroSubjects } from '../core/subjects.js';
import * as Ledger from '../core/ledger.js';
import { Slot, newLoadout, STARTER, RECIPES, SLOT_NAMES, findItem, materialName, countOf, addMat, canCraft, craft, gearScore, canUnlockNext, formatMinutes, engravingOf, equip } from '../core/gear.js';
import { playerStats, wornSlotOf } from '../core/stats.js';
import { WEAPON_TYPES, NEW_TYPES, weaponTypeOf, weaponType } from '../core/weapons.js';
import { sheets, frameUrl, loadVariant, images } from './sprites.js';
import { BODIES, HAIR_COLORS, PARTNERS, newLook, fixLook, bodyOf, partnerOf, heroSheetOf, hairShows, todayParty } from '../core/looks.js';
import { ONLINE, api, loadSession, saveSession, reportError } from './net.js';
import { pickSave, makeRecord, summaryOf, mergeExams, STAMP_LABELS } from '../core/sync.js';
import { CLOTH_SLOTS, closetOf, clothesFor, isUnlocked, worn, clothesBonus, nextUnlock } from '../core/outfits.js';
import { newProgress, canFightWeekly, onWeeklyBossDefeated, onRegionBossDefeated, tryUnlockNext, regionName, LAST_BUILT_REGION } from '../core/progress.js';
import { perkName } from '../core/perks.js';
import { TUTORIAL, newTutorial, guideView, tutorialEvent, restartTutorial, ARRIVE_DIST, GUIDE_NAME, markTutorialDone, applyTutorialDone } from '../core/tutorial.js';

/** localStorage: students (owner ids) who finished or skipped the tutorial on this phone. */
const TUT_DONE_KEY = 'academia_tut_done_v1';
const readTutDone = () => { try { return JSON.parse(localStorage.getItem(TUT_DONE_KEY) || '[]'); } catch { return []; } };
const writeTutDone = (owner, done) => { try { localStorage.setItem(TUT_DONE_KEY, JSON.stringify(markTutorialDone(readTutDone(), owner, done))); } catch { /* blocked */ } };
import { MASTER_QUESTS, homeworkQuests, remapStates, applyDecisions, SELF_KINDS, MAX_SELF_PER_DAY, byTimer, completeByTimer, canAddSelf, SELF_HOW, SELF_MINUTES, newSelfQuest, selfProgress, completeSelfByTimer, questGauge, selfNeedsAccept } from '../core/dailyQuests.js';
import { WEEKLY_BOSS, bossForRegion } from '../core/bosses.js';
import { CAVE, EXAM_NAMES, newExam, certify, caveView, caveBoss, sumBonus } from '../core/gradeCave.js';
import { newAttendance, canOpenGift, openGift, shieldReady, achievements, titlesOf, studyFeedback } from '../core/lab.js';
import { NOTICES, UPDATES, PETS, DUNGEON_GUIDE, SAMPLE_FRIENDS } from './content.js';
import { TIP_NPCS, tipFor, talkToNpc, NPC_BOND_MAX } from '../core/town.js';
import { CLASS_GROUPS, SAMPLE_CLASSMATES, boardFor, buffOffer, buffReady, activeBuff, buffBonus, HATCHED_PETS, HATCH_MINUTES, STARTER_HATCH_MINUTES, hatchProgress } from '../core/town.js';
import { PET, PET_ABILITIES, STAGES, newPet, rollPetDay, care, moodOf, petBonus, stageOf, xpToNext } from '../core/pets.js';
import { TIER_OF_GRADE } from '../core/gradeCave.js';
import { emoteAt, seraAt, chalkAt } from '../core/studyScene.js';
import * as Art from './art.js';
import { StudyAudio } from './audio.js';
import { Music } from './music.js';
import { playOpening, playCards, playTalk } from './story.js';
import { fixStory, isBodyOpen, bodiesMetAt, markSeen, MEET_AT, meetLabel, takeCampfireTalk, addBondDay, bondList, BONDS, BOND_ACT_NEED, pagesFound, pageAt, LOST_PAGES, markBondSeen, bondRewards, bondRewardText, GUARDIANS, guardianHere, guardianLine } from '../core/storyline.js';
import { newStoryState, takeChapter, chapterCards, chapterList, chapterOf, partKey } from '../core/chapters.js';
import { newGrowth, recordDay, rollWeek, growthView } from '../core/growth.js';
import { Ui, esc, bindActions } from './ui.js';
import { World } from './world.js';

const SAVE_KEY = 'academia_web_v1';
const UNDERSTAND = ['완벽', '대충', '모르겠음'];
const WEEK0 = Date.UTC(2026, 0, 5);   // a Monday
/** Name of the student's house (town label and room title). */
export const HOME_NAME = '나의 아지트';
const TUT_TOTAL = TUTORIAL.length;
const ROOM_TABS = ['방', '오늘 할 일', '작업대', '가방', '트로피', '도감', '기록'];
const SPOT_TAB = { desk: 1, bench: 2, chest: 3, shelf: 4, books: 5, pet: 5, calendar: 6 };
const TIER_KEY = { 레어: 'rare', 에픽: 'epic', 레전드: 'legend', 준레어: 'semi' };
const MAT_DESC = {
  copper: '숲길 바위와 상자에서 나오는 기본 광석. 1등급 장비 재료.', iron: '2지역과 숲길 위쪽에서 나오는 단단한 광석. 2등급 장비 재료.',
  clay: '부서진 바위에서 나와요. 재킷과 곡괭이에 써요.', gel: '노이즈 슬라임이 떨어뜨리는 말랑한 젤.', boss_essence: '보스를 쓰러뜨려야 얻는 정수. 2등급 장비에 꼭 필요해요.',
};
const PERK_INFO = [
  { kind: '공격', desc: '공격력이 1 올라가요.' }, { kind: '이동', desc: '이동 속도가 15% 빨라져요.' }, { kind: '생존', desc: '최대 하트가 1 늘고 1 회복해요.' },
  { kind: '공격', desc: '몸 주위를 도는 집중 구슬이 생겨 닿는 몬스터를 공격해요. 최대 3개.' }, { kind: '공격', desc: '공격이 닿는 거리가 25% 늘어요.' }, { kind: '생존', desc: '하트를 2개 회복해요.' },
];
const LAB_TABS = ['박사님', '공지', '업데이트', '출석 선물', '랭킹 · 업적', '친구 메시지', '오늘 숙제'];
/** Doctor of the lab (the master NPC). Changing the name here changes it everywhere in the game. */
export const DOCTOR = { name: '세라 킴', title: '박사' };
/**
 * Tappable spots in the lab picture (x, y, w, h in % of the picture) → LAB_TABS index.
 * They match the boxes the lab interior was drawn to (assets/rooms/lab.png).
 */
const LAB_SPOTS = [
  { tab: 0, label: '박사님', x: 38, y: 52, w: 24, h: 34 }, { tab: 1, label: '공지 모니터', x: 34, y: 8, w: 32, h: 32 },
  { tab: 2, label: '업데이트 게시판', x: 4, y: 14, w: 18, h: 32 }, { tab: 4, label: '랭킹 · 업적', x: 76, y: 10, w: 20, h: 36 },
  { tab: 3, label: '출석 선물', x: 6, y: 64, w: 14, h: 26 }, { tab: 5, label: '친구 메시지', x: 78, y: 58, w: 16, h: 30 },
  { tab: 6, label: '오늘 숙제', x: 24, y: 48, w: 10, h: 28 },
];

function freshSave() {
  return {
    ledger: Ledger.newLedger(), loadout: newLoadout(), progress: newProgress(),
    dungeonBroken: [], lastDay: '', lastWeek: -1, dayOffset: 0, exploreRegion: 1,
    masterLog: [], questState: MASTER_QUESTS.map(() => 0), selfQuests: [], expeditions: 0, inHouse: false, place: 'room',
    attendance: newAttendance(), exams: [], caveCleared: {}, trophies: [], treasures: [], messages: [], resetsToday: 0,
    weekMin: 0, classGroup: '국영수', masterBuff: null, nest: {}, pets: {}, npcs: {}, starterEgg: false, activePet: '', party: true,   // 12/2: blackboard, buff, nest, AI party
    title: '', worn: { wing: -1, charm: -1 }, look: newLook(), tut: newTutorial(), story: newStoryState(), growth: newGrowth(),   // story = chapter cards seen, growth = 나의 성장 history
      // tut = first-entry tutorial (core/tutorial.js)
    // 칭호 id and worn cave treasures (indexes into treasures)
    owner: '', savedAt: 0, outbox: [], profile: null, inbox: null, questIds: MASTER_QUESTS.map((q) => q.id), decided: [],   // server sync (core/sync.js): whose save, study records not sent yet, what the teacher sent
    timer: { state: 'idle', subject: 2, minutes: 60, topic: '', elapsed: 0, paused: 0, pauses: 0, away: 0, lastTick: 0, finishGauge: 0, restLeft: 0 },
  };
}

/** Everything outside the walkable world. */
export class AcademiaApp {
  constructor(els) {
    this.balance = BALANCE;
    this.els = els;
    this.ui = new Ui(els.modal, els.toast);
    this.audio = new StudyAudio();
    this.music = new Music();
    this.testSpeed = false;
    /** Test tools (gauge +100, next day, ...) only with ?test=1 in the link, so students do not see them. */
    this.showTools = new URLSearchParams(location.search).has('test');
    this.tab = 0; this.labTab = 0; this.caveKind = 'rare'; this.friendTo = 0; this.goalDraft = 90; this.selfSubject = 2; this.selfKind = 0; this.selfHow = 'timer'; this.selfMin = 30; this.selfOpen = false; this.goalEdit = false;
    this.session = ONLINE ? loadSession() : null;
    this.#load();
    this.#rollDays();
    this.world = new World(this, els.canvas, els.hud);
    this.world.enterTown(true);
    if (this.data.ledger.goalMinutes > 0) this.goalDraft = this.data.ledger.goalMinutes;
    bindActions(els.house, () => this.houseActions);
    els.toolsBtn.hidden = !this.showTools;
    // tutorial guide bubble (above the world and the 아지트, below cards)
    this.guideEl = document.createElement('div'); this.guideEl.id = 'guide'; this.guideEl.hidden = true; document.body.appendChild(this.guideEl);
    window.addEventListener('resize', () => this.#fitGuide());
    this.guideEl.addEventListener('click', (e) => { const a = e.target.closest('[data-g]')?.dataset.g; if (a) this.#tut({ type: a }); });
    // background music: starts on the first tap (iPhone rule), toggled with the ♪ button
    document.addEventListener('pointerdown', () => this.music.unlock(), { capture: true });
    if (els.musicBtn) {
      const label = () => { els.musicBtn.textContent = this.music.enabled ? '♪' : '♪̸'; els.musicBtn.classList.toggle('off', !this.music.enabled); };
      els.musicBtn.addEventListener('click', () => { this.music.enabled = !this.music.enabled; label(); this.toast(this.music.enabled ? '배경 음악 켜짐' : '배경 음악 꺼짐'); });
      label();
    }
    els.toolsBtn.addEventListener('click', () => this.#openTools());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      if (this.data.timer.state === 'running') { this.data.timer.away++; this.save(); }
      this.sync({ leaving: true });   // phone going to the background: send what is waiting
    });
    this.#showHouse(this.data.inHouse);
    if (ONLINE) {
      window.addEventListener('error', (e) => reportError('game', `${e.message} @${(e.filename || '').split('/').pop()}:${e.lineno}`));
      window.addEventListener('unhandledrejection', (e) => reportError('game', String(e.reason?.message ?? e.reason)));
      setInterval(() => { if (this.dirty) this.sync(); }, 120000);
    }
    if (ONLINE && !this.session) this.openLogin();
    else if (this.data.timer.state === 'check') this.#checkPopup();
    else if (!this.data.look.picked) this.openLooks(true);
    if (ONLINE && this.session) this.#startSync();
    this.last = performance.now();
    const loop = (now) => { this.#frame(now); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  // ---------- save, days, weeks ----------

  #load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { d = null; }
    if (ONLINE && d && d.owner !== this.session?.id) d = null;   // another student's (or a pre-login) save on this phone is not played
    const f = freshSave();
    this.data = d ? { ...f, ...d, ledger: { ...f.ledger, ...d.ledger }, loadout: { ...f.loadout, ...d.loadout }, progress: { ...f.progress, ...d.progress }, timer: { ...f.timer, ...d.timer } } : f;
    const D = this.data;
    if (D.ledger.todayBySubject?.length !== SUBJECT_COUNT) D.ledger.todayBySubject = zeroSubjects();
    if (D.ledger.totalBySubject?.length !== SUBJECT_COUNT) D.ledger.totalBySubject = zeroSubjects();
    if (!Array.isArray(D.questIds)) D.questIds = MASTER_QUESTS.map((q) => q.id);
    if (!Array.isArray(D.decided)) D.decided = [];
    if (!Array.isArray(D.story?.seen)) D.story = newStoryState();
    D.growth = { ...newGrowth(), ...D.growth };
    D.selfQuests.forEach((q, i) => { if (!q.id) q.id = `s-old-${D.lastDay}-${i}`; });
    this.#refreshQuests();
    D.exploreRegion = Math.min(Math.max(1, D.exploreRegion), D.progress.unlockedRegion);
    D.look = fixLook(D.look);
    D.story = fixStory(D.story, D.look);   // older saves: add met/bond/fire, keep the look they already picked
    if (!Array.isArray(D.outbox)) D.outbox = [];
    if (ONLINE && this.session) D.owner = this.session.id;
    if (!D.tut) D.tut = newTutorial();
    applyTutorialDone(D.tut, readTutDone(), D.owner ?? '');   // finished once on this phone = never shown again
  }

  /** Writes the save to this browser (and marks it for the next server sync). */
  save() { this.data.savedAt = Date.now(); this.dirty = true; this.#store(); }
  #store() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch { /* storage full or blocked */ } }

  // ---------- teacher server (game/net.js, core/sync.js) ----------

  /** Login card: student id + password from the teacher. Shown before anything else when the server is on. */
  openLogin(why = '') {
    const draw = (msg) => this.ui.modal(`<h2>아카데미아 입장 <small>선생님이 준 아이디와 비밀번호로 들어와</small></h2>
      ${msg ? `<p class="warn">${esc(msg)}</p>` : ''}
      <form id="login-form" class="login-form" autocomplete="on">
        <label>아이디<input id="lg-id" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" value="${esc(this.loginId ?? '')}"></label>
        <label>비밀번호<input id="lg-pw" name="password" type="password" autocomplete="current-password" maxlength="40"></label>
        <button class="primary" data-act="go">들어가기</button>
      </form>
      <p class="dim small">비밀번호를 잊었으면 선생님께 새 비밀번호를 받아 줘. 기록은 선생님 서버에 저장돼서 다른 폰에서도 이어서 할 수 있어.</p>`, {
      go: async () => {
        const id = document.getElementById('lg-id').value.trim().toLowerCase(), pw = document.getElementById('lg-pw').value;
        this.loginId = id;
        if (!id || !pw) { draw('아이디와 비밀번호를 둘 다 넣어 줘'); return; }
        draw('들어가는 중…');
        const r = await api('login', { id, pw });
        if (!r.ok) { draw(r.error || '들어가지 못했어'); return; }
        saveSession({ token: r.token, id: r.profile.id, cname: r.profile.cname });
        let local = null; try { local = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { local = null; }
        const pick = pickSave(local, r.save, r.profile.id);
        const data = pick.data ?? { ...freshSave(), owner: r.profile.id };
        data.owner = r.profile.id; data.profile = r.profile; data.inbox = r.inbox;
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch { /* blocked */ }
        location.reload();   // start clean with this student's save
      },
    }, { cls: 'login' });
    draw(why);
    setTimeout(() => document.getElementById('login-form')?.addEventListener('submit', (e) => { e.preventDefault(); this.ui.actions.go?.(); }), 0);
  }

  /** Logs out on this phone: sends what is waiting, then forgets the session (the save stays on the server). */
  async logout() {
    await this.sync();
    if (this.data.outbox.length) { this.toast('아직 못 보낸 기록이 있어. 인터넷 연결 후 다시 해 줘'); return; }
    saveSession(null);
    try { localStorage.removeItem(SAVE_KEY); } catch { /* blocked */ }
    location.reload();
  }

  /**
   * Test accounts only (id starts with test): start the game over from the very beginning — character select, opening,
   * tutorial — by sending a fresh save to the server, so every phone gets it. Study records on the server stay.
   */
  async restartTestAccount() {
    if (!ONLINE || !this.session || !/^test/.test(this.session.id)) return;
    await this.sync();
    const f = { ...freshSave(), owner: this.session.id, savedAt: Date.now() };
    writeTutDone(this.session.id, false);   // a full restart shows the tutorial again
    const r = await api('push', { token: this.session.token, save: JSON.stringify(f), records: [], summary: summaryOf(f) });
    if (!r.ok) { this.toast('서버에 못 보냈어. 인터넷 연결 후 다시 눌러 줘'); return; }
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(f)); } catch { /* blocked */ }
    location.reload();
  }

  /** At start with a session: fetch the server's copy; a newer save from another device replaces this one. */
  async #startSync() {
    const r = await api('pull', { token: this.session.token, withSave: true });
    if (!r.ok) { if (r.relogin) this.#relogin(r.error); return; }
    const D = this.data; D.profile = r.profile; D.inbox = r.inbox; this.#onInbox();
    const pick = pickSave(D, r.save, this.session.id);
    const busy = D.timer.state === 'running' || D.timer.state === 'paused' || D.timer.state === 'check';
    if (pick.use === 'server' && !busy) {
      try { localStorage.setItem(SAVE_KEY, JSON.stringify({ ...pick.data, profile: r.profile, inbox: r.inbox, outbox: D.outbox })); } catch { /* blocked */ }
      this.toast('다른 기기에서 한 기록을 불러왔어'); setTimeout(() => location.reload(), 900); return;
    }
    if (pick.use !== 'server' || D.outbox.length) this.sync();
  }

  #relogin(msg) { saveSession(null); this.session = null; this.openLogin(msg || '다시 로그인해 줘'); }

  /**
   * Sends the save, the waiting study records and the summary. Safe to call often: one request at a time,
   * records stay in the outbox until the server has them.
   */
  async sync({ leaving = false } = {}) {
    if (!ONLINE || !this.session || this.syncing) return;
    const D = this.data, sent = D.outbox.slice(0, 50), save = JSON.stringify(D);
    this.syncing = true; this.dirty = false;
    const r = await api('push', { token: this.session.token, save, records: sent, summary: summaryOf(D) }, { keepalive: leaving && save.length < 60000 });
    this.syncing = false;
    if (!r.ok) { this.dirty = true; if (r.relogin) this.#relogin(r.error); return; }
    const done = new Set(sent.map((x) => x.rid));
    D.outbox = D.outbox.filter((x) => !done.has(x.rid)); D.inbox = r.inbox; this.#onInbox();
  }

  /** Today's teacher quests: the server's homework for this weekday, or the built-in three without a server. */
  get quests() { return this.questList ?? MASTER_QUESTS; }

  /** Rebuilds today's quest list (after login, a sync, or a new day) and keeps the states of quests that stay. */
  #refreshQuests() {
    const D = this.data;
    const list = ONLINE && D.inbox ? homeworkQuests(D.inbox.homework, this.today().getDay()) : MASTER_QUESTS;
    const ids = list.map((q) => q.id);
    if (ids.join('|') !== (D.questIds ?? []).join('|') || D.questState.length !== list.length) { D.questState = remapStates(D.questIds, D.questState, list); D.questIds = ids; }
    this.questList = list;
  }

  /** What the teacher sent (inbox): homework list, answers to 인증하기, certified exam scores. */
  #onInbox() {
    const D = this.data, b = this.balance;
    if (!D.inbox) return;
    this.#refreshQuests();
    const changed = applyDecisions({ quests: this.quests, states: D.questState, selfQuests: D.selfQuests, decisions: D.inbox.decisions, day: this.todayStr(), applied: D.decided });
    D.decided = D.decided.slice(-200);
    for (const c of changed) {
      if (c.ok) { const g = Ledger.addQuest(D.ledger, b, questGauge(c.quest, b)); this.#log(`선생님 확인: ${c.quest.title}`); this.toast(`선생님이 확인했어! ${c.quest.title} · 게이지 +${g}`); }
      else { this.#log(`선생님이 다시 해 오라고 했어요: ${c.quest.title}`); this.toast(`선생님이 한 번 더 해 오래: ${c.quest.title}`); }
    }
    const before = D.exams.filter((e) => e.certifiedDay >= 0).length;
    D.exams = mergeExams(D.exams, D.inbox.scores);
    if (D.exams.filter((e) => e.certifiedDay >= 0).length > before) this.toast('선생님이 시험 점수를 인증했어! 시험의 동굴이 열렸어');
    if (changed.length) this.save(); else this.#store();
    if (this.data.inHouse) this.renderHouse();
  }

  /** 인증하기 → the teacher's 인증 요청 tab. On failure the quest goes back to 할 일. */
  async #sendProof(q, kind, undo) {
    if (!ONLINE || !this.session) return;
    const r = await api('proof', { token: this.session.token, qid: q.id, quest: q.title, kind, day: this.todayStr() });
    if (!r.ok) { undo(); this.save(); this.renderHouse(); this.toast(r.relogin ? '다시 로그인해 줘' : '인증 요청을 못 보냈어. 인터넷 연결 후 다시 눌러 줘'); if (r.relogin) this.#relogin(r.error); }
  }

  /** The teacher's notices of one kind (공지 / 업데이트) from the server, newest first. */
  #serverNotes(kind) {
    const list = (this.data.inbox?.letters ?? []).filter((l) => l.kind === kind).reverse();
    return list.map((n) => `<div class="note teacher"><b>선생님 ${esc(kind)}</b> <small class="dim">${esc(n.date)}</small><p>${esc(n.text)}</p></div>`).join('');
  }

  /** 박사님 tab: today's stamp and the teacher's feedback letters (server), or a note that they come with the server. */
  #lettersHtml() {
    if (!ONLINE) return '<p class="dim small">선생님이 직접 쓰는 피드백은 서버를 연결하면 여기에 보여요.</p>';
    const L = this.data.inbox?.letters ?? [], today = this.todayStr();
    const stamp = L.filter((l) => l.kind === '도장' && l.date === today).at(-1);
    const fb = L.filter((l) => l.kind === '피드백').slice(-3).reverse();
    const st = stamp ? `<div class="stamp"><b>${STAMP_LABELS[stamp.stamp] ?? '도장'}</b> 오늘 선생님이 도장을 찍어 줬어${stamp.text ? `: “${esc(stamp.text)}”` : ''}</div>` : '';
    const notes = fb.map((l) => `<div class="note teacher"><b>${esc(this.doctorTitle())}의 편지</b> <small class="dim">${esc(l.date)}</small><p>${esc(l.text)}</p></div>`).join('');
    return st || notes ? `<h3>선생님이 보낸 것</h3>${st}${notes}` : '<p class="dim small">선생님 편지가 오면 여기에 보여.</p>';
  }

  /** Queues one timer run for the teacher's 공부기록 tab and sends it. */
  #record(done, note = '') {
    if (!ONLINE) return;
    this.data.outbox.push(makeRecord(this.data.timer, { done, note }));
    this.data.outbox = this.data.outbox.slice(-200);
    this.save(); this.sync();
  }

  /** Today's date (local), shifted by the test tool's day offset. */
  today() { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + this.data.dayOffset); return d; }
  /** yyyy-mm-dd of today. */
  todayStr() { const d = this.today(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  #utcDay() { const d = this.today(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); }
  /** Day of the year (1..366). */
  dayOfYear() { const d = this.today(); return Math.round((this.#utcDay() - Date.UTC(d.getFullYear(), 0, 1)) / 864e5) + 1; }
  /** Day number (days since 1970-01-01, local calendar). */
  dayNum() { return Math.round(this.#utcDay() / 864e5); }
  /** yyyy-mm-dd of yesterday. */
  yesterdayStr() { const d = this.today(); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  /** Week number since 2026-01-05 (Mondays). */
  week() { return Math.floor((this.#utcDay() - WEEK0) / (7 * 864e5)); }

  #rollDays() {
    const D = this.data;
    if (D.lastDay !== this.todayStr()) {
      if (D.lastDay) { recordDay(D.growth, D.lastDay, D.ledger.studiedToday, D.ledger.goalBonusGiven); Ledger.newDay(D.ledger); }
      D.resetsToday = 0;
      D.lastDay = this.todayStr();
      D.questState = []; D.questIds = [];
      D.selfQuests = [];
      this.#refreshQuests();
    }
    const w = this.week();
    if (w !== D.lastWeek) {
      if (D.lastWeek >= 0) { D.dungeonBroken = []; this.toast('새 주가 시작됐어요. 숲길 모양이 바뀌고 바위와 상자가 다시 생겼어요'); }
      if (D.lastWeek >= 0 && rollWeek(D.growth, D.weekMin ?? 0)) this.#log(`주간 최고 기록 경신! 지난주 ${D.weekMin}분`);
      D.lastWeek = w; D.weekMin = 0;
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
    // music follows the place; silent while the study timer runs (it has its own calm pad)
    const ts = this.data.timer.state, mode = this.world?.mode;
    this.music.set(ts === 'running' ? null : this.storyOn ? 'opening' : this.data.inHouse ? 'home' : mode === 'boss' ? 'boss' : mode === 'field' ? 'field' : 'town');
    if (!this.data.inHouse) this.world.frame(dt);
    else this.#updateTimerView();
    this.#updateGuide();
  }

  // ---------- first-entry tutorial (core/tutorial.js) ----------

  /** Where the student is for the guide: 'town', 'house', or '' (campfire screen, field, boss: no guide). */
  #guidePlace() {
    // go by what is on screen (a restored save can say inHouse while the world is showing)
    if (!this.els.house.hidden) return this.data.place === 'fire' ? '' : 'house';
    return this.world?.visible && this.world.mode === 'town' ? 'town' : '';
  }

  /** Feeds a tutorial event; redraws the 아지트 when the pulsing furniture changes. */
  #tut(e) {
    const D = this.data;
    if (!D.tut) D.tut = newTutorial();
    const wasExplaining = D.tut.phase === 1;
    if (!tutorialEvent(D.tut, e)) return;
    this.save();
    if (D.tut.done) writeTutDone(D.owner ?? '', true);
    if (e.type === 'skip') this.toast('튜토리얼을 건너뛰었어요. 아지트 [기록]에서 다시 볼 수 있어요');
    else if (D.tut.done) this.toast('튜토리얼 완료! 이제 모닥불에서 공부를 시작해 봐');
    if (wasExplaining && D.inHouse && D.place !== 'fire') this.tab = 0;   // back to the room for the next piece of furniture
    this.guideKey = null;
    this.renderHouse();
  }

  /** Shows the guide bubble, sets the world arrow, and notices arrivals. Called every frame; touches the DOM only on change. */
  #updateGuide() {
    const D = this.data, place = this.#guidePlace();
    const hide = !place || this.ui.open || this.storyOn || this.world?.popup || !D.look.picked || (ONLINE && !this.session);
    let view = hide ? null : guideView(D.tut, place);
    if (view && place === 'town' && view.target && D.tut.phase === 0 && this.world.spotDistance(view.target) < ARRIVE_DIST) {
      if (view.target === 'house' && view.step.where === 'house') view = null;   // walking back in: the door does it
      else { this.#tut({ type: 'near', id: view.target }); view = guideView(D.tut, place); }
    }
    if (this.world) this.world.guideTarget = view && place === 'town' ? view.target : '';
    // standing by an NPC or a building that is not the guide's target: step the bubble aside so it does not get in the way
    if (view && place === 'town') { const near = this.world.nearSpotId(); if (near && near !== view.target) view = null; }
    const key = view ? `${D.tut.step}.${D.tut.phase}.${place}` : '';
    if (key === this.guideKey) return;
    this.guideKey = key;
    this.guideEl.hidden = !view;
    this.els.house.classList.toggle('guiding', !!view && place === 'house');   // the room makes space for the bubble
    if (!view) return;
    const n = D.tut.step + 1, total = TUT_TOTAL;
    this.guideEl.className = place;
    this.guideEl.innerHTML = `<div class="who"><b>${GUIDE_NAME}</b><small>튜토리얼 ${n}/${total}</small></div>
      <p>${esc(view.text)}</p>
      <div class="row">${view.button ? `<button class="primary" data-g="next">${view.button}</button>` : ''}<button class="chip small" data-g="skip">건너뛰기</button></div>`;
    this.#fitGuide();
  }

  /** Phones upright: the guide is a bottom sheet, so the 아지트 content keeps that much space free under it. */
  #fitGuide() { if (!this.guideEl.hidden) this.els.house.style.setProperty('--guide-h', `${this.guideEl.offsetHeight}px`); }

  #tickTimer() {
    const t = this.data.timer, now = Date.now();
    if (t.state === 'rest') {   // 쉬는 시간 at the campfire: just a calm countdown, no gauge, no penalty
      t.restLeft -= Math.max(0, (now - (t.lastTick || now)) / 1000) * (this.testSpeed ? 60 : 1); t.lastTick = now;
      if (t.restLeft <= 0) { t.state = 'idle'; t.restLeft = 0; this.audio.chime(); this.toast('쉬는 시간 끝! 다음 공부를 시작해 볼까?'); this.save(); this.renderHouse(); }
      return;
    }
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
    this.toast('공부 시작! 중간에 모닥불을 떠나면 타이머가 처음으로 돌아가요');
    this.save(); this.renderHouse();
  }
  #pauseTimer() {
    const t = this.data.timer;
    if (t.pauses >= this.balance.maxPauses) { this.toast('일시정지는 두 번까지예요'); return; }
    t.pauses++; t.state = 'paused'; t.paused = 0; this.audio.pause(); this.save(); this.renderHouse();
  }
  #resumeTimer() { this.data.timer.state = 'running'; this.audio.play(); this.save(); this.renderHouse(); }

  /** Reads the free-text topic box on the campfire screen into the timer. */
  #keepTopic() { const el = this.els.house.querySelector('#topic'); if (el && el.value.trim()) this.data.timer.topic = el.value.trim().slice(0, 24); }

  /** Leaving the room or quitting: the run is thrown away, no gauge. */
  #resetTimer(why) {
    const t = this.data.timer;
    this.#log(`${subjectName(t.subject)} ${t.minutes}분 타이머 리셋 (${Math.floor(t.elapsed / 60)}분에서 멈춤, 인정 0분)`);
    t.state = 'idle'; this.audio.stop(); this.ui.closeModal(); this.data.resetsToday++;
    this.#record(false);
    this.toast(why); this.save(); this.renderHouse();
  }

  /** The timer reached its end: pay the gauge, finish timer quests, ask for the check. */
  #finishTimer() {
    const D = this.data, t = D.timer, before = D.ledger.gauge;
    Ledger.addStudy(D.ledger, t.subject, t.minutes, true, this.balance);
    D.weekMin = (D.weekMin ?? 0) + t.minutes;
    for (const i of completeByTimer(D.questState, D.ledger.todayBySubject, this.quests)) { Ledger.addQuest(D.ledger, this.balance); this.#log('퀘스트 완료: ' + this.quests[i].title); }
    for (const i of completeSelfByTimer(D.selfQuests, D.ledger.todayBySubject)) { Ledger.addQuest(D.ledger, this.balance); this.#log('셀프 퀘스트 완료: ' + D.selfQuests[i].title); }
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
    this.#log(`${subjectName(t.subject)}${t.topic ? ' · ' + t.topic : ''} ${t.minutes}분 완주 · 이해도 ${UNDERSTAND[t.understanding ?? 1]}${s ? ' · 요약: ' + s : ''} · 멈춤 ${t.pauses}회 · 자리 비움 ${t.away}회`);
    this.#record(true, s);
    t.state = 'idle'; this.summaryDraft = ''; this.restOffer = true;
    const extra = D.ledger.gauge - before;
    this.ui.closeModal();
    this.toast('마스터에게 보냈어요!' + (extra > 0 ? ` 요약 보너스 게이지 +${extra}` : ''));
    this.save(); this.renderHouse();
    if (D.ledger.goalBonusGiven) setTimeout(() => this.#afterGoal(), 600);
  }

  #confirmPopup(leaving) {
    const t = this.data.timer;
    this.ui.modal(`<h2>${leaving ? '지금 모닥불을 떠나면' : '그만하면'} 타이머가 처음으로 돌아가요</h2>
      <p>지금까지 ${Math.floor(t.elapsed / 60)}분 공부했어요. 끝까지 해야 게이지 ${t.minutes}을 받아요.</p>
      <div class="row end"><button class="primary" data-act="stay">계속 공부하기</button><button data-act="reset">${leaving ? '일어나기' : '그만하기'} (리셋)</button></div>`, {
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

  /** Walks into the house: the 아지트 room screen. */
  enterHouse() { this.data.inHouse = true; this.data.place = 'room'; this.tab = 0; this.save(); this.#showHouse(true); this.#tut({ type: 'enter' }); }
  /** Sits down at the campfire: the focus timer screen. */
  enterFocus() { this.data.inHouse = true; this.data.place = 'fire'; this.save(); this.#showHouse(true); }
  #leaveHouse() {
    const fromFire = this.data.place === 'fire';
    this.data.inHouse = false; this.save(); this.world.enterTown(fromFire ? 'campfire' : 'house'); this.#showHouse(false); this.sync();
    if (!fromFire) this.#tut({ type: 'leave' });
  }

  /** The east road start circle: pays the gauge and starts a field run. */
  startFieldFromTown() {
    if (!Ledger.trySpend(this.data.ledger, this.balance.exploreCost)) { this.toast(`게이지가 ${this.balance.exploreCost} 필요해요. 모닥불 앞에서 공부해서 채워 주세요!`); return; }
    this.data.expeditions++;
    const region = this.data.exploreRegion, cards = takeChapter(this.data.story, region, 'intro');
    this.save();
    if (cards) this.openChapter(region, 'intro', cards, () => this.world.startField(region), true);
    else this.world.startField(region);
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
    if (defeated?.cave) { this.#caveCleared(defeated.cave); this.save(); return; }
    if (defeated) { if (defeated.weekly) onWeeklyBossDefeated(D.progress, this.week()); else onRegionBossDefeated(D.progress); }
    const ending = defeated && !defeated.weekly ? takeChapter(D.story, defeated.region, 'ending') : null;
    if (ending) setTimeout(() => this.openChapter(defeated.region, 'ending', ending, undefined, true), 400);   // after the world is back in town
    this.save(); this.sync();
  }

  /** What 차이안 says in town: today's state and the next thing to do. */
  masterLine() {
    const D = this.data, L = D.ledger, b = this.balance;
    const done = D.questState.filter((q) => q === 2).length;
    if (!Ledger.hasGoal(L)) return `왔구나! 오늘 목표부터 정하자. ${HOME_NAME} 책상에서 30분~180분 중에 골라. 목표가 곧 오늘 게이지 크기야.`;
    if (L.goalBonusGiven) return `오늘 목표 달성! 잘했어. 오늘은 보스에게 주는 피해가 ${b.goalBuffMultiplier}배야. 위쪽 길의 주간 보스에 도전해 봐.`;
    if (done < D.questState.length) return `오늘 숙제 ${done}/${D.questState.length}개 했네. 남은 숙제를 마치면 게이지가 더 생겨.`;
    return `오늘 ${L.studiedToday}분 공부했어. 목표까지 ${Math.max(0, L.goalMinutes - L.studiedToday)}분 남았어. 모닥불 앞에서 한 번 더 앉아 보자. 게이지가 ${L.gauge} 있으면 숲길 탐험도 다녀와.`;
  }

  #stateText(st, q) {
    if (st === 2) return '<span class="ok">완료</span>';
    if (st === 1) return '<span class="wait">수락 대기</span>';
    return q && byTimer(q) ? '타이머로 진행' : '할 일';
  }

  /** Today's quests for the HUD. compact = the short version shown while exploring. */
  questTrackerHtml(compact = false) {
    const D = this.data;
    const rows = this.quests.map((q, i) => {
      const st = D.questState[i], prog = byTimer(q) && st !== 2 ? ` <span class="dim">${Math.min(q.minutes, D.ledger.todayBySubject[q.subject])}/${q.minutes}분</span>` : '';
      return { done: st === 2, html: `${st === 2 ? '✔' : '□'} ${esc(q.title)}${prog}${st === 1 ? ' <span class="wait">수락 대기</span>' : ''}` };
    });
    D.selfQuests.forEach((s) => rows.push({ done: s.state === 2, html: `${s.state === 2 ? '✔' : '□'} [셀프] ${esc(s.title)}${s.state === 1 ? ' <span class="wait">수락 대기</span>' : ''}` }));
    const done = rows.filter((r) => r.done).length;
    const shown = compact ? rows.filter((r) => !r.done) : rows;
    const list = shown.map((r) => `<li class="${r.done ? 'done' : ''}">${r.html}</li>`).join('');
    return `<b>오늘의 숙제 ${done}/${rows.length}</b>${compact && !list ? ' <span class="ok">모두 완료!</span>' : `<ul>${list}</ul>`}`;
  }

  /** North road: weekly / monthly bosses, next region door. */
  roadPanelHtml() {
    const D = this.data, pr = D.progress, b = this.balance, score = gearScore(D.loadout, b);
    const ok = '<span class="ok">✔</span>', no = '<span class="bad">✘</span>', wk = WEEKLY_BOSS;
    const wkOpen = canFightWeekly(pr, this.week());
    const rb = bossForRegion(pr.unlockedRegion), next = pr.unlockedRegion + 1;
    return `<div class="road">
      <div class="rowline"><div><b>주간 보스 · ${wk.name}</b><br><small>체력 ${wk.hp} · 게이지 ${b.bossCost} · 보상 ${rewardText(wk)}</small></div>
        <button class="primary" data-act="weekly" ${wkOpen ? '' : 'disabled'}>${wkOpen ? '도전' : '이번 주 완료'}</button></div>
      <div class="rowline"><div><b>월간 보스</b><br><small class="info">준비 중이에요.</small></div></div>
      <div class="rowline"><div><b>시험의 동굴</b><br><small class="info">레어 · 준레어 던전은 마을 왼쪽 위 동굴에서 들어가요.</small></div></div>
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

  // ---------- 시험의 동굴 ----------

  /** True when the cave has a dungeon to enter today (for the glowing entrance). */
  caveIsOpen() { return caveView(this.data.exams, this.dayNum()).state === 'open'; }

  /** The cave card: pick 레어 or 준레어, then a subject dungeon. */
  cavePanelHtml() {
    const D = this.data, v = caveView(D.exams, this.dayNum());
    const lockMsg = {
      none: '아직 시험 점수가 없어요. 중간·기말이 끝나고 선생님이 국어·영어·수학 점수를 넣으면 열려요.',
      waiting: `${esc(v.exam?.name ?? '')} 점수가 들어왔어요. 선생님이 인증하면 바로 열려요.`,
      closed: `${esc(v.exam?.name ?? '')} 동굴 기간(${CAVE.openDays}일)이 끝났어요. 다음 시험이 끝나면 다시 열려요.`,
    }[v.state];
    if (lockMsg) return `<p class="talk">🔒 ${lockMsg}</p><p class="dim">시험 기간이 아닐 때는 동굴이 잠겨 있어요.</p>`;
    const sc = v.exam.scores.map((s, i) => `${subjectName(i)} ${s}`).join(' · ');
    const list = this.caveKind === 'rare' ? v.rare : v.semi;
    const rows = list.map((d) => {
      const cleared = !!D.caveCleared[d.key];
      const head = d.kind === 'rare' ? `${subjectName(d.subject)} ${d.score}점 · <span class="tier-${d.tier}">${d.tierName}</span>` : `${subjectName(d.subject)} ${d.before} → ${d.score}점 <span class="ok">+${d.diff}</span>`;
      return `<div class="rowline"><div><b>${head}</b><br><small>보상: <b>${esc(d.reward.name)}</b> · ${esc(d.reward.desc)}${d.trophy ? ' · 성적 상승 트로피' : ''}</small></div>
        <button class="primary" data-act="center" data-v="${esc(d.key)}" ${cleared ? 'disabled' : ''}>${cleared ? '완료' : '들어가기'}</button></div>`;
    }).join('');
    const empty = this.caveKind === 'rare' ? '80점 이상인 과목이 없어요. 다음 시험에서 80점을 넘기면 레어 던전이 열려요.' : `지난 시험보다 ${CAVE.riseNeed}점 이상 오른 과목이 없어요.`;
    return `<p><b>${esc(v.exam.name)}</b> <small>(${sc})</small> · <span class="ok">선생님 인증 완료</span> · <span class="warn">${v.daysLeft}일 남음</span></p>
      <div class="chips"><button class="chip ${this.caveKind === 'rare' ? 'on' : ''}" data-act="ckind" data-v="rare">레어 던전 (${v.rare.length})</button>
        <button class="chip ${this.caveKind === 'semi' ? 'on' : ''}" data-act="ckind" data-v="semi">준레어 던전 (${v.semi.length})</button></div>
      <p class="dim small">${this.caveKind === 'rare' ? '국어·영어·수학 80점 이상: 80점대 레어, 90점대 에픽, 100점 레전드. 국어 = 날개, 영어 = 펫 알, 수학 = 무기.' : `지난 시험보다 ${CAVE.riseNeed}점 이상 오른 과목마다 하나씩. 깨면 준레어 장신구와 성적 상승 트로피를 받아요.`} 게이지는 들지 않아요.</p>
      ${rows || `<p class="dim">${empty}</p>`}`;
  }

  /** Buttons of the cave card. */
  cavePanelActions(redraw, closed) {
    return {
      ckind: (el) => { this.caveKind = el.dataset.v; redraw(); },
      center: (el) => {
        const v = caveView(this.data.exams, this.dayNum());
        const d = [...v.rare, ...v.semi].find((x) => x.key === el.dataset.v);
        if (!d || this.data.caveCleared[d.key]) return;
        closed();
        this.data.expeditions++; this.save();
        this.world.startBoss(caveBoss(d), this.data.exploreRegion);
      },
    };
  }

  #caveCleared(d) {
    const D = this.data;
    D.caveCleared[d.key] = true;
    D.treasures.push({ ...d.reward, day: this.todayStr() });
    if (d.trophy) D.trophies.push({ title: d.trophy, day: this.todayStr() });
    this.#log(`시험의 동굴 클리어: ${d.reward.name} (${d.reward.desc})`);
    this.toast(`${d.reward.name} 획득!${d.trophy ? ' 성적 상승 트로피도 받았어요' : ''}`);
  }

  // ---------- 스터디코드 연구소 ----------

  #weekMinutes() { return this.data.ledger.totalBySubject.reduce((a, b) => a + b, 0); }

  /** The lab card with 차이안 and her tabs. */
  labPanelHtml() {
    const D = this.data, L = D.ledger, gift = canOpenGift(D.attendance, this.todayStr());
    const nav = `<nav class="chips"><button class="chip ${this.labTab < 0 ? 'on' : ''}" data-act="ltab" data-v="-1">연구소 안</button>${LAB_TABS.map((t, i) => `<button class="chip ${this.labTab === i ? 'on' : ''}" data-act="ltab" data-v="${i}">${t}${i === 3 && gift ? ' <span class="dot">●</span>' : ''}</button>`).join('')}</nav>`;
    let body = '';
    switch (this.labTab) {
      case -1: {   // the lab room: tap things in the picture, like the house
        const pic = Art.labRoom();
        const doc = sheets.chaian ? `<img class="doc" src="${frameUrl(sheets.chaian, 'idle', 0)}" alt="${esc(this.doctorTitle())}">` : '';
        const spots = LAB_SPOTS.map((s) => `<button class="spot" data-act="ltab" data-v="${s.tab}" style="left:${s.x}%;top:${s.y}%;width:${s.w}%;height:${s.h}%"><span>${s.label}${s.tab === 3 && gift ? ' ●' : ''}</span></button>`).join('');
        body = `<div class="room lab-room"><img src="${pic}" alt="연구소 안">${doc}${spots}</div>
          <p class="dim small">물건을 누르면 열려요. ${esc(this.doctorTitle())}님을 누르면 오늘의 피드백을 들을 수 있어요.</p>`;
        break;
      }
      case 0: {
        const fb = studyFeedback({ goal: L.goalMinutes, studied: L.studiedToday, bySubject: L.todayBySubject, resets: D.resetsToday });
        body = `<div class="npcline"><img class="face" src="${sheets.chaian ? frameUrl(sheets.chaian, 'idle', 0) : Art.npc(0).img.toDataURL()}" alt=""><p class="talk">“${esc(this.masterLine())}”</p></div>
          ${this.#buffHtml()}
          <h3>공부 피드백</h3><p class="talk">“${esc(fb)}”</p>
          ${this.#lettersHtml()}`;
        break;
      }
      case 1: body = this.#serverNotes('공지') + NOTICES.map((n) => `<div class="note"><b>${esc(n.title)}</b> <small class="dim">${n.date}</small><p>${esc(n.body)}</p></div>`).join(''); break;
      case 2: body = this.#serverNotes('업데이트') + UPDATES.map((u) => `<div class="note"><b>${u.ver}</b> <small class="dim">${u.date}</small><ul class="plain small">${u.items.map((i) => `<li>· ${esc(i)}</li>`).join('')}</ul></div>`).join(''); break;
      case 3: {
        const can = canOpenGift(D.attendance, this.todayStr());
        body = `<div class="gift"><img src="${Art.chestSprite(!can).img.toDataURL()}" alt=""><div>
          <p>${can ? '오늘의 선물 상자가 도착했어요!' : '오늘 선물은 받았어요. 내일 또 와요.'}</p>
          <p class="dim small">연속 출석 ${D.attendance.streak}일 · 총 ${D.attendance.total}번. 7일째에는 보스 정수가 들어 있어요. 연속 보호막 ${shieldReady(D.attendance, this.week()) ? '🛡 있음 (하루 빠져도 1주에 한 번 이어져요)' : '이번 주 사용함'}</p>
          <button class="primary" data-act="gift" ${can ? '' : 'disabled'}>상자 열기</button></div></div>`;
        break;
      }
      case 4: {
        const cm = this.classmates();
        const rows = cm.sample ? [...SAMPLE_FRIENDS, { ...cm.me, week: this.#weekMinutes(), me: true }].sort((a, b) => b.week - a.week)
          : boardFor(cm.me.group, cm.rows, cm.me);
        const ach = this.#achs();
        body = `<h3>${cm.sample ? '친구 랭킹 <small class="info">누적 공부 시간</small>' : `우리 반 랭킹 <small class="info">${esc(cm.me.group)} · 이번 주 공부 시간</small>`}</h3>
          <ol class="rank">${rows.map((r) => `<li class="${r.me ? 'me' : ''}"><b>${esc(r.name)}</b> <span>${formatMinutes(r.week)}</span> <small class="dim">연속 ${r.streak}일</small></li>`).join('')}</ol>
          <p class="dim small">${cm.sample ? '지금 친구들은 예시예요. 선생님 서버를 연결하면 같은 반 친구들로 바뀌어요.' : '같은 반 친구들이 캐릭터 이름으로 보여요. 월요일마다 새로 시작해요.'}</p>
          <h3>업적 <small class="info">${ach.filter((a) => a.done).length}/${ach.length}</small></h3>
          <ul class="plain ach">${ach.map((a) => `<li class="${a.done ? 'done' : ''}">${a.done ? '🏅' : '🔒'} <b>${a.name}</b> <small>${a.desc}</small></li>`).join('')}</ul>`;
        break;
      }
      case 5: {
        if (ONLINE) { body = '<p>친구 메시지는 다음 업데이트에서 열려요. 지금은 반 랭킹 칠판과 연구소 랭킹에서 친구들의 이번 주 기록을 볼 수 있어요.</p>'; break; }
        const inbox = [{ from: '별빛토끼', text: '오늘 수학 30분 같이 하자! 모닥불에서 기다릴게', sample: true }, ...D.messages.map((m) => ({ from: '나 → ' + m.to, text: m.text }))];
        body = `<ul class="plain msgs">${inbox.map((m) => `<li><b>${esc(m.from)}</b> ${esc(m.text)}${m.sample ? ' <small class="dim">(예시)</small>' : ''}</li>`).join('')}</ul>
          <div class="chips">${SAMPLE_FRIENDS.map((f, i) => `<button class="chip ${this.friendTo === i ? 'on' : ''}" data-act="fto" data-v="${i}">${esc(f.name)}</button>`).join('')}</div>
          <div class="row"><input id="msg" maxlength="40" placeholder="응원 한 마디 (40자)"><button class="primary" data-act="msend">보내기</button></div>
          <p class="dim small">메시지는 지금 이 기기에만 저장돼요. 서버를 연결하면 친구에게 전달되고, 선생님이 볼 수 있어요.</p>`;
        break;
      }
      default: {
        const rows = this.quests.map((q, i) => `<li>${esc(q.title)} · ${this.#stateText(D.questState[i], q)}</li>`)
          .concat(D.selfQuests.map((s) => `<li>[셀프] ${esc(s.title)} · ${this.#stateText(s.state, null)}</li>`));
        const log = D.masterLog.slice(0, 6).map((s) => `<li>${esc(s)}</li>`).join('') || '<li class="dim">아직 보낸 기록이 없어요.</li>';
        body = `<h3>오늘의 숙제 체크</h3><ul class="plain">${rows.join('')}</ul>
          <h3>마스터에게 보낸 기록</h3><ul class="plain small">${log}</ul>`;
      }
    }
    return nav + `<div class="labbody">${body}</div>`;
  }

  /** Buttons of the lab card. */
  /** 세라 킴's master buff card in the lab: pick one of three once a day after the goal or all homework. */
  #buffHtml() {
    const D = this.data, L = D.ledger, now = this.buffToday();
    if (now) return `<div class="buff on"><img src="${this.#iconUrl('buff_master')}" alt=""><div><b>오늘의 마스터 버프 · ${esc(now.name)}</b><small>${esc(now.desc)} · 오늘 밤 12시까지 필드와 던전에서</small></div></div>`;
    const r = buffReady({ goal: L.goalMinutes, studied: L.studiedToday, questStates: D.questState });
    if (!r.ok) return `<div class="buff"><img src="${this.#iconUrl('buff_master')}" alt=""><div><b>마스터 버프</b><small>${esc(r.why)}</small></div></div>`;
    return `<div class="buff ready"><b>${esc(r.why)}! 마스터 버프를 하나 골라요</b><div class="col">${buffOffer(this.dayNum()).map((bf) => `<button class="big" data-act="buff" data-v="${bf.id}"><b>${esc(bf.name)}</b> <small>${esc(bf.desc)}</small></button>`).join('')}</div></div>`;
  }

  labPanelActions(redraw) {
    const D = this.data;
    return {
      buff: (el) => { if (!this.buffToday()) { D.masterBuff = { day: this.todayStr(), id: el.dataset.v }; this.save(); this.toast(`${this.doctorTitle()}의 버프를 받았어요!`); } redraw(); },
      ltab: (el) => { this.labTab = +el.dataset.v; redraw(); },
      // (-1 = the room picture)
      gift: () => {
        const db = this.today(); db.setDate(db.getDate() - 2);
        const g = openGift(D.attendance, this.todayStr(), this.yesterdayStr(), { dayBefore: `${db.getFullYear()}-${String(db.getMonth() + 1).padStart(2, '0')}-${String(db.getDate()).padStart(2, '0')}`, week: this.week() });
        if (!g) return;
        if (g.kind === 'gauge') D.ledger.gauge = Math.min(this.balance.gaugeCap, D.ledger.gauge + g.amount); else addMat(D.loadout, g.kind, g.amount);
        const what = g.kind === 'gauge' ? `포커스 게이지 +${g.amount}` : `${materialName(g.kind)} ${g.amount}개`;
        this.#log(`출석 ${g.day}일째 선물: ${what}`); this.toast(g.shield ? `어제 못 왔지만 연속 보호막이 지켜 줬어! 출석 ${g.day}일째, ${what}` : `출석 ${g.day}일째! ${what}`); this.save(); redraw();
      },
      fto: (el) => { this.friendTo = +el.dataset.v; redraw(); },
      msend: () => {
        const text = (document.getElementById('msg')?.value ?? '').trim();
        if (!text) { this.toast('보낼 말을 써 주세요'); return; }
        D.messages.push({ to: SAMPLE_FRIENDS[this.friendTo].name, text, day: this.todayStr() });
        D.messages = D.messages.slice(-20); this.save(); this.toast('메시지를 남겼어요'); redraw();
      },
    };
  }

  // ---------- the 아지트 room and the campfire ----------

  /** Redraws the room (or the campfire focus screen). */
  renderHouse() {
    if (this.els.house.hidden) return;
    const D = this.data, L = D.ledger, b = this.balance, d = this.today(), fire = D.place === 'fire';
    const scroll = this.els.house.querySelector('.content')?.scrollTop ?? 0;
    const body = fire ? this.#focusScreen() : [this.#roomTab, this.#todoTab, this.#workbenchTab, this.#bagTab, this.#trophyTab, this.#dexTab, this.#logTab][this.tab].call(this);
    this.els.house.classList.toggle('fire', fire);
    this.els.house.innerHTML = `
      <header>
        <div class="ttl"><b>${fire ? '모닥불 집중' : HOME_NAME}</b> <small>${d.getMonth() + 1}월 ${d.getDate()}일 · 탐험지 ${D.exploreRegion}지역 ${regionName(D.exploreRegion)}</small></div>
        <div class="gauge"><span>포커스 게이지</span><div class="bar"><i style="width:${100 * L.gauge / b.gaugeCap}%"></i></div><b>${L.gauge}</b><small>/ ${b.gaugeCap}</small></div>
        ${this.showTools ? '<button class="chip small" data-act="tools">테스트 도구</button>' : ''}
        <button class="primary" data-act="leave">${fire ? '일어나기' : '마을로 나가기'}</button>
      </header>
      ${fire ? '' : `<nav>${ROOM_TABS.map((t, i) => `<button class="chip ${this.tab === i ? 'on' : ''}" data-act="tab" data-v="${i}">${t}</button>`).join('')}</nav>`}
      <section class="content">${body}</section>`;
    const key = fire ? 'fire' : this.tab;
    if (key === this.lastTab) this.els.house.querySelector('.content').scrollTop = scroll;
    this.lastTab = key;
    this.#updateTimerView();
  }

  #updateTimerView() {
    const el = this.els.house.querySelector('#timer-left'); if (!el) return;
    const t = this.data.timer, rest = t.state === 'rest';
    const total = rest ? (t.restTotal || 300) : t.minutes * 60, left = rest ? Math.max(0, t.restLeft) : Math.max(0, total - t.elapsed);
    const s = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
    if (el.textContent !== s) {
      el.textContent = s;
      const f = Math.min(1, 1 - left / total), ring = this.els.house.querySelector('#clock-ring'), hand = this.els.house.querySelector('#clock-hand'), pct = this.els.house.querySelector('#timer-pct');
      if (ring) ring.setAttribute('stroke-dashoffset', String(100 - 100 * f));
      if (hand) hand.setAttribute('transform', `rotate(${360 * f} 100 100)`);
      if (pct) pct.textContent = rest ? '쉬는 중' : `${Math.floor(100 * f)}%`;
    }
    if (!rest) this.#updateStudyScene(t.elapsed);
    const img = this.els.house.querySelector('#fire-img');
    if (img) { const f = Math.floor(performance.now() / 180) % 2; if (img.dataset.f !== String(f)) { img.dataset.f = f; img.src = this.#fireUrl(f); } }
  }

  /** The student at a desk with thinking bubbles, and 세라 킴 at a small blackboard now and then. */
  #studyScene() {
    const hero = this.heroSheet();
    return `<div class="study-scene" aria-hidden="true">
      <div class="mini-board"><span id="chalk-text"></span></div>
      <img id="sera-img" class="sera" alt="">
      <div class="student"><span id="emote" class="emote"></span>${hero ? '<img id="hero-img" alt="">' : ''}<div class="desk"></div></div>
    </div>`;
  }

  /** Animates the study scene (called with the timer view; sec = seconds studied). */
  #updateStudyScene(sec) {
    const root = this.els.house.querySelector('.study-scene'); if (!root) return;
    const t = this.data.timer, now = performance.now() / 1000, paused = t.state !== 'running';
    const hero = this.heroSheet(), hi = root.querySelector('#hero-img');
    if (hi && hero) { const u = frameUrl(hero, 'idle', paused ? 0 : now); if (hi.src !== u) hi.src = u; }
    const em = paused ? null : emoteAt(sec), eb = root.querySelector('#emote'), key = em ? em.id + Math.floor(sec / 5) : '';
    if (eb.dataset.k !== key) {
      eb.dataset.k = key; eb.className = 'emote' + (em ? ' show' : '');
      const png = em && images['ui/emotes/' + em.id];
      eb.innerHTML = em ? (png ? `<img src="${png.src}" alt="">` : esc(em.text)) : '';
    }
    const on = seraAt(sec), si = root.querySelector('#sera-img'), doc = sheets.chaian;
    root.classList.toggle('teaching', on);
    const strip = images['strip/sera_kim_teach'];   // 4 frames 48x36 facing right, loop 0,1,2,1,0,3
    if (strip) { const u = this.#teachFrame(strip, [0, 1, 2, 1, 0, 3][Math.floor(now / 0.7) % 6]); if (si.src !== u) si.src = u; }
    else if (doc) { const u = frameUrl(doc, 'idle', now); if (si.src !== u) si.src = u; }
    const line = on ? chalkAt(sec, t.topic || subjectName(t.subject)) : '', ct = root.querySelector('#chalk-text');
    if (ct.textContent !== line) ct.textContent = line;
  }

  #teachFrame(strip, f) {
    const urls = (this.teachUrls ??= []);
    if (!urls[f]) {
      const w = Math.floor(strip.naturalWidth / 4), h = strip.naturalHeight, c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(strip, f * w, 0, w, h, 0, 0, w, h); urls[f] = c.toDataURL();
    }
    return urls[f];
  }

  #fireUrl(f) { return (this.fireUrls ??= [0, 1].map((i) => Art.campfire(i).img.toDataURL()))[f]; }

  /** Room picture with the furniture as buttons. */
  #roomTab() {
    const D = this.data, L = D.ledger;
    // the drawn interior (assets/rooms/home.png) with its spots in %, or the code-drawn room
    const drawn = Art.homeRoom(), url = drawn ?? Art.room(D.trophies.length).img.toDataURL();
    const pct = (s) => (drawn ? s.pct : [100 * s.x / Art.ROOM_W, 100 * s.y / Art.ROOM_H, 100 * s.w / Art.ROOM_W, 100 * s.h / Art.ROOM_H]);
    const hl = guideView(D.tut, 'house')?.highlight ?? '';
    const spots = Art.ROOM_SPOTS.map((s) => { const [x, y, w, h] = pct(s); return `<button class="spot${hl === s.id ? ' pulse' : ''}" data-act="spot" data-v="${s.id}" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%"><span>${s.label}</span></button>`; }).join('');
    const done = D.questState.filter((q) => q === 2).length + D.selfQuests.filter((s) => s.state === 2).length;
    const all = D.questState.length + D.selfQuests.length;
    // earned trophies, cave treasures and titles stand on the empty cabinet's shelves
    let shelf = '';
    if (drawn && Art.homeHasShelves()) {
      const items = [...bondRewards(D.story).keepsakes.map((k) => k.icon), ...D.trophies.map(() => 'trophy'), ...D.treasures.map((t) => this.#treasureInfo(t).icon), ...this.#achs().filter((a) => a.done).map(() => 'emblem')];   // 인연 장식 first
      shelf = items.slice(0, Art.SHELF_SLOTS.length).map((ic, i) => { const [x, y] = Art.SHELF_SLOTS[i]; return `<img class="shelf-item" src="${this.#iconUrl(ic)}" alt="" style="left:${x}%;top:${y}%">`; }).join('');
    }
    return `<div class="room"><img src="${url}" alt="아지트 방">${shelf}${spots}</div>
      <p class="dim small">가구를 누르면 열려요. 공부 타이머는 마을 가운데 <b>모닥불</b>에서 해요.</p>
      <p>오늘 ${L.studiedToday}분 / 목표 ${L.goalMinutes > 0 ? L.goalMinutes + '분' : '<span class="warn">아직 없음</span>'} · 숙제 ${done}/${all} · 트로피 ${D.trophies.length}개</p>`;
  }

  /** The desk: today's goal, homework and self quests (checkbox list; self quests can be deleted). */
  #todoTab() {
    const D = this.data, L = D.ledger, b = this.balance;
    const subjChips = (cur, act) => Array.from({ length: SUBJECT_COUNT }, (_, i) => `<button class="chip ${cur === i ? 'on' : ''}" data-act="${act}" data-v="${i}">${subjectName(i)}</button>`).join('');
    // a checkbox row: box (tappable when the student checks it), title, how it is checked, and an optional delete
    // tag = how this one is finished, so the student knows at a glance (user 2026-12-07)
    const tagOf = (q, timer) => (timer ? '<span class="qtag timer">⏱ 타이머 숙제</span>' : q.needsAccept ? '<span class="qtag teacher">체크 → 선생님 확인</span>' : '<span class="qtag now">체크하면 바로 완료</span>');
    const row = ({ st, title, how, act, v, canTick, del, tag, go }) => `<div class="todo ${st === 2 ? 'done' : ''}">
        <button class="chk ${st === 2 ? 'on' : st === 1 ? 'wait' : ''}" ${canTick && st === 0 ? `data-act="${act}" data-v="${v}"` : 'disabled'} aria-label="완료 표시">${st === 2 ? '✓' : st === 1 ? '…' : ''}</button>
        <div class="tx"><b>${esc(title)} ${st === 0 ? tag : ''}</b><small>${how}</small></div>
        ${st === 0 && go ? `<button class="chip small go-fire" data-act="gofire" data-v="${go}">모닥불로 가기 →</button>` : ''}
        ${del ? `<button class="del" data-act="sdel" data-v="${v}" aria-label="삭제">삭제</button>` : ''}</div>`;
    const doneHow = (q) => (q.needsAccept ? `다 하면 체크 → 선생님이 확인하면 게이지 +${questGauge(q, b)}` : `다 하면 체크 → 바로 게이지 +${questGauge(q, b)}`);
    const quests = this.quests.map((q, i) => {
      const st = D.questState[i], timer = byTimer(q);
      const how = st === 1 ? '<span class="wait">선생님 확인 기다리는 중</span>' : timer ? `${subjectName(q.subject)} 타이머 ${Math.min(q.minutes, L.todayBySubject[q.subject])}/${q.minutes}분 · 모닥불에서 하면 자동 체크 · 보너스 +${questGauge(q, b)}` : doneHow(q);
      return row({ st, title: q.title, how, act: 'qproof', v: i, canTick: !timer, tag: tagOf(q, timer), go: timer ? `${q.subject}.${Math.max(0, q.minutes - L.todayBySubject[q.subject])}` : '' });
    }).join('');
    const selfs = D.selfQuests.map((q, i) => {
      const timer = q.how === 'timer';
      const how = q.state === 1 ? '<span class="wait">선생님 확인 기다리는 중</span>' : timer ? `${subjectName(q.subject)} 타이머 ${Math.min(q.minutes, selfProgress(q, L.todayBySubject))}/${q.minutes}분 · 모닥불에서 하면 자동 체크 · 보너스 +${questGauge(q, b)}` : doneHow(q);
      return row({ st: q.state, title: q.title, how, act: 'sproof', v: i, canTick: !timer, del: q.state === 0, tag: tagOf(q, timer), go: timer ? `${q.subject}.${Math.max(0, q.minutes - selfProgress(q, L.todayBySubject))}` : '' });
    }).join('');
    const editing = !Ledger.hasGoal(L) || this.goalEdit;
    const goal = editing
      ? `<div class="chips"><button class="chip" data-act="gminus" aria-label="30분 줄이기">−30</button><b class="goal">${this.goalDraft}분</b><button class="chip" data-act="gplus" aria-label="30분 늘리기">+30</button>
          <button class="primary" data-act="goal">${Ledger.hasGoal(L) ? '이 시간으로 저장' : '오늘 목표로 정하기'}</button>${Ledger.hasGoal(L) ? '<button class="chip" data-act="goalcancel">취소</button>' : ''}</div>
         <p class="dim small">${!Ledger.hasGoal(L) ? '목표를 정해야 게이지가 생겨요. 목표 시간이 곧 오늘 게이지의 크기예요.' : L.goalBonusGiven ? '오늘 목표는 이미 달성했어요. 더 늘리기만 할 수 있어요.' : `줄일 때는 ${Ledger.lowestGoal(L, b)}분까지 줄일 수 있어요 (오늘 이미 한 시간보다는 많게).`}</p>`
      : `<div class="goal-line"><b class="goal">${L.goalMinutes}분</b> <span>오늘 ${L.studiedToday}분 했어요 ${L.goalBonusGiven ? '<span class="ok">목표 달성!</span>' : ''}</span>
          <button class="chip small" data-act="goaledit" data-v="down" ${L.goalBonusGiven || Ledger.lowestGoal(L, b) >= L.goalMinutes ? 'disabled' : ''}>목표 줄이기</button><button class="chip small" data-act="goaledit" data-v="up">목표 늘리기</button></div>
         <div class="bar wide green"><i style="width:${100 * Ledger.goalProgress(L)}%"></i></div>`;
    const full = !canAddSelf(D.selfQuests.length);
    const form = full ? '<p class="dim small">셀프 퀘스트는 하루 3개까지예요. 안 한 걸 삭제하면 다시 만들 수 있어요.</p>' : this.selfOpen
      ? `<div class="self-form"><p class="lbl">과목</p><div class="chips">${subjChips(this.selfSubject, 'ssubj')}</div>
         <p class="lbl">무엇을</p><div class="chips">${SELF_KINDS.map((k, i) => `<button class="chip ${this.selfKind === i ? 'on' : ''}" data-act="skind" data-v="${i}">${k}</button>`).join('')}</div>
         <p class="lbl">확인 방법</p><div class="chips">${Object.entries(SELF_HOW).map(([k, l]) => `<button class="chip ${this.selfHow === k ? 'on' : ''}" data-act="show" data-v="${k}">${l}</button>`).join('')}
           ${this.selfHow === 'timer' ? ' · ' + SELF_MINUTES.map((m) => `<button class="chip ${this.selfMin === m ? 'on' : ''}" data-act="smin" data-v="${m}">${m}분</button>`).join('') : ''}</div>
         <p class="dim small">${this.selfHow === 'timer' ? `모닥불 타이머로 이 과목을 공부한 시간이 채워지면 자동으로 체크돼요. 공부한 시간만큼 게이지 + 보너스 ${b.questGauge}.` : selfNeedsAccept(this.selfKind) ? `다 하면 체크해요. 선생님이 확인하면 게이지 +${b.doneGauge[this.selfKind]}.` : `다 하면 체크하면 바로 게이지 +${b.doneGauge[this.selfKind]}.`}</p>
         <div class="chips"><button class="primary" data-act="sadd">셀프 퀘스트 만들기</button><button class="chip" data-act="sclose">닫기</button></div></div>`
      : '<button class="chip add" data-act="sopen">＋ 셀프 퀘스트 새로 만들기</button>';
    return `
      <div class="todo-card"><h3>오늘의 목표</h3>${goal}<p class="info small">공부 타이머는 마을 가운데 모닥불 앞에서 시작해요.</p></div>
      <div class="todo-card"><h3>오늘의 숙제 <small class="info">선생님이 준 숙제 · 끝내면 게이지</small></h3>
        <p class="dim small qhelp"><span class="qtag now">체크하면 바로 완료</span> 다 하고 네모를 눌러 · <span class="qtag teacher">체크 → 선생님 확인</span> 누르면 선생님께 가고, 확인되면 게이지 · <span class="qtag timer">⏱ 타이머 숙제</span> 체크 대신 모닥불에서 그 과목 타이머를 하면 저절로 완료</p>
        ${quests || '<p class="dim small">오늘은 숙제가 없어요.</p>'}</div>
      <div class="todo-card"><h3>셀프 퀘스트 <small class="info">내가 정하는 공부 · ${D.selfQuests.length}/${MAX_SELF_PER_DAY}</small></h3>
        ${selfs || '<p class="dim small">아직 없어요.</p>'}${form}</div>`;
  }

  /** The campfire: goal, subject, topic and minutes, then the lyrical clock; rest breaks happen here too. */
  #focusScreen() {
    const D = this.data, L = D.ledger, b = this.balance, t = D.timer;
    const fire = `<div class="fire"><img id="fire-img" src="${this.#fireUrl(0)}" alt="모닥불"><p class="dim small">오늘 ${L.studiedToday}분 / 목표 ${L.goalMinutes || '-'}분</p></div>`;
    if (t.state === 'running' || t.state === 'paused' || t.state === 'rest') {
      const rest = t.state === 'rest';
      const btns = rest ? '<button class="chip" data-act="restend">쉬는 시간 끝내기</button>'
        : `${t.state === 'running' ? `<button class="chip" data-act="pause">일시정지 (${b.maxPauses - t.pauses}번 남음)</button>` : '<button class="primary" data-act="resume">다시 시작</button>'}
          <button class="chip" data-act="quit">그만하기</button>`;
      return `<div class="lyric ${rest ? 'rest' : ''} ${t.state === 'paused' ? 'paused' : ''}">
          ${this.#clockSvg()}
          ${rest ? '' : this.#studyScene()}
          <p class="lyric-sub">${rest ? '쉬는 시간 · 모닥불 곁에서 숨 고르기' : `${subjectName(t.subject)}${t.topic ? ' · ' + esc(t.topic) : ''} · ${t.minutes}분${t.state === 'paused' ? ' <span class="warn">잠깐 멈춤</span>' : ''}`}</p>
          <div class="chips center">${btns}<button class="chip ${this.audio.enabled ? 'on' : ''}" data-act="sound">${this.audio.enabled ? '♪ 소리' : '소리 끔'}</button></div>
          ${rest ? '' : '<p class="dim small center">모닥불을 떠나거나 그만하면 타이머가 처음으로 돌아가요.</p>'}
        </div>`;
    }
    // setup: 1 goal (if none) → 2 subject → 3 topic → 4 minutes → start
    const subjChips = Array.from({ length: SUBJECT_COUNT }, (_, i) => `<button class="chip ${t.subject === i ? 'on' : ''}" data-act="tsubj" data-v="${i}">${subjectName(i)}</button>`).join('');
    const topics = this.#topicsFor(t.subject);
    const topicChips = topics.map((x) => `<button class="chip ${t.topic === x ? 'on' : ''}" data-act="ttopic" data-v="${esc(x)}">${esc(x)}</button>`).join('');
    const goal = Ledger.hasGoal(L) ? '' : `<div class="step"><h3>1. 오늘의 목표</h3><p class="dim small">목표 시간이 곧 오늘 게이지의 크기예요.</p>
        <div class="chips"><button class="chip" data-act="gminus">−30</button><b class="goal">${this.goalDraft}분</b><button class="chip" data-act="gplus">+30</button><button class="primary" data-act="goal">목표 정하기</button></div></div>`;
    const n = Ledger.hasGoal(L) ? 0 : 1;
    const justDone = t.finishGauge > 0 && this.restOffer;
    return `<div class="focus">${fire}<div class="fbody">
        ${justDone ? `<div class="step rest-offer"><b>잘했어! 게이지 +${t.finishGauge}</b> <span class="dim small">불 옆에서 잠깐 쉬어 갈래?</span>
          <div class="chips">${b.restChoices.map((m) => `<button class="chip" data-act="rest" data-v="${m}">${m}분 쉬기</button>`).join('')}<button class="chip" data-act="norest">바로 다음 공부</button></div></div>` : ''}
        ${goal}
        <div class="step"><h3>${n + 1}. 과목</h3><div class="chips">${subjChips}</div></div>
        <div class="step"><h3>${n + 2}. 주제 <small class="info">무엇을 할지 한 줄로</small></h3>
          <div class="chips">${topicChips}</div>
          <input id="topic" maxlength="24" placeholder="직접 쓰기: 예) 이차함수 개념 정리" value="${esc(topics.includes(t.topic) ? '' : t.topic)}"></div>
        <div class="step"><h3>${n + 3}. 시간</h3>
          <div class="chips">${b.timerChoices.map((m) => `<button class="chip ${t.minutes === m ? 'on' : ''}" data-act="tmin" data-v="${m}">${m}분</button>`).join('')}</div></div>
        <div class="chips"><button class="primary big" data-act="start" ${Ledger.hasGoal(L) ? '' : 'disabled'}>모닥불 앞에 앉기</button>
          <button class="chip ${this.audio.enabled ? 'on' : ''}" data-act="sound">${this.audio.enabled ? '♪ 소리 켜짐' : '소리 꺼짐'}</button></div>
        <p class="dim small">끝까지 하면 ${t.minutes}분만큼 게이지가 들어와요. <span class="warn">중간에 일어나면 타이머가 처음으로 돌아가요.</span></p>
        <div class="mini-quests">${this.questTrackerHtml()}</div></div></div>`;
  }

  /** Topic suggestions for a subject: today's unfinished homework and self quests in it, then common study kinds. */
  #topicsFor(subject) {
    const D = this.data, out = [];
    this.quests.forEach((q, i) => { if (q.subject === subject && D.questState[i] !== 2) out.push(q.title); });
    D.selfQuests.forEach((q) => { if (q.subject === subject && q.state !== 2) out.push(q.title); });
    for (const k of ['개념 정리', '문제 풀기', '오답 정리', '암기']) out.push(k);
    return [...new Set(out)].slice(0, 7);
  }

  /** The lyrical clock: drawn face (assets/ui/clock_face.png) or a starry SVG dial, a progress ring and one hand. */
  #clockSvg() {
    const face = images['ui/clock_face'];
    const ticks = Array.from({ length: 60 }, (_, i) => { const a = i * 6, big = i % 5 === 0; return `<line x1="100" y1="${big ? 14 : 17}" x2="100" y2="${big ? 24 : 21}" transform="rotate(${a} 100 100)" class="${big ? 'tk big' : 'tk'}"/>`; }).join('');
    const stars = [[48, 62, 1.4], [150, 58, 1.1], [62, 140, 1], [140, 146, 1.3], [100, 44, 0.9], [36, 104, 0.8], [166, 102, 1], [120, 70, 0.7], [76, 80, 0.6]]
      .map(([x, y, r], i) => `<circle cx="${x}" cy="${y}" r="${r}" class="star" style="animation-delay:${i * 0.37}s"/>`).join('');
    const hand = images['ui/clock_hand'];
    return `<div class="clock-wrap">
      <svg viewBox="0 0 200 200" class="lyric-clock" aria-hidden="true">
        <defs><radialGradient id="sky" cx="50%" cy="38%" r="70%"><stop offset="0" stop-color="#3b3f7a"/><stop offset="0.6" stop-color="#1d2048"/><stop offset="1" stop-color="#0d0f26"/></radialGradient>
          <linearGradient id="ring" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#ffd58a"/><stop offset="1" stop-color="#ff9a6b"/></linearGradient></defs>
        ${face ? `<image href="${face.src}" x="0" y="0" width="200" height="200" style="image-rendering:pixelated"/>` : `<circle cx="100" cy="100" r="96" fill="url(#sky)"/>${stars}${ticks}`}
        <circle cx="100" cy="100" r="88" class="ring-bg"/>
        <circle id="clock-ring" cx="100" cy="100" r="88" class="ring" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100" transform="rotate(-90 100 100)"/>
        <g id="clock-hand" transform="rotate(0 100 100)">${hand ? `<image href="${hand.src}" x="92" y="4" width="16" height="16" style="image-rendering:pixelated"/>` : '<circle cx="100" cy="12" r="7" class="moon-glow"/><circle cx="100" cy="12" r="4" class="hand-tip"/>'}</g>
      </svg>
      <div class="clock-text"><b id="timer-left">--:--</b><small id="timer-pct"></small></div>
      <img class="clock-fire" id="fire-img" src="${this.#fireUrl(0)}" alt=""></div>`;
  }

  #trophyTab() {
    const D = this.data;
    const tro = D.trophies.map((t, i) => ({ key: 'tro:' + i, icon: 'trophy', info: { icon: 'trophy', title: '성적 상승 트로피', sub: t.title, desc: `지난 시험보다 ${CAVE.riseNeed}점 이상 올라서 받은 트로피.`, lines: [['받은 날', t.day, 'v']] } }));
    const tre = D.treasures.map((t, i) => { const info = this.#treasureInfo(t); return { key: 'trt:' + i, icon: info.icon, tier: TIER_KEY[t.grade], info }; });
    const ach = this.#achs(), titles = ach.map((a) => {
      const on = D.title === a.id;
      return `<button class="title-chip ${a.done ? '' : 'locked'} ${on ? 'on' : ''}" data-act="title" data-v="${a.id}"><img src="${this.#iconUrl(a.done ? 'emblem' : 'unknown')}" alt=""><span><b>${esc(a.done ? a.title : '???')}</b><small>${esc(a.done ? (on ? '달고 있어요' : a.name) : a.desc)}</small></span></button>`;
    }).join('');
    return `<div class="parch-panel"><h3>${this.#hicon('emblem')}칭호 <small>${titlesOf(ach).length}/${ach.length} · 눌러서 달기 · 이름 앞에 붙어요</small></h3>
      <div class="titles">${titles}</div>
      <h3>${this.#hicon('trophy')}성적 상승 트로피 <small>지난 시험보다 ${CAVE.riseNeed}점 이상 오르고 준레어 던전을 깨면 받아요</small></h3>
      ${this.#slots(tro, '아직 없어요. 장식장이 비어 있어요.')}
      <h3>${this.#hicon('wing:legend')}시험의 동굴 보물 <small>점수가 새겨진 레어 아이템 · 작업대 장비창에서 장착해요</small></h3>
      ${this.#slots(tre, '아직 없어요. 시험이 끝나고 선생님이 점수를 인증하면 마을 왼쪽 위 동굴이 열려요.')}</div>`;
  }

  // ---------- icon grids: bag, 도감, skills ----------

  /** Small icon in front of a heading. */
  #hicon(id) { return `<img class="hicon" src="${this.#iconUrl(id)}" alt="">`; }

  #iconUrl(id) { return ((this.iconUrls ??= {})[id] ??= Art.icon(id).img.toDataURL()); }

  /**
   * A grid of square slots. Each item: {key, icon, count?, locked?, tier?, on?, info:{title, sub, desc, lines:[[label, value, cls]]}}.
   * Tapping a slot opens its info card.
   */
  #slots(items, empty = '') {
    if (!items.length) return `<p class="dim">${empty}</p>`;
    this.info ??= {};
    return `<div class="slots">${items.map((it) => {
      this.info[it.key] = it.locked ? null : it.info;
      return `<button class="slot ${it.locked ? 'locked' : ''} ${it.on ? 'on' : ''} ${it.tier ? 'tier-b-' + it.tier : ''}" data-act="info" data-v="${esc(it.key)}" ${it.locked ? 'aria-label="잠김"' : `aria-label="${esc(it.info.title)}"`}>
        <img src="${this.#iconUrl(it.locked ? 'unknown' : it.icon)}" alt="">${it.count ? `<b>${it.count}</b>` : ''}</button>`;
    }).join('')}</div>`;
  }

  /** The detail card of a slot (pixel parchment look). */
  #infoCard(key) {
    const it = this.info?.[key];
    if (!it) { this.toast('아직 얻지 못했어요'); return; }
    this.ui.modal(`<div class="ihead"><img src="${this.#iconUrl(it.icon)}" alt=""><div><b>${esc(it.title)}</b>${it.sub ? `<br><small>${esc(it.sub)}</small>` : ''}</div></div>
      ${it.desc ? `<p>${esc(it.desc)}</p>` : ''}
      ${it.lines?.length ? `<ul>${it.lines.map(([k, v, cls]) => `<li>${esc(k)} <span class="${cls ?? 'v'}">${esc(String(v))}</span></li>`).join('')}</ul>` : ''}
      <button class="close" data-act="close">닫기</button>`, { close: () => this.ui.closeModal() }, { cls: 'parch' });
  }

  #gearInfo(it, extra = []) {
    return { icon: it.id, title: it.name, sub: `${SLOT_NAMES[it.slot]} · ${it.tier}등급`, desc: it.desc, lines: extra };
  }

  #treasureInfo(t) {
    const tier = TIER_KEY[t.grade] ?? 'rare';
    return { icon: `${t.type}:${tier}`, title: t.name, sub: `${t.grade} ${CAVE.typeNames[t.type]}`, desc: t.desc, lines: [['얻은 날', t.day, 'v']] };
  }

  #bagTab() {
    const D = this.data, lo = D.loadout, L = D.ledger;
    const mats = Object.entries(lo.mats).filter(([, n]) => n > 0).map(([id, n]) => ({
      key: 'mat:' + id, icon: id, count: n,
      info: { icon: id, title: materialName(id), sub: '재료', desc: MAT_DESC[id] ?? (id.startsWith('crystal_') ? '그 과목을 공부한 날 숲에서 더 많이 나오는 결정. 특별한 장비에 써요.' : ''), lines: [['가진 개수', n, 'v']] },
    }));
    const eqIds = new Set(lo.equipped);
    const gear = [...STARTER.map((s) => ({ id: s.id, engraving: '처음부터 가진 장비', madeOn: '' })), ...lo.owned].map((g, i) => {
      const it = findItem(g.id);
      return { key: `gear:${i}`, icon: g.id, on: eqIds.has(g.id), info: this.#gearInfo(it, [['장착', eqIds.has(g.id) ? '장착 중' : '가방', eqIds.has(g.id) ? 'ok' : 'v'], ...(g.madeOn ? [['만든 날', g.madeOn, 'v']] : []), ['새겨진 기록', g.engraving, 'eng']]) };
    });
    const wornIdx = new Set(Object.values(D.worn ?? {}));
    const tre = D.treasures.map((t, i) => ({ key: 'tre:' + i, icon: '', on: wornIdx.has(i), tier: TIER_KEY[t.grade], info: this.#treasureInfo(t) })).map((x) => ({ ...x, icon: x.info.icon }));
    const study = L.totalBySubject.map((m, i) => (m > 0 ? `<li>${subjectName(i)} ${formatMinutes(m)}</li>` : '')).join('');
    return `<div class="parch-panel"><h3>${this.#hicon('copper')}재료</h3>${this.#slots(mats, '아직 재료가 없어요. 공부해서 게이지를 채우고 탐험을 떠나요.')}
      <h3>${this.#hicon('copper_blade')}장비 <small>초록 테두리 = 장착 중</small></h3>${this.#slots(gear)}
      <h3>${this.#hicon('wing:legend')}보물</h3>${this.#slots(tre, '시험의 동굴에서 얻은 보물이 여기에 들어와요.')}</div>
      <h3>지금까지 공부한 시간</h3>${study ? `<ul class="plain">${study}</ul>` : '<p class="dim">아직 없어요.</p>'}
      <p class="dim">탐험 ${D.expeditions}회</p>`;
  }

  #dexTab() {
    const D = this.data, lo = D.loadout, sub = this.dexTab ?? 0;
    const tabs = ['펫', '장비', '보물', '스킬', '던전 가이드'];
    const nav = `<div class="chips">${tabs.map((t, i) => `<button class="chip ${sub === i ? 'on' : ''}" data-act="dex" data-v="${i}">${t}</button>`).join('')}</div>`;
    const gotNames = new Set(D.treasures.map((t) => t.name));
    let body = '', count = '';
    if (sub === 0) {
      const items = PETS.map((p) => { const got = !p.egg || gotNames.has(p.name); const tier = p.id.endsWith('legend') ? 'legend' : p.id.endsWith('epic') ? 'epic' : 'rare';
        return { key: 'pet:' + p.id, icon: p.egg ? `egg:${tier}` : 'drone', locked: !got, info: { icon: p.egg ? `egg:${tier}` : 'drone', title: p.name, sub: p.egg ? '펫 알' : '파트너', desc: p.desc, lines: [['얻는 곳', p.from, 'v']] } }; });
      count = `${items.filter((x) => !x.locked).length}/${items.length}`; body = this.#slots(items);
    } else if (sub === 1) {
      const own = new Set([...STARTER.map((s) => s.id), ...lo.owned.map((g) => g.id)]);
      const items = [...STARTER, ...RECIPES.map((r) => r.output)].map((it) => { const r = RECIPES.find((x) => x.output.id === it.id);
        return { key: 'dg:' + it.id, icon: it.id, locked: !own.has(it.id), info: this.#gearInfo(it, r ? [['재료', r.inputs.map(([id, n]) => `${materialName(id)} ${n}`).join(', '), 'v']] : [['얻는 곳', '처음부터 가지고 있어요', 'v']]) }; });
      count = `${items.filter((x) => !x.locked).length}/${items.length}`; body = this.#slots(items) + '<p class="dim small">? 칸은 아직 만들지 않은 장비예요. 작업대에서 만들면 열려요.</p>';
    } else if (sub === 2) {
      const items = CAVE.subjects.flatMap((s) => CAVE.tiers.map((t) => ({ s, name: CAVE.rewardBySubject[s].names[t.key], type: CAVE.rewardBySubject[s].type, tier: t.key, grade: t.name, how: `${subjectName(s)} ${t.min}점${t.min < 100 ? '대' : ''}` })))
        .concat(CAVE.subjects.map((s) => ({ s, name: CAVE.semiNames[s], type: 'badge', tier: 'semi', grade: '준레어', how: `${subjectName(s)} ${CAVE.riseNeed}점 이상 상승` })))
        .map((x) => { const got = D.treasures.find((t) => t.name === x.name);
          return { key: 'dt:' + x.name, icon: `${x.type}:${x.tier}`, tier: got ? x.tier : '', locked: !got, info: got ? this.#treasureInfo(got) : null }; });
      count = `${items.filter((x) => !x.locked).length}/${items.length}`;
      body = this.#slots(items) + '<p class="dim small">국어 = 날개, 영어 = 펫 알, 수학 = 무기, 10점 이상 상승 = 준레어 장신구. 얻으면 그 시험 점수가 새겨져요.</p>';
    } else if (sub === 3) {
      const pc = D.perkCounts ?? [];
      const col = (ids) => `<div class="tcol">${ids.map((k, i) => `${i ? '<i class="tline"></i>' : ''}<button class="slot ${pc[k] ? 'on' : ''}" data-act="info" data-v="perk:${k}"><img src="${this.#iconUrl('perk_' + k)}" alt=""></button>`).join('')}</div>`;
      this.info ??= {};
      PERK_INFO.forEach((p, k) => { this.info['perk:' + k] = { icon: 'perk_' + k, title: perkName(k), sub: p.kind, desc: p.desc, lines: [['지금까지 고른 횟수', pc[k] ?? 0, 'v'], ['유지', '이번 탐험 동안', 'v']] }; });
      body = `<div class="parch-panel skilltree"><div class="ttl">스킬</div><div class="tree">${col([0, 4])}${col([1, 3])}${col([2, 5])}</div></div>
        <p class="dim small">탐험에서 몬스터를 잡아 레벨이 오르면 세 가지 중 하나를 골라요. 고른 스킬은 그 탐험 동안만 유지되고, 오래 남는 힘은 장비예요.</p>`;
    } else {
      body = `<ul class="plain">${DUNGEON_GUIDE.map((g) => `<li><b>${esc(g.name)}</b><br><small>위치: ${esc(g.where)} · 열리는 조건: ${esc(g.open)} · 얻는 것: ${esc(g.drop)}</small></li>`).join('')}</ul>`;
    }
    return `${nav}<div class="parch-panel"><h3>${tabs[sub]} 도감 ${count ? `<small>${count}</small>` : ''}</h3>${body}</div>`;
  }
  #workbenchTab() {
    const lo = this.data.loadout, bt = this.benchType ?? 'base';
    const inTab = (r) => (r.output.slot === Slot.Weapon && weaponTypeOf(r.output.id) !== 'sword' ? weaponTypeOf(r.output.id) : 'base') === bt;
    const chips = `<div class="chips">${['base', ...NEW_TYPES].map((t) => `<button class="chip ${bt === t ? 'on' : ''}" data-act="btype" data-v="${t}">${t === 'base' ? '기본 장비 · 검' : WEAPON_TYPES[t].name}</button>`).join('')}</div>
      ${bt === 'base' ? '' : `<p class="small info">${esc(WEAPON_TYPES[bt].name)}: ${esc(WEAPON_TYPES[bt].feel)}. 희귀 · 영웅 · 전설 등급은 3지역부터 열려요.</p>`}`;
    const recipes = RECIPES.map((r, i) => {
      if (!inTab(r)) return '';
      const parts = r.inputs.map(([id, n]) => { const have = countOf(lo, id); return `<span class="mat ${have >= n ? '' : 'bad'}"><img src="${this.#iconUrl(id)}" alt="">${materialName(id)} ${have}/${n}</span>`; }).join('');
      const owned = lo.owned.some((g) => g.id === r.output.id);
      return `<div class="recipe"><button class="slot tier-b-${['', 'rare', 'epic', 'legend'][r.output.tier] ?? ''} ${owned ? 'on' : ''}" data-act="info" data-v="rc:${i}"><img src="${this.#iconUrl(r.output.id)}" alt=""></button>
        <div class="rbody"><b>${esc(r.output.name)}</b> <small>${SLOT_NAMES[r.output.slot]} · ${r.output.tier}등급${owned ? ' · 가지고 있어요' : ''}</small><div class="mats">${parts}</div><small class="info">${esc(r.output.desc)}</small></div>
        <button class="primary" data-act="craft" data-v="${i}" ${canCraft(lo, r) ? '' : 'disabled'}>만들기</button></div>`;
    }).join('');
    this.info ??= {};
    RECIPES.forEach((r, i) => { this.info['rc:' + i] = this.#gearInfo(r.output, [['재료', r.inputs.map(([id, n]) => `${materialName(id)} ${n}`).join(', '), 'v']]); });
    return `<h3>${this.#hicon('copper_blade')}장착 중인 메인 장비 <small class="info">칸을 누르면 바꿀 수 있어요 · 공격템 + 방어템 + 펫템 평균이 지역 해금 기준</small></h3>
      ${this.#equipWindow()}
      <h3>${this.#hicon('anvil')}제작</h3>${chips}<div class="parch-panel recipes">${recipes}</div>`;
  }

  /** Bonus from worn cave treasures (used by the world and the equipment window). */
  equipBonus() {
    const D = this.data, w = D.worn ?? {};
    const t = sumBonus([w.wing, w.charm].map((i) => D.treasures[i]).filter(Boolean)), bf = buffBonus(this.buffToday()), pb = this.#petBonus();
    const cb = clothesBonus(D.look, this.#totalMinutes());   // 하의 = 막기 %, 신발 = 이동 속도
    return { speed: t.speed + cb.speed, attack: t.attack + bf.attack + pb.attack, hearts: t.hearts + bf.hearts + pb.hearts, seconds: t.seconds + bf.seconds + pb.seconds, block: cb.block };
  }

  /** Today's 세라 킴 master buff (or null). */
  buffToday() { return activeBuff(this.data.masterBuff, this.todayStr()); }
  /** Extra materials per chest / rock from the buff and the walking pet. */
  lootBonus() { return buffBonus(this.buffToday()).loot + this.#petBonus().loot; }

  // ---------- pet nest (보관함 · 돌보기 · 성장과 능력) ----------

  /** Eggs and pets: the starter egg (given at the nest) plus cave eggs, with nest and care state. */
  #eggs() {
    const D = this.data, total = this.#totalMinutes();
    const list = D.starterEgg ? [{ t: { id: 'starter', name: '새싹 알', type: 'egg' }, tier: 'starter' }] : [];
    D.treasures.forEach((t) => { if (t.type === 'egg') list.push({ t, tier: TIER_OF_GRADE[t.grade] ?? 'rare' }); });
    return list.map((e) => {
      const slot = D.nest?.[e.t.id] ?? null, need = e.tier === 'starter' ? STARTER_HATCH_MINUTES : HATCH_MINUTES;
      const state = slot?.hatched ? rollPetDay((D.pets[e.t.id] ??= newPet(this.dayNum())), this.dayNum()) : null;
      return { ...e, slot, state, pet: HATCHED_PETS[e.tier] ?? HATCHED_PETS.rare, prog: slot ? hatchProgress(slot, total, need) : null };
    });
  }
  #totalMinutes() { return this.data.ledger.totalBySubject.reduce((a, b) => a + b, 0); }
  /** The hatched pet walking with the student ({name, sheet, tier, state}) or null (then the partner follows). */
  activePet() {
    const e = this.#eggs().find((x) => x.t.id === this.data.activePet && x.state);
    return e ? { ...e.pet, tier: e.tier, state: e.state } : null;
  }
  #petBonus() { const p = this.activePet(); return p ? petBonus(p.tier, p.state) : { seconds: 0, hearts: 0, attack: 0, loot: 0 }; }
  #emoteImg(id, cls = 'mood') { const im = images['ui/emotes/' + id]; return im ? `<img class="${cls}" src="${im.src}" alt="">` : ''; }
  #petFace(e, big = false) {
    const cls = big ? 'pet-big' : 'pet-face';
    if (!e.state) return `<img class="${cls} egg" src="${this.#iconUrl('egg:' + (e.tier === 'starter' ? 'rare' : e.tier))}" alt="">`;
    const sh = sheets[e.pet.sheet], st = stageOf(e.state.level);
    return sh ? `<img class="${cls}" style="--pet-scale:${st.scale}" src="${frameUrl(sh, 'idle', 0)}" alt="">` : `<img class="${cls}" src="${this.#iconUrl('drone')}" alt="">`;
  }

  /** 펫 둥지: tabs 보관함 (all eggs/pets), 돌보기 (feed, bond, exercise), 성장 · 능력. */
  openNest() {
    const D = this.data;
    D.nest ??= {}; D.pets ??= {};
    let gift = '';
    if (!D.starterEgg) { D.starterEgg = true; D.nest.starter = { start: this.#totalMinutes(), hatched: false }; this.save(); gift = `<p class="ok">둥지 관리인이 <b>새싹 알</b>을 맡겨 줬어요! 공부 ${STARTER_HATCH_MINUTES}분이면 깨어나요.</p>`; }
    const eggs = this.#eggs(), sel = eggs.find((e) => e.t.id === this.nestSel) ?? eggs.find((e) => e.t.id === D.activePet) ?? eggs[0];
    this.nestSel = sel?.t.id; const tab = this.nestTab ?? 0;
    const tabs = ['보관함', '돌보기', '성장 · 능력'];
    const nav = `<div class="chips">${tabs.map((x, i) => `<button class="chip ${tab === i ? 'on' : ''}" data-act="ntab" data-v="${i}">${x}</button>`).join('')}</div>`;
    const bar = (v, cls = '') => `<div class="bar thin ${cls}"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></div>`;
    let body = '';
    if (tab === 0) {
      const partner = partnerOf(D.look), psh = sheets[partner.sheet];
      const cells = eggs.map((e) => { const mood = e.state ? moodOf(e.state) : null;
        return `<button class="pet-cell ${e.t.id === sel?.t.id ? 'on' : ''} ${D.activePet === e.t.id ? 'walking' : ''}" data-act="nsel" data-v="${esc(e.t.id)}">
          ${this.#petFace(e)}${mood ? this.#emoteImg(mood.emote) : e.prog?.ready ? this.#emoteImg('exclaim') : !e.slot ? this.#emoteImg('question') : this.#emoteImg('think')}
          <b>${esc(e.state ? e.pet.name : e.t.name)}</b><small>${e.state ? `Lv.${e.state.level} ${stageOf(e.state.level).name}` : e.slot ? `부화 ${e.prog.pct}%` : '가방에 있어요'}</small>
          ${!e.state && e.slot ? bar(e.prog.pct) : ''}</button>`; }).join('');
      // the partner (drone / fairy) is one of the companions too: tap it to take it out instead of a pet
      body = `<div class="pet-grid"><button class="pet-cell ${D.activePet ? '' : 'walking'}" data-act="npartner" aria-label="${esc(partner.name)} 데리고 나가기">${psh ? `<img class="pet-face" src="${frameUrl(psh, 'idle', 0)}" alt="">` : ''}<b>${esc(partner.name)}</b><small>${D.activePet ? '눌러서 데리고 나가기' : '파트너'}</small></button>${cells}</div>
        ${sel && !sel.state ? `<div class="pet-act">${!sel.slot ? `<button class="primary" data-act="nput" data-v="${esc(sel.t.id)}">${esc(sel.t.name)} 둥지에 넣기</button>`
          : `<button class="primary" data-act="nhatch" data-v="${esc(sel.t.id)}" ${sel.prog.ready ? '' : 'disabled'}>부화시키기 (공부 ${sel.prog.done}/${sel.prog.need}분)</button>`}</div>` : ''}
        ${sel?.state ? `<div class="pet-act">${D.activePet === sel.t.id ? `<button class="chip" data-act="nrest">${esc(sel.pet.name)} 둥지에서 쉬게 하기</button>` : `<button class="primary" data-act="nout" data-v="${esc(sel.t.id)}">${esc(sel.pet.name)} 데리고 나가기</button>`}
          <button class="chip" data-act="ntab" data-v="1">돌보러 가기</button></div>` : ''}
        <p class="dim small">알은 공부한 시간으로 따뜻해져요. 파트너와 펫 중 딱 한 마리만 따라다녀요. 데리고 나간 펫은 탐험에서 능력을 써요. 시험의 동굴 영어 던전에서 새 알을 얻을 수 있어요.</p>`;
    } else if (!sel?.state) {
      body = '<p class="dim">아직 깨어난 펫이 없어요. 보관함에서 알을 둥지에 넣고 공부하면 깨어나요.</p>';
    } else if (tab === 1) {
      const p = sel.state, mood = moodOf(p), food = countOf(D.loadout, PET.feed.food);
      body = `<div class="pet-care"><div class="pet-stage">${this.#petFace(sel, true)}<span class="bubble">${this.#emoteImg(mood.emote, 'mood big')}${esc(mood.text)}</span></div>
        <div class="pet-stats"><h3>${esc(sel.pet.name)} <small>Lv.${p.level} ${stageOf(p.level).name}</small></h3>
          <p class="lbl">포만감 ${p.full}</p>${bar(p.full, 'orange')}<p class="lbl">친밀도 ${p.bond}</p>${bar(p.bond, 'pink')}
          <p class="lbl">경험치 ${p.xp}/${xpToNext(p.level)}</p>${bar((100 * p.xp) / xpToNext(p.level), 'green')}</div></div>
        <div class="pet-btns">
          <button class="big" data-act="ncare" data-v="feed"><b>먹이 주기</b><small>젤 1개 (가진 것 ${food}) · 포만감 +${PET.feed.full} · 오늘 ${p.fed}/${PET.feed.perDay}</small></button>
          <button class="big" data-act="ncare" data-v="bond"><b>교감하기</b><small>쓰다듬고 이야기하기 · 친밀도 +${PET.bond.bond} · 오늘 ${p.played}/${PET.bond.perDay}</small></button>
          <button class="big" data-act="ncare" data-v="exercise"><b>운동시키기</b><small>게이지 ${PET.exercise.gauge} · 경험치 +${PET.exercise.xp} · 오늘 ${p.walked}/${PET.exercise.perDay}</small></button></div>
        <p class="dim small">하루를 돌보지 않으면 배가 고파지고 친밀도가 조금 내려가요. 배고픈 펫은 첫 번째 능력만 써요.</p>`;
    } else {
      const p = sel.state, st = stageOf(p.level), abil = PET_ABILITIES[sel.tier] ?? PET_ABILITIES.rare;
      body = `<div class="pet-growth">${STAGES.map((s) => `<div class="stg ${s === st ? 'on' : p.level >= s.min ? 'past' : ''}">${s === st ? this.#petFace(sel) : `<span class="stg-dot">${p.level >= s.min ? '✓' : '?'}</span>`}<b>${s.name}</b><small>Lv.${s.min}~</small></div>`).join('<span class="stg-arrow">→</span>')}</div>
        <p class="lbl">Lv.${p.level} → Lv.${Math.min(PET.maxLevel, p.level + 1)} · 경험치 ${p.xp}/${xpToNext(p.level)}</p>${bar((100 * p.xp) / xpToNext(p.level), 'green')}
        <h3>능력</h3><ul class="plain pet-abil">${abil.map((a) => `<li class="${p.level >= a.level ? 'on' : ''}">${p.level >= a.level ? '✨' : '🔒'} <b>${esc(a.name)}</b> <small>${esc(a.desc)} · Lv.${a.level}</small></li>`).join('')}</ul>
        <p class="dim small">데리고 나간 펫의 능력은 작업대의 전투 정보에도 더해져요.</p>`;
    }
    this.ui.modal(`<h2>펫 둥지 <small>보관하고, 돌보고, 키워요</small></h2>${gift}${nav}${body}
      <div class="row end"><button class="primary" data-act="close">닫기</button></div>`, {
      close: () => { this.ui.closeModal(); this.world.popup = null; },
      ntab: (el) => { this.nestTab = +el.dataset.v; this.openNest(); },
      nsel: (el) => { this.nestSel = el.dataset.v; this.openNest(); },
      nput: (el) => { D.nest[el.dataset.v] = { start: this.#totalMinutes(), hatched: false }; this.save(); this.toast('알을 둥지에 넣었어요. 공부할수록 따뜻해져요'); this.openNest(); },
      nhatch: (el) => {
        const e = this.#eggs().find((x) => x.t.id === el.dataset.v);
        if (e?.prog?.ready) { e.slot.hatched = true; D.pets[e.t.id] = newPet(this.dayNum()); D.activePet = e.t.id; this.save(); this.toast(`알이 깨졌어요! ${e.pet.name}가 함께 다녀요`); this.nestTab = 1; }
        this.openNest();
      },
      nout: (el) => { D.activePet = el.dataset.v; this.save(); this.toast('펫을 데리고 나왔어요'); this.openNest(); },
      npartner: () => { if (D.activePet) { D.activePet = ''; this.save(); this.toast(`${partnerOf(D.look).name}가 다시 함께 다녀요`); } this.openNest(); },
      nrest: () => { D.activePet = ''; this.save(); this.toast('펫이 둥지에서 쉬어요. 파트너가 다시 함께해요'); this.openNest(); },
      ncare: (el) => {
        const p = sel.state, kind = el.dataset.v;
        const r = care(p, kind, { food: countOf(D.loadout, PET.feed.food), gauge: D.ledger.gauge });
        if (!r.ok) { this.toast(r.why); return; }
        if (r.cost.food) addMat(D.loadout, PET.feed.food, -r.cost.food);
        if (r.cost.gauge) D.ledger.gauge -= r.cost.gauge;
        this.save();
        this.toast(r.levelUps ? `${sel.pet.name} Lv.${p.level}! ${stageOf(p.level).name} 단계` : kind === 'feed' ? '냠냠! 맛있게 먹었어요' : kind === 'bond' ? '기분 좋아서 꼬리를 흔들어요' : '헥헥, 운동 끝! 조금 더 단단해졌어요');
        this.openNest();
      },
    }, { wide: true });
  }

  // ---------- town NPCs with tips (사서 루아, 시계공 토비) ----------

  /** Talk card: portrait, intro, friendship hearts, 오늘의 팁 / 이야기하기 / 질문하기, and gifts at friendship 3 and 7. */
  openNpc(id, view = 'tip', arg = 0) {
    const D = this.data, n = TIP_NPCS[id]; if (!n) return;
    const st = ((D.npcs ??= {})[id] ??= { bond: 0, day: -1, got: [] });
    let gift = '';
    if (view === 'tip') {
      const r = talkToNpc(id, st, this.dayNum());
      if (r.gift) { const [, mat, cnt, line] = r.gift; addMat(D.loadout, mat, cnt); gift = `<div class="npc-gift">🎁 “${esc(line)}” <b>${materialName(mat)} x${cnt}</b></div>`; }
      if (r.first) this.save();
    }
    const sh = sheets[n.sheet], face = sh ? frameUrl(sh, 'idle', 0) : Art.npc(n.kind).img.toDataURL();
    const hearts = Array.from({ length: NPC_BOND_MAX }, (_, i) => `<span class="${i < st.bond ? 'on' : ''}">♥</span>`).join('');
    const line = view === 'tip' ? tipFor(id, this.dayNum()) : view === 'talk' ? n.talk[(this.dayNum() + arg) % n.talk.length] : view === 'answer' ? n.ask[arg][1] : view === 'intro' ? n.intro : '';
    const body = view === 'ask'
      ? `<div class="col">${n.ask.map(([q], i) => `<button class="big" data-act="nask" data-v="${i}">${esc(q)}</button>`).join('')}</div>`
      : `<p class="talk">“${esc(line)}”</p>`;
    this.ui.modal(`<div class="npc-head"><img class="npc-face" src="${face}" alt=""><div><h2>${esc(n.name)} <small>${esc(n.title)}</small></h2>
        <div class="npc-hearts" aria-label="친밀도 ${st.bond}/${NPC_BOND_MAX}">${hearts}</div></div></div>
      ${view === 'tip' ? `<p class="lbl">오늘의 공부 팁</p>` : view === 'answer' ? `<p class="lbl">Q. ${esc(n.ask[arg][0])}</p>` : ''}${body}${gift}
      <div class="chips">${[['tip', '오늘의 팁'], ['talk', '이야기하기'], ['ask', '질문하기'], ['intro', '자기소개']].map(([v, l]) => `<button class="chip ${view === v || (view === 'answer' && v === 'ask') ? 'on' : ''}" data-act="nview" data-v="${v}">${l}</button>`).join('')}</div>
      <p class="dim small">하루 한 번 말을 걸면 친밀도가 올라요. 친밀도 3, 7이 되면 작은 선물을 줘요.</p>
      <div class="row end"><button class="primary" data-act="close">고마워요</button></div>`, {
      nview: (el) => this.openNpc(id, el.dataset.v, el.dataset.v === 'talk' ? (this.npcTalkN = (this.npcTalkN ?? 0) + 1) : 0),
      nask: (el) => this.openNpc(id, 'answer', +el.dataset.v),
      close: () => { this.ui.closeModal(); this.world.popup = null; },
    });
  }

  // ---------- class blackboard ----------

  /** 반 랭킹 칠판: weekly study minutes per class group (국영수, 국영수 EBS, 영수, ...). */
  openBoard(group = this.boardGroup ?? this.data.classGroup ?? CLASS_GROUPS[0]) {
    const D = this.data; this.boardGroup = group;
    const cm = this.classmates(), me = cm.me;
    const rows = boardFor(group, cm.rows, me);
    const medal = (r) => (r <= 3 ? ['🥇', '🥈', '🥉'][r - 1] : `${r}`);
    this.ui.modal(`<div class="chalk"><h2>반 랭킹 칠판 <small>이번 주 공부 시간</small></h2>
      <div class="chips">${CLASS_GROUPS.map((g) => `<button class="chip ${g === group ? 'on' : ''}" data-act="bgroup" data-v="${esc(g)}">${esc(g)}${g === me.group ? ' · 우리 반' : ''}</button>`).join('')}</div>
      ${rows.length ? `<ol class="chalk-list">${rows.map((r) => `<li class="${r.me ? 'me' : ''}"><span class="rk">${medal(r.rank)}</span><b>${esc(r.name)}</b><span>${formatMinutes(r.week)}</span><small>연속 ${r.streak}일</small></li>`).join('')}</ol>` : '<p>아직 이 반에 아무도 없어요.</p>'}
      <p class="small chalk-dim">월요일마다 새로 시작해요. ${cm.sample ? '지금 친구들은 예시예요. 선생님 서버를 연결하면 같은 반 친구들의 캐릭터 이름으로 바뀌어요.' : '친구들은 캐릭터 이름으로만 보여요. 숫자는 친구들이 기록을 보낸 만큼 바뀌어요.'} 반은 선생님이 정해 줘요.</p></div>
      <div class="row end"><button class="primary" data-act="close">닫기</button></div>`, {
      bgroup: (el) => this.openBoard(el.dataset.v),
      close: () => { this.ui.closeModal(); this.world.popup = null; },
    }, { wide: true });
  }

  /**
   * Classmates for the 칠판 and the lab ranking: the server's board (character names only) when online,
   * the 예시 list offline. Returns {rows, sample}.
   */
  classmates() {
    const D = this.data, board = D.inbox?.board;
    const myName = (this.titleName() ? `[${this.titleName()}] ` : '') + '나';
    const me = { name: myName, group: D.classGroup ?? CLASS_GROUPS[0], week: D.weekMin ?? 0, streak: D.attendance.streak };
    if (!ONLINE || !Array.isArray(board)) return { rows: SAMPLE_CLASSMATES, me, sample: true };
    const mine = board.find((r) => r.me);
    if (mine) { me.group = mine.group; me.week = Math.max(me.week, mine.week); me.streak = Math.max(mine.streak, 0); }
    return { rows: board.filter((r) => !r.me).map((r) => ({ name: r.title ? `[${r.title}] ${r.name}` : r.name, group: r.group, week: r.week, streak: r.streak })), me, sample: false };
  }

  /** '차이안 박사' — the lab doctor's name with title (see DOCTOR). */
  doctorTitle() { return `${DOCTOR.name} ${DOCTOR.title}`; }

  /** The name used in story lines: the character name from the teacher's sheet, else '연구원'. */
  storyName() { return this.data.profile?.cname ?? this.session?.cname ?? '연구원'; }

  /** Pictures and names for story cards. */
  storyCtx() { return { hero: this.heroSheet(), partner: this.partnerSheet(), name: this.storyName(), partnerName: partnerOf(this.data.look).name }; }

  /** After a story part is seen for the first time: say which looks opened and which page was found. */
  #storySeen(key) {
    const bodies = bodiesMetAt(key).map((id) => BODIES.find((b) => b.id === id)?.name).filter(Boolean), page = pageAt(key);
    const msg = [bodies.length ? `새 외형이 열렸어요: ${bodies.join(', ')}` : '', page ? `잃어버린 페이지를 주웠어요: ${page.title}` : ''].filter(Boolean).join(' · ');
    if (msg) setTimeout(() => this.toast(msg + ' (아지트 기록 탭)'), 300);
  }

  /** Plays the opening story (after the first character pick, or again from 기록). */
  openStory(after) {
    this.storyOn = true;
    const first = markSeen(this.data.story, 'open'); this.save();
    playOpening(this.ui, this.storyCtx(), () => { this.storyOn = false; if (first) this.#storySeen('open'); after?.(); });
  }

  /** Plays one chapter part: intro when first entering a region's field, mid at section 3 (talk box), ending after the first region boss win, or a replay. */
  openChapter(region, part, cards = chapterCards(region, part), after, fresh = false) {
    if (!cards) { after?.(); return; }
    this.storyOn = true;
    const c = chapterOf(region), done = () => { this.storyOn = false; if (fresh) this.#storySeen(partKey(region, part)); if (part === 'ending' && !after) this.toast(`${c.title} 완료! 기록 탭에서 다시 볼 수 있어요`); after?.(); };
    if (part === 'mid') { playTalk(this.ui, this.storyCtx(), cards, done, { head: `${c.title} · 중간` }); return; }
    playCards(this.ui, this.storyCtx(), cards, done,
      { cutPrefix: `story/r${region}${part === 'intro' ? 'in' : 'end'}_`, head: `${c.title} · ${part === 'intro' ? '시작' : '끝'}`, end: part === 'intro' ? '눌러서 탐험 시작 ▸' : '눌러서 마을로 ▸' });
  }

  /** Called by the world when the student first reaches a field section in this run (chapter middle at 3). */
  onSection(region, sec) {
    if (sec !== 3) return;
    const cards = takeChapter(this.data.story, region, 'mid');
    if (!cards) return;
    this.save();
    this.openChapter(region, 'mid', cards, null, true);
  }

  /** After the daily goal is reached at the campfire: count 인연 for today's party, then one 모닥불 대화. */
  #afterGoal() {
    const D = this.data, day = this.dayNum();
    const party = D.party === false ? [] : todayParty(D.look.body, day).map((b) => b.id);
    const opened = addBondDay(D.story, party, day);
    const talk = takeCampfireTalk(D.story, day);
    this.save();
    const bondMsg = () => { for (const o of opened) this.toast(`${BONDS[o.id].name} 인연 이야기 ${o.act + 1}막이 열렸어요! 아지트 기록 탭에서 볼 수 있어요`); };
    if (talk) { this.storyOn = true; playTalk(this.ui, this.storyCtx(), talk.cards, () => { this.storyOn = false; bondMsg(); }, { head: '모닥불 대화' }); }
    else bondMsg();
  }

  /** Plays one 인연 act (from the 기록 tab). The first time through gives its reward (칭호, 장식 or 발밑 빛). */
  openBond(id, act) {
    const a = BONDS[id]?.acts[act];
    if (!a) return;
    this.storyOn = true;
    playCards(this.ui, this.storyCtx(), a.cards, () => {
      this.storyOn = false;
      if (markBondSeen(this.data.story, id, act)) { this.save(); if (a.reward) this.toast(`인연 보상: ${bondRewardText(a.reward)}`); }
      if (this.data.inHouse) this.renderHouse();
    }, { head: `${BONDS[id].name} 인연 · ${act + 1}막 ${a.title}`, end: '눌러서 닫기 ▸' });
  }

  /** True when a region guardian has come back to town (after its chapter ending). */
  guardianHere(id) { return guardianHere(id, this.data.story); }

  /** A guardian's data (name, sheet, scale, lines). */
  guardian(id) { return GUARDIANS[id]; }

  /** Talks with a guardian in town: one line a day in the talk box. */
  openGuardian(id) {
    const g = GUARDIANS[id]; if (!g) return;
    this.storyOn = true;
    playTalk(this.ui, this.storyCtx(), [{ who: g.name, face: g.face ?? g.sheet, text: guardianLine(id, this.dayNum()) }], () => { this.storyOn = false; this.world.popup = null; }, { head: g.title });
  }

  /** The glow colour under the student while they wear an agent whose 3막 they watched, or ''. */
  heroAura() { return bondRewards(this.data.story).auras[this.data.look.body] ?? ''; }

  /** Shows one 잃어버린 페이지. */
  openPage(id) {
    const p = LOST_PAGES.find((x) => x.id === id);
    if (!p) return;
    this.ui.modal(`<h2>${esc(p.title)} <small>잃어버린 페이지</small></h2><p class="page-text">${esc(p.text)}</p>
      <div class="row end"><button class="primary" data-act="close">닫기</button></div>`, { close: () => this.ui.closeModal() }, { cls: 'parch' });
  }

  /** The 나의 성장 card numbers (compares the student only with their own past). */
  growthNow() {
    const D = this.data, recentDays = [];
    for (let k = 6; k >= 1; k--) { const d = this.today(); d.setDate(d.getDate() - k); recentDays.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`); }
    return growthView(D.growth, { weekMin: D.weekMin ?? 0, todayMin: D.ledger.studiedToday, todayGoal: D.ledger.goalBonusGiven, recentDays });
  }

  #growthCard() {
    const g = this.growthNow(), max = Math.max(30, ...g.bars);
    const days = ['', '', '', '', '', '', '오늘'];
    const bars = g.bars.map((m, i) => `<div class="gbar"><i style="height:${Math.round((m / max) * 100)}%"></i><small>${days[i] || ''}</small><b>${m || ''}</b></div>`).join('');
    const diff = g.lastWeekMin || g.diff ? `<span class="${g.diff >= 0 ? 'ok' : 'wait'}">${g.diff >= 0 ? '+' : ''}${g.diff}분</span>` : '';
    return `<div class="growth"><h3>나의 성장 <small class="info">비교 상대는 지난주의 나뿐이야</small></h3>
      <div class="gstats"><div><b>${g.weekMin}분</b><small>이번 주 ${diff}</small></div><div><b>${g.lastWeekMin}분</b><small>지난주</small></div>
        <div><b>${g.goalDays}일</b><small>최근 7일 목표 달성</small></div><div><b>${g.bestWeekMin}분</b><small>내 최고 주</small></div></div>
      <div class="gbars">${bars}</div><p class="small">${esc(g.line)}</p></div>`;
  }

  /** Name of the worn 칭호 ('' when none). */
  titleName() { const a = this.#achs().find((x) => x.id === this.data.title && x.done); return a ? a.title : ''; }

  #achs() {
    const D = this.data;
    return [...achievements({ totalMinutes: D.ledger.totalBySubject.reduce((a, b) => a + b, 0), crafted: D.loadout.owned.length, expeditions: D.expeditions, weeklyBossWeek: D.progress.weeklyBossWeek,
      unlockedRegion: D.progress.unlockedRegion, caveCleared: Object.keys(D.caveCleared).length, trophies: D.trophies.length, attendanceTotal: D.attendance.total }),
      ...bondRewards(D.story).titles.map((t) => ({ id: t.id, name: `인연 · ${t.name}`, desc: t.desc, done: true, title: t.name }))];   // 인연 이야기 칭호
  }

  /** The hero picture: the Unity sheet's first idle frame when it is loaded, else the code-drawn one. */
  #heroUrl() {
    const sh = this.heroSheet();
    return sh ? frameUrl(sh, 'idle', 0) : Art.player(0).img.toDataURL();
  }

  /**
   * The sheet to draw the hero with for a look (default: the saved one). A hair colour that is not
   * loaded yet starts loading and the body's own colours are used until it arrives.
   */
  heroSheet(look = this.data.look) {
    const h = heroSheetOf(look);
    if (!sheets[h.key] && h.file) loadVariant(h.key, h.base, h.file);
    return sheets[h.key] ?? sheets[h.base] ?? sheets.hero_base ?? sheets.player ?? null;
  }

  /** The partner's sheet (drone or fairy), or null to use the code-drawn drone. */
  partnerSheet(look = this.data.look) {
    const pet = look === this.data.look ? this.activePet() : null;   // a hatched pet taken out of the nest walks instead
    return (pet && sheets[pet.sheet]) || sheets[partnerOf(look).sheet] || sheets.drone || sheets.word_pet || null;
  }

  /**
   * Character select: body, hair colour and partner. first = the one-time screen of a new save
   * (no close button; 시작하기 saves the look).
   */
  openLooks(first = false) {
    const D = this.data, draft = { ...D.look };
    if (first) this.storyOn = true;   // the opening theme plays from the first screen
    const pic = (sh) => (sh ? frameUrl(sh, 'idle', 0) : Art.player(0).img.toDataURL());
    const draw = () => {
      const b = bodyOf(draft), p = partnerOf(draft), h = heroSheetOf(draft);
      if (h.file && !sheets[h.key]) loadVariant(h.key, h.base, h.file).then((sh) => { if (sh && this.ui.open && this.lookDraw === draw) draw(); });
      const bodies = BODIES.filter((x) => sheets[x.sheet] || x.id === 'hero_m').map((x) => isBodyOpen(x.id, D.story) || x.id === D.look.body
        ? `<button class="lk-body ${x.id === draft.body ? 'on' : ''}" data-act="body" data-v="${x.id}">
        <img src="${pic(this.heroSheet({ body: x.id, hair: x.id === draft.body ? draft.hair : '' }))}" alt=""><small>${esc(x.name)}</small></button>`
        : `<button class="lk-body lock" disabled title="이야기에서 만나면 열려요"><img src="${pic(this.heroSheet({ body: x.id }))}" alt=""><small>${esc(meetLabel(MEET_AT[x.id] ?? ''))}에서 만나요</small></button>`).join('');
      const set = closetOf(draft.body), total = this.#totalMinutes(), on = worn(draft, total);
      const closet = set ? Object.entries(CLOTH_SLOTS).map(([slot, label]) => `<h4>${label} <small>${slot === 'top' ? '겉모습이 바뀌어요' : slot === 'bottom' ? '막기 확률 +%' : '이동 속도 +%'}</small></h4>
        <div class="lk-closet">${clothesFor(set, slot).map((c) => isUnlocked(c, total)
          ? `<button class="cl ${on[slot]?.id === c.id ? 'on' : ''}" data-act="cloth" data-slot="${slot}" data-v="${c.id}" title="${esc(c.name)}"><img src="assets/icons/clothes/${c.id}.png" alt=""><small>${esc(c.name)}</small>${slot === 'top' ? '' : `<em>${slot === 'bottom' ? `막기 +${c.block}%` : `속도 +${Math.round(c.speed * 100)}%`}</em>`}</button>`
          : `<button class="cl lock" disabled title="공부 ${c.unlock}분이면 열려요"><b>?</b><small>공부 ${c.unlock}분</small></button>`).join('')}</div>`).join('')
        + (() => { const n = nextUnlock(set, total); return n ? `<p class="dim small">다음 옷까지 공부 ${n.unlock - total}분 남았어요 (지금까지 ${total}분)</p>` : '<p class="dim small">옷을 모두 모았어요!</p>'; })()
        : '<p class="dim small">이 캐릭터는 옷이 정해져 있어요. 옷 갈아입기는 신입 (남)·신입 (여)에서 해요.</p>';
      const hairs = b.hair && !hairShows(draft) ? '<p class="dim small">머리색은 교복 블레이저를 입었을 때만 바꿀 수 있어요.</p>' : b.hair ? `<div class="lk-hair"><button class="sw none ${draft.hair ? '' : 'on'}" data-act="hair" data-v="" title="기본">기본</button>${HAIR_COLORS.map((c) =>
        `<button class="sw ${draft.hair === c.id ? 'on' : ''}" data-act="hair" data-v="${c.id}" style="--c:${c.hex}" title="${c.name}" aria-label="${c.name}"></button>`).join('')}</div>
        <small class="dim">${esc(draft.hair ? HAIR_COLORS.find((c) => c.id === draft.hair).name : '기본 색')}</small>`
        : '<p class="dim small">이 캐릭터는 머리색이 정해져 있어요. 머리색은 신입 (남)·신입 (여)에서 골라요.</p>';
      const partners = PARTNERS.filter((x) => sheets[x.sheet] || x.id === 'drone').map((x) => `<button class="lk-body ${x.id === draft.partner ? 'on' : ''}" data-act="partner" data-v="${x.id}">
        <img src="${sheets[x.sheet] ? pic(sheets[x.sheet]) : Art.drone().img.toDataURL()}" alt=""><small>${esc(x.name)}</small></button>`).join('');
      this.ui.modal(`<h2>${first ? '나의 캐릭터 만들기' : '외형 바꾸기'} <small>나중에 아지트 작업대에서 언제든 바꿀 수 있어요</small></h2>
        <div class="lk-wrap">
          <div class="lk-preview"><img class="hero" src="${pic(this.heroSheet(draft))}" alt="미리보기"><img class="pt" src="${sheets[p.sheet] ? pic(sheets[p.sheet]) : Art.drone().img.toDataURL()}" alt="">
            <b>${esc(b.name)}</b><small>${esc(b.desc)}</small></div>
          <div class="lk-opts">
            <h4>캐릭터</h4><div class="lk-grid">${bodies}</div>
            <h4>머리색</h4>${hairs}
            <h4>파트너 <small>${esc(p.desc)}</small></h4><div class="lk-grid two">${partners}</div>
            <h3 class="lk-sec">옷장</h3>${closet}
          </div>
        </div>
        <div class="row end">${first ? '' : '<button data-act="close">취소</button>'}<button class="primary" data-act="ok">${first ? '이 모습으로 시작하기' : '이 모습으로 바꾸기'}</button></div>`, {
        body: (el) => { draft.body = el.dataset.v; if (!bodyOf(draft).hair) draft.hair = ''; draft.top = draft.bottom = draft.shoe = ''; draw(); },
        cloth: (el) => { draft[el.dataset.slot] = el.dataset.v; draw(); },
        hair: (el) => { draft.hair = el.dataset.v; draw(); },
        partner: (el) => { draft.partner = el.dataset.v; draw(); },
        close: () => { this.lookDraw = null; this.ui.closeModal(); },
        ok: () => {
          D.look = fixLook({ ...draft, picked: true }); this.save(); this.lookDraw = null; this.ui.closeModal();
          if (first) this.openStory(() => this.toast(`${bodyOf(D.look).name} 캐릭터로 시작해요. 파트너 ${partnerOf(D.look).name}과 함께해요`));
          else this.toast('외형을 바꿨어요');
          if (this.data.inHouse) this.renderHouse();
        },
      }, { wide: true, cls: 'looks' });
      this.lookDraw = draw;
    };
    draw();
  }

  /** MMO-style equipment window: gear slots on both sides of the hero, stats below. */
  #equipWindow() {
    const D = this.data, lo = D.loadout, st = playerStats(lo, this.equipBonus(), this.balance);
    const gearSlot = (s) => {
      const it = findItem(lo.equipped[s]);
      return `<button class="eslot" data-act="eslot" data-v="${s}"><span class="slot tier-b-${['', 'rare', 'epic', 'legend'][it?.tier ?? 0] ?? ''}"><img src="${this.#iconUrl(it ? it.id : 'unknown')}" alt=""></span><small>${SLOT_NAMES[s]}</small><b>${esc(it ? it.name : '비어 있음')}</b></button>`;
    };
    const wornSlot = (k, label) => {
      const t = D.treasures[D.worn?.[k]];
      const icon = t ? this.#treasureInfo(t).icon : k === 'wing' ? 'wing:semi' : 'badge:semi';
      return `<button class="eslot ${t ? '' : 'empty'}" data-act="eslot" data-v="${k}"><span class="slot ${t ? 'tier-b-' + TIER_KEY[t.grade] : ''}"><img src="${this.#iconUrl(icon)}" alt=""></span><small>${label}</small><b>${esc(t ? t.name : '비어 있음')}</b></button>`;
    };
    const plus = (k, fmt = (v) => v) => (st.extra[k] ? ` <em class="plus">(+${fmt(st.extra[k])})</em>` : '');
    const row = (k, v) => `<tr><th>${k}</th><td>${v}</td></tr>`;
    const tn = this.titleName(), L = D.ledger;
    const mmss = (sec) => `${Math.floor(sec / 60)}분${sec % 60 ? ' ' + (sec % 60) + '초' : ''}`;
    return `<div class="equip parch-panel">
      <div class="eq-grid">
        <div class="eq-col">${gearSlot(0)}${gearSlot(1)}${gearSlot(2)}</div>
        <div class="eq-hero">
          <div class="eq-title">${tn ? `<img src="${this.#iconUrl('emblem')}" alt="">${esc(tn)}` : '<small>칭호 없음 · 트로피장에서 달아요</small>'}</div>
          <img class="hero" src="${this.#heroUrl()}" alt="내 캐릭터">
          <button class="chip small" data-act="looks">외형 바꾸기</button>
          <div class="eq-score">장비 점수 <b>${st.base.score.toFixed(2)}</b></div>
        </div>
        <div class="eq-col">${gearSlot(3)}${wornSlot('wing', '날개')}${wornSlot('charm', '보물')}</div>
      </div>
      <div class="eq-stats">
        <div><h4>기본 정보</h4><table>
          ${row('칭호', tn ? esc(tn) : '-')}${row('지역', esc(regionName(D.progress.unlockedRegion)))}
          ${row('누적 공부', formatMinutes(L.totalBySubject.reduce((a, b) => a + b, 0)) || '0분')}${row('탐험', D.expeditions + '회')}${row('출석', D.attendance.total + '일')}
        </table></div>
        <div><h4>전투 정보</h4><table>
          ${row('공격력', st.base.attack + plus('attack'))}${row('하트', st.base.hearts + plus('hearts'))}
          ${row('이동 속도', st.base.speed + plus('speed'))}${row('탐험 시간', mmss(st.base.seconds) + plus('seconds', (v) => v + '초'))}
          ${row('무기 종류', esc(weaponType(lo.equipped[Slot.Weapon]).name))}${row('공격 간격', st.base.cooldown + '초')}${row('사거리', '×' + st.base.reach)}
          ${row('곡괭이', st.base.pick + '등급')}${row('막기 확률', st.base.block + '%')}
        </table></div>
      </div>
      <p class="dim small">초록 숫자 = 날개·보물에서 더해진 힘. 시험의 동굴 보물을 날개·보물 칸에 장착하면 올라가요.</p>
    </div>`;
  }

  /** Picker card for one equipment slot (0..3 = main gear, 'wing' / 'charm' = cave treasures). */
  #slotPicker(v) {
    const D = this.data, lo = D.loadout, done = () => { this.save(); this.ui.closeModal(); this.renderHouse(); };
    let opts = [], title = '';
    if (v === 'wing' || v === 'charm') {
      title = v === 'wing' ? '날개' : '보물';
      opts = D.treasures.map((t, i) => ({ t, i })).filter((x) => wornSlotOf(x.t.type) === v)
        .map(({ t, i }) => ({ id: String(i), icon: this.#treasureInfo(t).icon, name: t.name, sub: t.desc, on: D.worn[v] === i }));
    } else {
      const s = +v; title = SLOT_NAMES[s];
      const ids = [...new Set([...STARTER.map((x) => x.id), ...lo.owned.map((g) => g.id)])].filter((id) => findItem(id).slot === s);
      opts = ids.map((id) => { const it = findItem(id); return { id, icon: id, name: it.name, sub: `${it.tier}등급 · ${it.desc}`, on: lo.equipped[s] === id }; });
    }
    const list = opts.length ? opts.map((o) => `<button class="pick ${o.on ? 'on' : ''}" data-act="pick" data-v="${esc(o.id)}"><img src="${this.#iconUrl(o.icon)}" alt=""><span><b>${esc(o.name)}</b>${o.on ? ' <span class="ok">장착 중</span>' : ''}<br><small>${esc(o.sub)}</small></span></button>`).join('')
      : `<p>아직 넣을 ${title}이(가) 없어요. ${v === 'wing' ? '국어' : '영어·수학'} 80점 이상이나 10점 상승으로 시험의 동굴에서 얻어요.</p>`;
    const off = (v === 'wing' || v === 'charm') && D.worn[v] >= 0 ? '<button class="close" data-act="off">빼기</button> ' : '';
    this.ui.modal(`<div class="ihead"><img src="${this.#iconUrl('emblem')}" alt=""><div><b>${title} 칸</b><br><small>장착할 것을 골라요</small></div></div><div class="picks">${list}</div>${off}<button class="close" data-act="close">닫기</button>`, {
      close: () => this.ui.closeModal(),
      off: () => { D.worn[v] = -1; this.toast(`${title} 칸을 비웠어요`); done(); },
      pick: (el) => {
        if (v === 'wing' || v === 'charm') { D.worn[v] = +el.dataset.v; this.toast(`${D.treasures[+el.dataset.v].name} 장착!`); }
        else if (equip(lo, el.dataset.v)) this.toast(`${findItem(el.dataset.v).name} 장착!`);
        done();
      },
    }, { cls: 'parch' });
  }

  #logTab() {
    const log = this.data.masterLog.map((s) => `<li>${esc(s)}</li>`).join('');
    const st = this.data.story;
    const chs = chapterList(st).map((c) => c.open ? `<button class="chip" data-act="chapter" data-v="${c.region}.${c.part}">▶ ${esc(c.label)}</button>` : `<button class="chip" disabled>🔒 ${esc(c.label)}</button>`).join('');
    const bonds = bondList(st).map((b) => `<div class="bond-row"><b>${esc(b.name)}</b> <small class="dim">${b.met ? `인연 ${b.bond}` : '아직 못 만났어요'}</small>
      ${b.acts.map((a, i) => a.open ? `<button class="chip ${a.seen ? '' : 'new'}" data-act="bond" data-v="${b.id}.${i}" title="${esc(bondRewardText(a.reward))}">${a.seen ? '▶' : '✨ 새'} ${i + 1}막 ${esc(a.title)}</button>` : `<button class="chip" disabled title="${esc(bondRewardText(a.reward))}">🔒 ${i + 1}막 ${a.written ? `· 인연 ${a.need}` : '· 준비 중'}</button>`).join('')}</div>`).join('');
    const rw = bondRewards(st), got = [...rw.titles.map((t) => `칭호 [${t.name}]`), ...rw.keepsakes.map((k) => `장식 「${k.name}」`)].join(' · ');
    const found = pagesFound(st).map((p) => p.id);
    const pages = LOST_PAGES.map((p) => found.includes(p.id) ? `<button class="chip" data-act="page" data-v="${p.id}">📜 ${esc(p.title)}</button>` : '<button class="chip" disabled>📜 ?</button>').join('');
    return `${this.#growthCard()}
      <h3>메인 이야기</h3><div class="row wrap"><button class="chip" data-act="story">▶ 오프닝</button>${chs}</div>
      <h3>인연 이야기 <small class="info">그 요원이 AI 동료로 함께한 날 목표를 채우면 인연 +1 (하루 한 번). 1막 칭호, 2막 아지트 장식, 3막 칭호 + 그 요원 외형일 때 발밑 빛</small></h3>${bonds}
      ${got ? `<p class="dim small">받은 인연 보상: ${esc(got)}</p>` : ''}
      <h3>잃어버린 페이지 <small class="info">${found.length} / ${LOST_PAGES.length}</small></h3><div class="row wrap">${pages}</div>
      <p class="dim small">처음 안내를 다시 보고 싶으면 <button class="chip" data-act="tutagain">튜토리얼 다시 보기</button></p>
      ${ONLINE && this.session ? `<p class="dim small">로그인: <b>${esc(this.data.profile?.cname ?? this.session.cname)}</b> (${esc(this.session.id)}) · 못 보낸 기록 ${this.data.outbox.length}개 <button class="chip" data-act="logout">로그아웃</button></p>` : ''}
      ${ONLINE && /^test/.test(this.session?.id ?? '') ? `<p class="dim small">테스트 계정: <button class="chip" data-act="testrestart">${this.restartSure ? '정말 처음부터? 한 번 더 누르기' : '게임을 처음부터 다시 (캐릭터 선택부터)'}</button></p>` : ''}
      <h3>마스터에게 보낸 기록 <small class="info">${ONLINE ? '타이머 기록은 선생님 화면(구글 시트)으로 가요' : '서버를 연결하면 이 내용이 선생님 화면(구글 시트)으로 가요'}</small></h3>
      ${log ? `<ul class="plain">${log}</ul>` : '<p class="dim">아직 보낸 기록이 없어요.</p>'}`;
  }

  get houseActions() {
    const D = this.data, L = D.ledger, b = this.balance, t = D.timer, r = () => this.renderHouse();
    const proof = (q, label) => {
      if (q.needsAccept) { this.#log(`${label} 인증 요청: ${q.title}`); this.toast('마스터에게 인증을 요청했어요'); return 1; }
      const g = Ledger.addQuest(L, b, questGauge(q, b)); this.#log(`${label} 확정: ${q.title}`); this.toast(`${label} 완료! 게이지 +${g}`); return 2;
    };
    return {
      logout: () => this.logout(),
      testrestart: () => { if (!this.restartSure) { this.restartSure = true; r(); setTimeout(() => { this.restartSure = false; }, 5000); return; } this.restartTestAccount(); },
      tutagain: () => { writeTutDone(this.data.owner ?? '', false); restartTutorial(this.data.tut ??= newTutorial()); tutorialEvent(this.data.tut, { type: 'enter' }); this.save(); this.tab = 0; this.guideKey = null; this.renderHouse(); this.toast('튜토리얼을 처음부터 다시 볼게요'); },
      leave: () => {
        if (t.state === 'rest') { t.state = 'idle'; t.restLeft = 0; this.#leaveHouse(); }
        else if (D.place === 'fire' && (t.state === 'running' || t.state === 'paused')) this.#confirmPopup(true);
        else if (t.state === 'check') this.#checkPopup();
        else this.#leaveHouse();
      },
      tab: (el) => { this.tab = +el.dataset.v; r(); },
      spot: (el) => { if (this.data.tut?.phase === 0) this.#tut({ type: 'spot', id: el.dataset.v }); this.tab = SPOT_TAB[el.dataset.v] ?? 0; if (el.dataset.v === 'pet') this.dexTab = 0; if (el.dataset.v === 'books') this.dexTab = 1; r(); },
      dex: (el) => { this.dexTab = +el.dataset.v; r(); },
      info: (el) => this.#infoCard(el.dataset.v),
      eslot: (el) => this.#slotPicker(el.dataset.v),
      looks: () => this.openLooks(false),
      story: () => this.openStory(),
      chapter: (el) => { const [rg, part] = el.dataset.v.split('.'); this.openChapter(+rg, part); },
      bond: (el) => { const [id, act] = el.dataset.v.split('.'); this.openBond(id, +act); },
      page: (el) => this.openPage(el.dataset.v),
      title: (el) => {
        const a = this.#achs().find((x) => x.id === el.dataset.v);
        if (!a?.done) { this.toast(`아직 잠겨 있어요: ${a?.desc ?? ''}`); return; }
        D.title = D.title === a.id ? '' : a.id; this.save();
        this.toast(D.title ? `칭호 [${a.title}]을(를) 달았어요` : '칭호를 뗐어요'); r();
      },
      tools: () => this.#openTools(),
      gminus: () => { this.goalDraft = clampGoal(this.goalDraft - b.goalStep, b); r(); },
      gplus: () => { this.goalDraft = clampGoal(this.goalDraft + b.goalStep, b); r(); },
      goal: () => {
        const was = L.goalMinutes;
        if (Ledger.changeGoal(L, this.goalDraft, b)) { this.goalEdit = false; this.toast(was && L.goalMinutes < was ? `오늘 목표를 ${L.goalMinutes}분으로 줄였어요. 괜찮아, 끝까지 채우는 게 더 중요해!` : `오늘 목표 ${L.goalMinutes}분! 지키면 보너스 게이지 +${b.goalBonusGauge}`); this.save(); }
        else this.toast(L.goalBonusGiven ? '오늘 목표는 이미 달성했어요. 늘리기만 할 수 있어요' : `오늘 이미 ${L.studiedToday}분 했으니 ${Ledger.lowestGoal(L, b)}분보다 적게는 못 줄여요`);
        r();
      },
      tsubj: (el) => { if (t.subject !== +el.dataset.v) t.topic = ''; t.subject = +el.dataset.v; r(); },
      gofire: (el) => {   // a timer homework: preset its subject and minutes and sit down at the campfire
        const [subj, left] = el.dataset.v.split('.').map(Number);
        if (t.state === 'idle') { t.subject = subj; t.minutes = b.timerChoices.find((m) => m >= left) ?? b.timerChoices[b.timerChoices.length - 1]; }
        this.save(); this.enterFocus(); this.toast(`${subjectName(subj)} 타이머를 맞춰 뒀어. 시작을 눌러!`);
      },
      tmin: (el) => { this.#keepTopic(); t.minutes = +el.dataset.v; r(); },
      ttopic: (el) => { t.topic = t.topic === el.dataset.v ? '' : el.dataset.v; r(); },
      start: () => { this.#keepTopic(); this.restOffer = false; this.#startTimer(); },
      rest: (el) => { t.state = 'rest'; t.restTotal = +el.dataset.v * 60; t.restLeft = t.restTotal; t.lastTick = Date.now(); this.restOffer = false; this.save(); r(); },
      norest: () => { this.restOffer = false; r(); },
      restend: () => { t.state = 'idle'; t.restLeft = 0; this.save(); r(); },
      pause: () => this.#pauseTimer(),
      resume: () => this.#resumeTimer(),
      quit: () => this.#confirmPopup(false),
      sound: () => { this.audio.enabled = !this.audio.enabled; if (this.audio.enabled && t.state === 'running') this.audio.play(); r(); },
      qproof: (el) => { const i = +el.dataset.v, q = this.quests[i]; D.questState[i] = proof(q, '퀘스트'); this.save(); r(); if (D.questState[i] === 1) this.#sendProof(q, '숙제', () => { D.questState[i] = 0; }); },
      sproof: (el) => { const s = D.selfQuests[+el.dataset.v]; s.state = proof(s, '셀프 퀘스트'); this.save(); r(); if (s.state === 1) this.#sendProof(s, '스스로', () => { s.state = 0; }); },
      ssubj: (el) => { this.selfSubject = +el.dataset.v; r(); },
      skind: (el) => { this.selfKind = +el.dataset.v; r(); },
      show: (el) => { this.selfHow = el.dataset.v; r(); },
      smin: (el) => { this.selfMin = +el.dataset.v; r(); },
      sadd: () => {
        const q = newSelfQuest(this.selfSubject, this.selfKind, this.selfHow, this.selfMin, L.todayBySubject);
        if (D.selfQuests.some((s) => s.title === q.title)) this.toast('이미 같은 셀프 퀘스트가 있어요');
        else { D.selfQuests.push(q); this.selfOpen = false; this.#log('셀프 퀘스트 추가: ' + q.title); this.toast('셀프 퀘스트 추가: ' + q.title); this.save(); }
        r();
      },
      sopen: () => { this.selfOpen = true; r(); },
      sclose: () => { this.selfOpen = false; r(); },
      sdel: (el) => {
        const i = +el.dataset.v, q = D.selfQuests[i];
        if (!q || q.state !== 0) return;
        if (this.delAsk !== i) { this.delAsk = i; this.toast('한 번 더 누르면 삭제돼요'); el.textContent = '정말 삭제'; return; }
        this.delAsk = null; D.selfQuests.splice(i, 1); this.#log('셀프 퀘스트 삭제: ' + q.title); this.toast('삭제했어요'); this.save(); r();
      },
      goaledit: (el) => { this.goalEdit = true; this.goalDraft = el?.dataset.v === 'down' ? Math.max(Ledger.lowestGoal(L, b), L.goalMinutes - b.goalStep) : Math.min(b.goalMax, L.goalMinutes + b.goalStep); r(); },
      goalcancel: () => { this.goalEdit = false; r(); },
      btype: (el) => { this.benchType = el.dataset.v; r(); },
      craft: (el) => {
        const rec = RECIPES[+el.dataset.v];
        const g = craft(D.loadout, rec, L.totalBySubject.slice(), this.todayStr());
        if (g) { this.toast(`${rec.output.name} 완성! "${g.engraving}"`); this.save(); }
        r();
      },
    };
  }

  // ---------- test tools ----------

  /** Stand-in for the teacher's admin page: enter 국영수 scores, then certify. */
  #examTool() {
    const D = this.data, last = D.exams.at(-1);
    const nameIdx = Math.min(EXAM_NAMES.length - 1, D.exams.length % EXAM_NAMES.length);
    this.ui.modal(`<h2>시험 점수 넣기 <small>나중에는 선생님 관리 화면에서 해요</small></h2>
      <div class="chips">${EXAM_NAMES.map((n, i) => `<label class="chip"><input type="radio" name="ex" value="${i}" ${i === nameIdx ? 'checked' : ''}> ${n}</label>`).join('')}</div>
      <div class="row">${['국어', '영어', '수학'].map((n, i) => `<label>${n} <input id="sc${i}" type="number" min="0" max="100" value="${last ? last.scores[i] : 75}" style="width:4.5rem"></label>`).join(' ')}</div>
      <p class="dim small">${last ? `지난 시험: ${esc(last.name)} ${last.scores.join(' / ')} ${last.certifiedDay >= 0 ? '(인증됨)' : '(인증 대기)'}` : '처음 넣는 시험이에요. 준레어 던전은 두 번째 시험부터 열려요.'}</p>
      <div class="row end"><button data-act="back">취소</button><button data-act="save">점수만 넣기</button><button class="primary" data-act="cert">넣고 바로 인증</button>
      ${last && last.certifiedDay < 0 ? '<button class="primary" data-act="certLast">지난 점수 인증</button>' : ''}</div>`, {
      back: () => this.#openTools(),
      save: () => this.#addExam(false),
      cert: () => this.#addExam(true),
      certLast: () => { certify(last, this.dayNum()); this.#log(`선생님이 ${last.name} 점수를 인증했어요`); this.toast('인증 완료! 시험의 동굴이 열렸어요'); this.save(); this.renderHouse(); this.ui.closeModal(); },
    }, { wide: true });
  }

  #addExam(cert) {
    const D = this.data, idx = +(document.querySelector('input[name=ex]:checked')?.value ?? 0);
    const scores = [0, 1, 2].map((i) => +(document.getElementById('sc' + i)?.value ?? 0));
    const e = newExam(`${this.todayStr()}-${D.exams.length}`, EXAM_NAMES[idx], scores);
    if (cert) certify(e, this.dayNum());
    D.exams.push(e);
    this.#log(`${e.name} 점수 입력: 국어 ${e.scores[0]} · 영어 ${e.scores[1]} · 수학 ${e.scores[2]}${cert ? ' · 선생님 인증' : ' · 인증 대기'}`);
    this.toast(cert ? '인증 완료! 마을 왼쪽 위 시험의 동굴이 열렸어요' : '점수를 넣었어요. 인증하면 동굴이 열려요');
    this.save(); this.renderHouse(); this.ui.closeModal();
  }

  #openTools() {
    const D = this.data, b = this.balance;
    const waiting = D.questState.filter((s) => s === 1).length + D.selfQuests.filter((s) => s.state === 1).length;
    const redraw = () => { this.save(); this.renderHouse(); this.#openTools(); };
    this.ui.modal(`<h2>테스트 도구 <small>선생님 확인용</small></h2><div class="col">
      <button class="chip ${this.testSpeed ? 'on' : ''}" data-act="speed">${this.testSpeed ? '배속 켜짐 (1초 = 1분)' : '타이머 배속 (1초 = 1분)'}</button>
      <button class="chip" data-act="gauge">게이지 +100</button>
      <button class="chip" data-act="accept" ${waiting ? '' : 'disabled'}>기다리는 인증 모두 수락 (${waiting}개)</button>
      <button class="chip" data-act="mats">재료 세트 받기</button>
      <button class="chip" data-act="egg">펫 알 받기 · 둥지 알 바로 부화 가능</button>
      <button class="chip" data-act="day">다음 날로 넘기기</button>
      <button class="chip" data-act="exam">선생님: 시험 점수 넣기 · 인증</button>
      <button class="chip" data-act="wipe">저장 지우고 처음부터</button></div>
      <div class="row end"><button class="primary" data-act="close">닫기</button></div>`, {
      speed: () => { this.testSpeed = !this.testSpeed; redraw(); },
      gauge: () => { D.ledger.gauge = Math.min(b.gaugeCap, D.ledger.gauge + 100); redraw(); },
      accept: () => {
        let g = 0;
        D.questState.forEach((s, i) => { if (s === 1) { D.questState[i] = 2; g += Ledger.addQuest(D.ledger, b, questGauge(this.quests[i], b)); } });
        D.selfQuests.forEach((s) => { if (s.state === 1) { s.state = 2; g += Ledger.addQuest(D.ledger, b, questGauge(s, b)); } });
        this.toast(`마스터가 수락했어요! 게이지 +${g}`); redraw();
      },
      mats: () => { [['copper', 20], ['gel', 10], ['clay', 10], ['iron', 10], ['boss_essence', 4]].forEach(([id, n]) => addMat(D.loadout, id, n)); this.toast('재료 세트를 받았어요'); redraw(); },
      egg: () => {
        const n = D.treasures.filter((x) => x.type === 'egg').length, tiers = [['레어', '단어 펫 알'], ['에픽', '반짝이는 회화 펫 알'], ['레전드', '전설의 원어민 펫 알']][n % 3];
        D.treasures.push({ id: `test_egg_${n}`, type: 'egg', name: tiers[1], grade: tiers[0], score: 90, exam: '테스트' });
        D.nest ??= {}; for (const k of Object.keys(D.nest)) if (!D.nest[k].hatched) D.nest[k].start = -9999;
        this.toast('펫 알을 받았어요. 둥지에 있는 알은 바로 부화할 수 있어요'); redraw();
      },
      exam: () => this.#examTool(),
      day: () => { D.dayOffset++; this.#rollDays(); this.goalDraft = 90; this.toast('다음 날이에요. 남은 게이지는 그대로 이월됐어요.'); redraw(); },
      wipe: () => { localStorage.removeItem(SAVE_KEY); this.audio.stop(); this.data = freshSave(); this.#rollDays(); this.ui.closeModal(); this.world.enterTown(true); this.#showHouse(false); this.toast('처음부터 다시 시작해요'); },
      close: () => this.ui.closeModal(),
    });
  }
}

function rewardText(boss) { return boss.rewards.map(([id, n]) => `${materialName(id)} ${n}`).join(', '); }
