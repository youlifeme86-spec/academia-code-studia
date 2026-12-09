// The walkable world (2026-12-01, user's sketch + genre reference):
//   Town  : cozy, no combat. House = study room, lab + master NPC, north road = dungeon menu, east road = field.
//   Field : forest path walked upward in 7 sections. Monsters (passive until provoked), rocks, chests,
//           traveller quests, bonus altars at 3 and 6, level-up perk picks, boss gate at the top.
//   Boss  : boss hall (from the field gate or the north road).
// Controls: left joystick + right action button (multi-touch), or WASD/arrows + Space/F/E, or click a target.
import { Rng } from '../core/rng.js';
import { crystalRgb, crystalId, subjectName, SUBJECT_COUNT } from '../core/subjects.js';
import { T, breakable, isChest, hitsNeeded, generateTown, generateField, generateBossRoom, Town, BossRoom, sectionOf, TopBody, rollChest } from '../core/maps.js';
import { MonsterKind, monsterStats } from '../core/monsters.js';
import { newPerks, addXp, offerPerks, applyPerk, perkName, xpToNext, Perk } from '../core/perks.js';
import { QuestBook, makeFieldQuest } from '../core/fieldQuests.js';
import { findItem, materialName, gearScore, Slot } from '../core/gear.js';
import { playerStats } from '../core/stats.js';
import { weaponType, weaponTypeOf } from '../core/weapons.js';
import { canFightRegionBoss, regionName } from '../core/progress.js';
import { BELLOC_TINT, RIPPLA_TINT } from '../core/chapters.js';
import { dominantSubjectToday } from '../core/ledger.js';
import { bossForRegion } from '../core/bosses.js';
import { tipFor, TIP_NPCS } from '../core/town.js';
import { todayParty } from '../core/looks.js';
import * as Art from './art.js';
import { sheets, frameRect, images } from './sprites.js';

import { esc } from './ui.js';

/** Unity sheets are drawn this many times their Unity size (a SPUM unit is ~0.7 of a map cell). A sheet's JSON may set its own "scale". */
const SHEET_SCALE = 1.9;
/** sheets.json names drawn for each monster kind / boss kind (missing sheets fall back to code art). */
const MONSTER_SHEET = { [MonsterKind.Slime]: 'noise_slime', [MonsterKind.Bat]: 'sleepy_bat', [MonsterKind.Mushroom]: 'procrastination_mushroom', [MonsterKind.Bee]: 'alert_bee', [MonsterKind.Golem]: 'exam_golem' };
const BOSS_SHEET = { 0: 'phone_king', 1: 'gate_warden', 2: 'chronos_wall', 3: 'exam_golem' };
/** Bosses that reuse another sheet until their own art exists: drawn bigger and tinted (3 = 톱니 기사 벨로크, rusted golem). */
const BOSS_TINT = { 3: { scale: 2.1, filter: BELLOC_TINT }, 4: { scale: 2.5, filter: RIPPLA_TINT, mirror: true } };   // 4 = 리플라: the student's own look, in water

/** CSS filter turning a sheet drawn at baseHue (degrees) into the hue of rgb (0xRRGGBB). */
function hueShift(rgb, baseHue) {
  const r = (rgb >> 16 & 255) / 255, g = (rgb >> 8 & 255) / 255, b = (rgb & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < 0.05) return 'saturate(0.2)';
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return `hue-rotate(${Math.round(h - baseHue)}deg)`;
}

const VILLAGER_LINES = [
  '오늘도 공부하러 왔구나! 마을 가운데 모닥불 앞에서 타이머를 돌리면 포커스 게이지가 차.',
  '게이지가 30 넘으면 오른쪽 길 원판에서 숲길 탐험을 떠날 수 있어.',
  '숲에서 모은 재료로 아지트 작업대에서 장비를 만들면, 만든 장비에 공부 시간이 새겨진대.',
  '위쪽 길로 가면 주간 보스가 기다리고 있어. 보스 정수를 주거든!',
];
const hex = (rgb) => '#' + rgb.toString(16).padStart(6, '0');

/** The town, the forest field and the boss hall, drawn on a canvas. */
export class World {
  /** @param app the AcademiaApp (save data, balance, ui, panels) */
  constructor(app, canvas, hudRoot) {
    this.app = app; this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.hud = hudRoot;
    this.mode = 'town'; this.map = null; this.popup = null; this.visible = true;
    this.cam = { x: 0, y: 0 }; this.ts = 32; this.animT = 0;
    this.keys = new Set(); this.stick = { x: 0, y: 0 }; this.attackHeld = false; this.attackTap = false;
    this.pointer = null; this.touchMode = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    this.monsters = []; this.shots = []; this.floaters = []; this.spotViews = [];
    this.perks = newPerks(); this.questBook = new QuestBook();
    this.runLoot = new Map(); this.lootOrder = [];
    this.faceX = 1; this.faceY = 0; this.kx = 0; this.ky = 0; this.slashT = 0; this.slashAng = 0;
    this.hits = new Map(); this.crackCell = null; this.nearGate = '';
    this.attackCd = 0; this.invuln = 0; this.timeLeft = 0; this.bossOrbCd = 0; this.pendingLevelUps = 0;
    this.rng = new Rng(1);
    this.#bindInput();
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  get b() { return this.app.balance; }
  get data() { return this.app.data; }
  get inRun() { return this.mode !== 'town'; }
  /** True while walking in town. */
  get inTown() { return this.mode === 'town'; }
  /** Gear + worn cave treasures (see core/stats.js). */
  get stats() { return playerStats(this.data.loadout, this.app.equipBonus(), this.b).total; }
  get damage() { return this.stats.attack + this.perks.attackBonus; }

  /** Shows or hides the world (hidden inside the house). */
  setVisible(v) { this.visible = v; this.canvas.hidden = !v; this.hud.hidden = !v; if (!v) this.#releaseInput(); }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = window.innerWidth, h = window.innerHeight;
    this.cssW = w; this.cssH = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    const rows = this.mode === 'boss' ? 15 : 13;
    this.ts = Math.max(18, Math.min(h / rows, w / 11));
  }

  // ---------- entering places ----------

  /** Loads the town. where: true or 'house' = at the 아지트 door, 'campfire' = beside the fire, false = at the east road. */
  enterTown(where) {
    this.mode = 'town'; this.boss = null; this.style = 0;
    this.#setMap(generateTown());
    const fromHouse = where === true || where === 'house', fire = where === 'campfire';
    const at = this.map.findSpot(fire ? 'campfire' : fromHouse ? 'house' : 'gate_east');
    this.player = fire ? new TopBody(at.x + 1.5, at.y + 0.5, 0.32) : new TopBody(at.x + (fromHouse ? 0.5 : -1.5), at.y + 0.5 - (fromHouse ? 0.3 : 0), 0.32);
    this.maxHearts = this.hearts = this.stats.hearts; this.speedNow = this.stats.speed;
    this.perks = newPerks(); this.popup = null; this.nearGate = fromHouse || fire ? '' : 'gate_east';
    this.resize(); this.#snapCamera(); this.app.ui.closeModal();
  }

  /** Starts a field run (gauge already paid). */
  startField(region) {
    const b = this.b, d = this.data;
    this.region = region; this.mode = 'field'; this.boss = null;
    this.sections = Math.max(1, b.fieldSections); this.bestSection = 1;
    this.dominant = dominantSubjectToday(d.ledger);
    const today = this.app.today();
    this.rng = new Rng(this.app.dayOfYear() * 31 + d.expeditions);
    const daySeed = this.app.dayOfYear() + today.getFullYear() * 400;
    const map = generateField(region, this.sections, this.app.week(), daySeed, this.dominant, b.slimesBase);
    map.apply(d.dungeonBroken);
    this.style = region >= 4 ? 4 : region >= 3 ? 3 : region >= 2 ? 1 : 0;
    const rb = bossForRegion(region);
    this.gateIsBoss = !!rb && region === d.progress.unlockedRegion && canFightRegionBoss(d.progress, gearScore(d.loadout, b));
    this.#setMap(map);
    this.player = new TopBody(map.spawnX + 0.5, map.spawnY + 0.5, 0.32);
    for (const [x, y, kind] of map.spawns) this.#spawn(x + 0.5, y + 0.5, sectionOf(y, this.sections), false, kind);
    this.#startRunState(this.stats.seconds);
    this.resize(); this.#snapCamera();
    this.#float(this.player.x, this.player.y + 1.8, `${region}지역 ${regionName(region)} · 위로 올라가요!`, '#b3ffb3');
    this.#float(this.player.x, this.player.y + 2.6, `오늘의 결정: ${subjectName(this.dominant)} 색이 더 많이 나와요`, '#ffe066');
  }

  /** Starts a boss fight from the north road (gauge already paid). */
  startBoss(boss, region) {
    this.region = region; this.dominant = dominantSubjectToday(this.data.ledger);
    this.rng = new Rng(this.app.dayOfYear() * 37 + this.data.expeditions);
    this.#startRunState(this.b.bossSeconds);
    this.#enterBossRoom(boss);
  }

  #startRunState(seconds) {
    this.perks = newPerks(); this.questBook = new QuestBook(); this.pendingLevelUps = 0;
    this.maxHearts = this.stats.hearts; this.hearts = this.maxHearts; this.speedNow = this.stats.speed;
    this.invuln = 0; this.timeLeft = seconds; this.attackCd = 0;
    this.runLoot.clear(); this.lootOrder = []; this.floaters = []; this.keys.clear();
    this.checkpoint = null; this.revived = false; this.banked = null; this.#makeParty();
    this.finalLoot = null; this.bossWon = false; this.buffShown = false; this.popup = null;
  }

  /** Monster/boss HP multiplier: tougher when the two AI companions come along. */
  #hpMul() { return this.data.party !== false ? this.b.partyHpMul : 1; }

  #enterBossRoom(boss) {
    boss = { ...boss, hp: Math.round(boss.hp * this.#hpMul()) };
    this.mode = 'boss'; this.boss = boss; this.style = 2;
    this.#setMap(generateBossRoom(this.region));
    this.player = new TopBody(this.map.spawnX + 0.5, this.map.spawnY + 0.5, 0.32);
    this.bossBody = new TopBody(BossRoom.W - 6, BossRoom.H / 2, 1.05);
    this.bossHp = boss.hp; this.bossState = 0; this.bossT = 1.5; this.hop = 0; this.bossFlash = 0; this.bossOrbCd = 0; this.tele = null;
    this.resize(); this.#snapCamera();
    this.#float(BossRoom.W / 2, BossRoom.H / 2 + 3, boss.name + ' 등장!', '#ff7373');
  }

  #setMap(map) {
    this.map = map; this.monsters = []; this.shots = []; this.hits.clear(); this.crackCell = null;
    this.spotViews = map.spots.map((spot) => ({ spot, used: false }));
    // pre-render the ground at 16 px per cell
    const cv = document.createElement('canvas'); cv.width = map.W * 16; cv.height = map.H * 16;
    const g = cv.getContext('2d');
    for (let x = 0; x < map.W; x++) for (let y = 0; y < map.H; y++) this.#paintCell(g, x, y);
    this.mapCanvas = cv;
    // minimap pixels (1 px per cell)
    const mc = document.createElement('canvas'); mc.width = map.W; mc.height = map.H;
    this.miniCanvas = mc; const mg = mc.getContext('2d');
    for (let x = 0; x < map.W; x++) for (let y = 0; y < map.H; y++) { mg.fillStyle = this.#miniColor(map.get(x, y)); mg.fillRect(x, map.H - 1 - y, 1, 1); }
  }

  #paintCell(g, x, y) {
    const t = this.map.get(x, y);
    const subj = t === T.Crystal ? crystalRgb(this.map.crystalAt(x, y)) : 0;
    const gate = t === T.Stairs && this.gateIsBoss && this.mode === 'field';
    Art.paintCell(g, x * 16, (this.map.H - 1 - y) * 16, t, subj, this.style, gate, (x * 7 + y * 13) % 6);
  }

  #miniColor(t) {
    if (t === T.Tree) return '#245a30'; if (t === T.Water) return '#5db3b0'; if (t === T.Path) return '#c9a46a';
    if (t === T.Stairs) return '#ffe07a'; return breakable(t) ? '#9aa0ae' : '#76b04e';
  }

  #spawn(x, y, section, aggro, kind = MonsterKind.Slime) {
    const subject = this.rng.int(0, SUBJECT_COUNT), st0 = monsterStats(kind, section), st = { ...st0, hp: Math.round(st0.hp * this.#hpMul()) };
    this.monsters.push({ b: new TopBody(x, y, kind === MonsterKind.Golem ? 0.5 : 0.35), subject, rgb: crystalRgb(subject), kind, st,
      hp: st.hp, maxHp: st.hp, aggro, state: 0, moveT: this.rng.next(), stateT: 1 + this.rng.next(), hurtT: 0, orbCd: 0,
      kx: 0, ky: 0, dx: 0, dy: 0, tx: 0, ty: 0, lift: 0, alt: false });
  }

  // ---------- frame update ----------

  /** Advances the world by dt seconds and draws it. */
  frame(dt) {
    if (!this.map || !this.visible) return;
    dt = Math.min(dt, 1 / 30);
    this.animT += dt;
    if (!this.popup && !this.app.ui.open) this.#update(dt);
    this.#render(dt);
    this.#hudUpdate();
  }

  #update(dt) {
    const b = this.b, p = this.player;
    this.invuln -= dt; this.attackCd -= dt; this.slashT -= dt;
    if (this.inRun) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) { this.#finish(this.mode === 'boss' ? '시간이 다 됐어요. 다음에 다시 도전해요' : '탐험 시간이 끝났어요', this.mode === 'boss'); return; }
    }
    let mx = this.stick.x, my = this.stick.y;
    const k = this.keys;
    if (k.has('a') || k.has('arrowleft')) mx -= 1;
    if (k.has('d') || k.has('arrowright')) mx += 1;
    if (k.has('w') || k.has('arrowup')) my += 1;
    if (k.has('s') || k.has('arrowdown')) my -= 1;
    const len = Math.hypot(mx, my); if (len > 1) { mx /= len; my /= len; }
    this.moving = len > 0.2;
    if (this.moving) { const l = Math.hypot(mx, my); this.faceX = mx / l; this.faceY = my / l; }
    const speed = this.speedNow * this.perks.speedMul;
    p.move((mx * speed + this.kx) * dt, (my * speed + this.ky) * dt, this.map);
    this.kx *= 0.85; this.ky *= 0.85;

    const act = this.attackHeld || this.attackTap || k.has('f') || k.has('j') || k.has(' ');
    this.attackTap = false;
    if (act && this.attackCd <= 0) { this.attackCd = this.stats.cooldown; if (!this.#tryInteract() && this.inRun) this.#attack(); }
    if (this.pointer && this.attackCd <= 0 && this.inRun) { this.#actAtPointer(); this.attackCd = this.stats.cooldown; }
    if (this.popup) return;

    if (this.mode === 'town') { this.#townProximity(); return; }
    if (this.mode === 'field') {
      const sec = sectionOf(Math.floor(p.y), this.sections);
      if (sec > this.bestSection) { this.bestSection = sec; this.#float(p.x, p.y + 1.8, `${sec} / ${this.sections} 구간`, '#b3f2ff'); this.app.onSection?.(this.region, sec); }
      if (Math.floor(p.x) === this.map.gateX && Math.floor(p.y) === this.map.gateY) {
        if (this.gateIsBoss) {
          this.hearts = Math.min(this.maxHearts, this.hearts + 2);
          this.timeLeft = Math.max(this.timeLeft, b.bossSeconds);
          this.#enterBossRoom(bossForRegion(this.region));
          this.#float(this.player.x, this.player.y + 2, '보스 문 앞에서 하트 +2', '#ff99b3');
          return;
        }
        this.#finish('숲길 끝까지 탐험 완료!', false); return;
      }
    }
    if (this.inRun) this.#updateParty(dt);
    if (this.#updateMonsters(dt)) return;
    if (this.#updateOrbs(dt)) return;
    if (this.mode === 'boss') this.#updateBoss(dt);
  }

  // ---------- town and talking ----------

  #nearestSpot(range) {
    let best = null, bd = range;
    for (const v of this.spotViews) {
      if (v.spot.id === 'campfire' && this.mode !== 'town') continue;
      if (v.spot.guard && !this.app.guardianHere(v.spot.id)) continue;
      const d = this.player.dist(v.spot.x + 0.5, v.spot.y + 0.5);
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }

  /** The spot the player could talk to or use right now (id), or ''. */
  nearSpotId() { return this.#nearestSpot(1.6)?.spot.id ?? ''; }

  /** Tiles from the player to a town spot (Infinity when that spot is not on this map). */
  spotDistance(id) {
    const v = this.spotViews.find((x) => x.spot.id === id);
    return v ? this.player.dist(v.spot.x + 0.5, v.spot.y + 0.5) : Infinity;
  }

  /** Tutorial way-finding: a bouncing marker over the target and an arrow beside the player pointing to it. */
  #drawGuide() {
    const id = this.guideTarget, v = id && this.mode === 'town' && this.spotViews.find((x) => x.spot.id === id);
    if (!v) return;
    const ctx = this.ctx, s = v.spot, p = this.player, t = this.animT;
    const hgt = s.id === 'house' ? 5.6 : s.id === 'lab' ? 6.2 : s.id === 'nest' ? 3.4 : 1.4;
    // marker: a yellow down-pointing triangle bobbing above the place's name
    const [mx, my0] = this.#toScreen(s.x + 0.5, s.y + hgt + 1.0), my = my0 + Math.sin(t * 5) * this.ts * 0.15, k = Math.max(10, this.ts * 0.42);
    ctx.save();
    ctx.fillStyle = '#ffd84a'; ctx.strokeStyle = 'rgba(20,16,0,0.85)'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(mx - k, my - k); ctx.lineTo(mx + k, my - k); ctx.lineTo(mx, my + k * 0.6); ctx.closePath(); ctx.stroke(); ctx.fill();
    // arrow around the player (hidden once close)
    const dx = s.x + 0.5 - p.x, dy = s.y + 0.5 - p.y, d = Math.hypot(dx, dy);
    if (d > 2.5) {
      const a = Math.atan2(-dy, dx), [px, py] = this.#toScreen(p.x, p.y + 0.5), r = this.ts * (1.6 + 0.15 * Math.sin(t * 6)), L = Math.max(22, this.ts * 0.85);
      ctx.translate(px + Math.cos(a) * r, py + Math.sin(a) * r); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(L * 0.6, 0); ctx.lineTo(-L * 0.4, -L * 0.45); ctx.lineTo(-L * 0.15, 0); ctx.lineTo(-L * 0.4, L * 0.45); ctx.closePath();
      ctx.stroke(); ctx.fill();
    }
    ctx.restore();
  }

  /** Label for the action button: 공격, 말하기, 들어가기, ... ('' when nothing to do). */
  actionLabel() {
    const v = this.#nearestSpot(1.6);
    if (!v) return this.inRun ? '공격' : '';
    switch (v.spot.id) {
      case 'house': case 'lab': case 'cave': return '들어가기';
      case 'gate_east': return '출발';
      case 'gate_north': return '던전 길';
      case 'campfire': return '공부하기';
      case 'board': return '랭킹 보기';
      case 'nest': return '펫 둥지';
      case 'save': return '저장하기';
      default: if (v.spot.id.startsWith('save_')) return v.used ? '' : '저장하기'; return v.spot.id.startsWith('altar') ? (v.used ? '공격' : '기도') : '말하기';
    }
  }

  #tryInteract() {
    const v = this.#nearestSpot(1.6);
    if (!v) return false;
    const s = v.spot, d = this.data;
    switch (s.id) {
      case 'house': this.app.enterHouse(); return true;
      case 'lab': this.app.labTab = -1; this.#open('lab'); return true;
      case 'cave': this.#open('cave'); return true;
      case 'gate_north': this.#open('road'); return true;
      case 'gate_east': this.#open('start'); return true;
      case 'campfire': this.app.enterFocus(); return true;
      case 'villager': this.#talk(v, VILLAGER_LINES[Math.floor(this.animT * 7) % VILLAGER_LINES.length]); return true;
      case 'npc_lua': case 'npc_toby': this.popup = 'npc'; this.#releaseInput(); this.app.openNpc(s.id); return true;
      case 'board': this.app.openBoard(); return true;
      case 'guard_warden': case 'guard_chronos': this.popup = 'npc'; this.#releaseInput(); this.app.openGuardian(s.id); return true;
      case 'nest': this.app.openNest(); return true;
      case 'save': this.app.save(); this.app.toast('저장했어요! 이 브라우저에 오늘까지의 기록이 안전하게 남아요'); this.#float(s.x + 0.5, s.y + 2.2, '저장 완료', '#7dffb0'); return true;
      default: break;
    }
    if (s.id.startsWith('save_')) { if (v.used) return false; this.#useWaystone(v); return true; }
    if (s.id.startsWith('altar')) { if (v.used) return false; this.talkingTo = v; this.#open('altar'); return true; }
    if (s.npc) {
      this.talkingTo = v;
      const have = this.questBook.for(s.id);
      if (!have) { this.offered = makeFieldQuest(s.id, s.label, parseInt(s.id.slice(4), 10), this.region); this.#open('quest'); }
      else this.#talk(v, have.state === 2 ? '고마워요! 덕분에 살았어요.' : `${have.text}  (${have.have}/${have.need})`);
      return true;
    }
    return false;
  }

  // ---------- AI party (until real friends join: two agents explore with the student) ----------

  /** Picks today's two AI companions (agents other than the student's own body). Off when D.party === false. */
  #makeParty() {
    this.party = [];
    if (this.data.party === false) return;
    todayParty(this.data.look?.body, this.app.dayNum()).forEach((body, i) => this.party.push({ body, b: null, cd: 0.5 + i * 0.4, atkT: 0, moving: false, faceLeft: false, slot: i }));
  }

  /** Companions follow the student and hit nearby monsters (half the student's attack, at least 1). */
  #updateParty(dt) {
    const p = this.player, dmg = Math.max(1, Math.floor(this.damage / 2));
    for (const m of this.party ?? []) {
      if (!m.b || m.b.dist(p.x, p.y) > 7) m.b = new TopBody(p.x + (m.slot ? 0.8 : -0.8), p.y - 0.6, 0.3);
      m.cd -= dt; m.atkT -= dt;
      let tx = p.x + (m.slot ? 1.1 : -1.1), ty = p.y - 0.9, target = null, bd = 4.5, reachTo = 0.95;
      for (const s of this.monsters) { if (s.hp <= 0) continue; const d = m.b.dist(s.b.x, s.b.y); if (d < bd) { bd = d; target = s; } }
      const boss = this.mode === 'boss' && this.bossHp > 0 && m.b.dist(this.bossBody.x, this.bossBody.y) < 7;
      if (boss) { tx = this.bossBody.x + (m.slot ? 1 : -1) * (this.bossBody.half + 0.6); ty = this.bossBody.y; }
      else if (target) { tx = target.b.x; ty = target.b.y; }
      const dx = tx - m.b.x, dy = ty - m.b.y, d = Math.hypot(dx, dy);
      const near = boss ? m.b.dist(this.bossBody.x, this.bossBody.y) - this.bossBody.half <= 1.0 : target ? d <= reachTo : d < 0.35;
      m.moving = !near && d > 0.15;
      if (m.moving) { const sp = this.speedNow * 0.92; m.b.move((dx / d) * sp * dt, (dy / d) * sp * dt, this.map); }
      if (Math.abs(dx) > 0.1) m.faceLeft = dx < 0;
      if (near && m.cd <= 0 && (boss || target)) {
        m.cd = 1.2; m.atkT = 0.35;
        if (boss) this.#hitBoss(dmg); else this.#hit(target, dmg, false);
        if (this.popup === 'result') return;
      }
    }
  }

  /** A field save stone: full hearts, a respawn point for one fall, and the loot so far is kept whole. */
  #useWaystone(v) {
    v.used = true; this.checkpoint = [v.spot.x - 0.5, v.spot.y + 0.5];
    this.banked = new Map(this.runLoot);
    this.hearts = this.maxHearts; this.app.save();
    this.#float(v.spot.x + 0.5, v.spot.y + 2.2, '저장 지점! 하트 회복', '#7dffb0');
    this.#float(v.spot.x + 0.5, v.spot.y + 3, '여기까지 모은 재료는 쓰러져도 지켜져요', '#b3ffd9');
  }

  #talk(v, line) { this.talkingTo = v; this.talkText = line; this.#open('talk'); }

  #townProximity() {
    const v = this.#nearestSpot(0.9);
    const id = v && (v.spot.id === 'gate_east' || v.spot.id === 'gate_north') ? v.spot.id : '';
    if (id && id !== this.nearGate) this.#open(id === 'gate_east' ? 'start' : 'road');
    this.nearGate = id;
  }

  // ---------- monsters, orbs, combat ----------

  #updateMonsters(dt) {
    const p = this.player, t = this.animT;
    for (const s of this.monsters) {
      if (s.hp <= 0) continue;
      s.moveT -= dt; s.hurtT -= dt; s.orbCd -= dt; s.stateT -= dt;
      const d = p.dist(s.b.x, s.b.y);
      if (d < s.st.aggroRange || this.mode === 'boss') s.aggro = true;
      const ux = (p.x - s.b.x) / Math.max(d, 0.01), uy = (p.y - s.b.y) / Math.max(d, 0.01);
      let lift = 0, alt = false;
      switch (s.kind) {
        case MonsterKind.Bat: {
          const wob = Math.sin(t * 7 + s.b.x) * 0.8;
          const vx = s.aggro ? (ux - uy * wob) * s.st.speed : Math.cos(t + s.b.y) * 0.6;
          const vy = s.aggro ? (uy + ux * wob) * s.st.speed : Math.sin(t * 1.3 + s.b.x) * 0.6;
          s.b.move((vx + s.kx) * dt, (vy + s.ky) * dt, this.map);
          lift = 0.6 + Math.sin(t * 6) * 0.12; alt = Math.floor(t * 10) % 2 === 1;
          break;
        }
        case MonsterKind.Mushroom:
          if (s.aggro && d < s.st.aggroRange + 1 && s.stateT <= 0) {
            s.stateT = 2.2;
            this.shots.push({ x: s.b.x, y: s.b.y + 0.2, vx: ux * 4.2, vy: uy * 4.2, life: 2.2 });
          }
          alt = s.stateT > 1.9;
          s.b.move(s.kx * dt, s.ky * dt, this.map);
          break;
        case MonsterKind.Bee:
          if (s.state === 0) {
            s.b.move((Math.cos(t * 2 + s.b.y) * 0.8 + s.kx) * dt, (Math.sin(t * 2.4) * 0.8 + s.ky) * dt, this.map);
            if (s.aggro && s.stateT <= 0) { s.state = 1; s.stateT = 0.5; s.tx = ux; s.ty = uy; }
          } else if (s.state === 1) { alt = true; if (s.stateT <= 0) { s.state = 2; s.stateT = 0.5; } }
          else {
            const ox = s.b.x, oy = s.b.y;
            s.b.move(s.tx * s.st.speed * dt, s.ty * s.st.speed * dt, this.map);
            if (s.stateT <= 0 || Math.abs(s.b.x - ox) + Math.abs(s.b.y - oy) < 0.01) { s.state = 0; s.stateT = 1.6 + this.rng.next(); }
          }
          lift = 0.5 + Math.sin(t * 9) * 0.08;
          break;
        default: {
          if (s.moveT <= 0) {
            s.moveT = s.kind === MonsterKind.Golem ? 0.6 : 0.9 + this.rng.next() * 0.5;
            if (s.aggro && d < 9) { s.dx = ux; s.dy = uy; } else { const a = this.rng.next() * Math.PI * 2; s.dx = Math.cos(a); s.dy = Math.sin(a); }
          }
          const hopping = s.kind === MonsterKind.Golem || s.moveT > 0.45;
          const sp = hopping ? (s.aggro ? s.st.speed : s.st.speed * 0.35) : 0;
          s.b.move((s.dx * sp + s.kx) * dt, (s.dy * sp + s.ky) * dt, this.map);
          if (s.kind === MonsterKind.Slime) { lift = hopping ? Math.sin(((s.moveT - 0.45) / 0.5) * Math.PI) * 0.25 : 0; alt = !hopping; }
          else alt = Math.floor(t * 4) % 2 === 1 && sp > 0;
        }
      }
      s.kx *= 0.85; s.ky *= 0.85; s.lift = lift; s.alt = alt;
      if (s.aggro && p.overlaps(s.b) && this.#hurt(s.b.x, s.b.y)) return true;
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const sh = this.shots[i];
      sh.life -= dt; sh.x += sh.vx * dt; sh.y += sh.vy * dt;
      if (sh.life <= 0 || this.map.solid(Math.floor(sh.x), Math.floor(sh.y))) { this.shots.splice(i, 1); continue; }
      if (p.dist(sh.x, sh.y) < 0.5) { this.shots.splice(i, 1); if (this.#hurt(sh.x, sh.y)) return true; }
    }
    return false;
  }

  #orbPos(i) {
    const a = this.animT * 3.2 + (i * Math.PI * 2) / this.perks.orbs;
    return [this.player.x + Math.cos(a) * 1.4, this.player.y + Math.sin(a) * 1.4];
  }

  #updateOrbs(dt) {
    this.bossOrbCd -= dt;
    for (let i = 0; i < this.perks.orbs; i++) {
      const [ox, oy] = this.#orbPos(i);
      for (const s of this.monsters) if (s.hp > 0 && s.orbCd <= 0 && s.b.dist(ox, oy) < 0.6) { s.orbCd = 0.6; this.#hit(s, 1); }
      if (this.mode === 'boss' && this.bossHp > 0 && this.bossOrbCd <= 0 && this.bossBody.dist(ox, oy) < this.bossBody.half + 0.3) {
        this.bossOrbCd = 0.6; this.#hitBoss(1); if (this.popup === 'result') return true;
      }
    }
    return false;
  }

  /** Damages the player. Returns true if the run ended. */
  #hurt(fx, fy) {
    if (this.invuln > 0 || this.popup === 'result') return false;
    this.invuln = 1;
    const p = this.player, d = Math.max(0.01, p.dist(fx, fy));
    this.kx = ((p.x - fx) / d) * 9; this.ky = ((p.y - fy) / d) * 9;
    if (this.rng.next() * 100 < this.stats.block) { this.#float(p.x, p.y + 1.6, '막았다!', '#00ffff'); return false; }
    this.hearts--; this.#float(p.x, p.y + 1.6, '-1', '#ff6666');
    this.app.buzz?.(40);
    if (this.hearts > 0) return false;
    if (this.mode === 'field' && this.checkpoint && !this.revived) {
      // fell after a save stone: stand up there once, with half the hearts
      this.revived = true; this.hearts = Math.max(1, Math.ceil(this.maxHearts / 2)); this.invuln = 2;
      p.x = this.checkpoint[0]; p.y = this.checkpoint[1]; this.kx = this.ky = 0; this.#snapCamera();
      this.#float(p.x, p.y + 2, '저장 지점에서 다시 일어났어요!', '#7dffb0');
      return false;
    }
    this.#finish(this.mode === 'boss' ? '쓰러졌어요. 공부로 장비를 키워서 다시 도전해요' : '쓰러졌어요. 모은 재료의 절반만 가져가요', true);
    return true;
  }

  /** Attack: nearest enemy in reach, else the nearest rock or chest, else a swing. */
  #attack() {
    const p = this.player, reach = this.b.attackReach * 0.8 * this.perks.reachMul * this.stats.reach;
    let best = null, bd = 999;
    for (const s of this.monsters) { if (s.hp <= 0) continue; const d = p.dist(s.b.x, s.b.y); if (d < bd) { bd = d; best = s; } }
    const bossD = this.mode === 'boss' && this.bossHp > 0 ? p.dist(this.bossBody.x, this.bossBody.y) - this.bossBody.half : 999;
    if (bossD <= reach && bossD < bd) { this.#swing(this.bossBody.x, this.bossBody.y); this.#hitBoss(this.damage); return; }
    if (best && bd <= reach) { this.#swing(best.b.x, best.b.y); this.#hit(best, this.damage); return; }
    let bx = -1, by = -1, cd = 999;
    const px = Math.floor(p.x), py = Math.floor(p.y);
    for (let x = px - 2; x <= px + 2; x++) for (let y = py - 2; y <= py + 2; y++) {
      if (!this.map.in(x, y) || !breakable(this.map.get(x, y))) continue;
      const d = p.dist(x + 0.5, y + 0.5);
      const dot = ((x + 0.5 - p.x) * this.faceX + (y + 0.5 - p.y) * this.faceY) / Math.max(d, 0.01);
      const score = d - dot * 0.4;
      if (d <= this.b.breakReach * this.perks.reachMul && score < cd) { cd = score; bx = x; by = y; }
    }
    if (bx >= 0) { this.#swing(bx + 0.5, by + 0.5); this.#hitCell(bx, by); return; }
    this.#swing(p.x + this.faceX, p.y + this.faceY);
  }

  #swing(tx, ty) {
    this.slashAng = Math.atan2(ty - this.player.y, tx - this.player.x);
    this.slashT = 0.12; this.slashTo = [tx, ty];
    if (Math.abs(tx - this.player.x) > 0.1) this.faceX = Math.sign(tx - this.player.x);
  }

  #hit(s, dmg, splash = true) {
    const p = this.player;
    s.hp -= dmg; s.hurtT = 0.2; s.aggro = true;
    const d = Math.max(0.01, p.dist(s.b.x, s.b.y));
    s.kx = ((s.b.x - p.x) / d) * 10; s.ky = ((s.b.y - p.y) / d) * 10;
    // staff: the light orb bursts and also hits monsters around the target for half damage
    const sr = splash ? weaponType(this.data.loadout.equipped[Slot.Weapon]).splash : 0;
    if (sr > 0) for (const o of this.monsters) if (o !== s && o.hp > 0 && Math.hypot(o.b.x - s.b.x, o.b.y - s.b.y) <= sr) this.#hit(o, Math.max(1, Math.floor(dmg / 2)), false);
    if (s.hp > 0 || this.mode === 'boss') return;
    const r = this.rng, x = s.b.x, y = s.b.y;
    switch (s.kind) {
      case MonsterKind.Golem:
        this.#addLoot(this.region >= 2 || r.next() < 0.5 ? 'iron' : 'copper', 2, x, y + 0.6);
        if (r.next() < 0.6) this.#addLoot(crystalId(this.dominant), 1, x, y + 1.1);
        break;
      case MonsterKind.Bee: this.#addLoot('copper', 1, x, y + 0.6); break;
      case MonsterKind.Mushroom: this.#addLoot('clay', 1 + r.int(0, 2), x, y + 0.6); this.#addLoot('gel', 1, x, y + 1.1); break;
      case MonsterKind.Bat: this.#addLoot('gel', 1, x, y + 0.6); break;
      default:
        this.#addLoot('gel', 1 + r.int(0, 2), x, y + 0.6);
        if (r.next() < 0.3) this.#addLoot(crystalId(s.subject), 1, x, y + 1.1);
    }
    this.#questDone(this.questBook.onKill());
    const ups = addXp(this.perks, s.st.xp);
    if (ups > 0) { this.pendingLevelUps += ups; this.#float(p.x, p.y + 2, '레벨 업! Lv.' + this.perks.level, '#fff266'); this.#openPerk(); }
  }

  #openPerk() { if (!this.popup && this.pendingLevelUps > 0) { this.offer = offerPerks(this.perks, this.rng); this.#open('perk'); } }

  #hitCell(x, y) {
    const t = this.map.get(x, y);
    if (isChest(t)) {
      this.#float(x + 0.5, y + 1.2, t === T.ChestGold ? '황금 상자!' : t === T.ChestIron ? '철 상자!' : '나무 상자!', '#ffd94d');
      const extra = this.app.lootBonus();   // 세라 킴 buff '꼼꼼한 정리'
      rollChest(t, this.rng, this.dominant).forEach(([id, n], i) => this.#addLoot(id, n + (i === 0 ? extra : 0), x + 0.5, y + 0.6));
      this.#break(x, y);
      this.#questDone(this.questBook.onChest());
      return;
    }
    const need = hitsNeeded(t, this.stats.pick);   // pickaxe level (+1 with a hammer)
    const key = x * 1000 + y, h = (this.hits.get(key) ?? 0) + 1;
    if (h >= need) {
      this.hits.delete(key); this.crackCell = null;
      const drop = this.map.dropOf(x, y);
      this.#break(x, y);
      if (drop) this.#addLoot(drop, 1 + this.app.lootBonus(), x + 0.5, y + 0.5);
    } else { this.hits.set(key, h); this.crackCell = [x, y]; }
  }

  #break(x, y) {
    const k = this.map.key(x, y), d = this.data;
    if (!d.dungeonBroken.includes(k)) d.dungeonBroken.push(k);
    this.map.set(x, y, T.Floor);
    this.#paintCell(this.mapCanvas.getContext('2d'), x, y);
    const mg = this.miniCanvas.getContext('2d'); mg.fillStyle = this.#miniColor(T.Floor); mg.fillRect(x, this.map.H - 1 - y, 1, 1);
  }

  #questDone(done) {
    for (const q of done) {
      const b = this.b, p = this.player;
      this.#float(p.x, p.y + 2.4, '퀘스트 완료! ' + q.giver, '#99ffff');
      this.#addLoot(q.rewardId, q.rewardN, p.x, p.y + 1.6);
      const healed = Math.min(b.questHeal, this.maxHearts - this.hearts); this.hearts += healed;
      if (healed) this.#float(p.x, p.y + 3.0, `하트 +${healed}`, '#ff9ab0');
      this.app.toast(`${q.giver} 퀘스트 완료! 보상: ${materialName(q.rewardId)} ${q.rewardN}개 · 경험치 +${b.questXp}${healed ? ` · 하트 +${healed}` : ''}`);
      const ups = addXp(this.perks, b.questXp);
      if (ups > 0) { this.pendingLevelUps += ups; this.#float(p.x, p.y + 2, '레벨 업! Lv.' + this.perks.level, '#fff266'); this.#openPerk(); }
    }
  }

  /** Click or tap on a monster, the boss, a rock or a chest. */
  #actAtPointer() {
    const [wx, wy] = this.#toWorld(this.pointer.x, this.pointer.y), p = this.player;
    const reach = this.b.attackReach * this.perks.reachMul * this.stats.reach;
    for (const s of this.monsters) {
      if (s.hp > 0 && Math.abs(s.b.x - wx) < 0.7 && Math.abs(s.b.y + 0.3 - wy) < 0.8) {
        if (p.dist(s.b.x, s.b.y) <= reach) { this.#swing(s.b.x, s.b.y); this.#hit(s, this.damage); } else this.#float(wx, wy, '너무 멀어요', '#aaaaaa');
        return;
      }
    }
    if (this.mode === 'boss' && this.bossHp > 0 && Math.abs(this.bossBody.x - wx) < 1.6 && Math.abs(this.bossBody.y + 0.4 - wy) < 1.8) {
      if (p.dist(this.bossBody.x, this.bossBody.y) - this.bossBody.half <= reach) { this.#swing(this.bossBody.x, this.bossBody.y); this.#hitBoss(this.damage); }
      else this.#float(wx, wy, '너무 멀어요', '#aaaaaa');
      return;
    }
    const x = Math.floor(wx), y = Math.floor(wy);
    if (!this.map.in(x, y) || !breakable(this.map.get(x, y))) { this.pointer = null; return; }
    if (p.dist(x + 0.5, y + 0.5) > this.b.breakReach * this.perks.reachMul + 0.3) { this.#float(x + 0.5, y + 0.5, '너무 멀어요', '#aaaaaa'); return; }
    this.#swing(x + 0.5, y + 0.5); this.#hitCell(x, y);
  }

  // ---------- boss ----------

  #updateBoss(dt) {
    const bb = this.bossBody, p = this.player, boss = this.boss;
    this.bossT -= dt; this.bossFlash -= dt;
    const idle = this.bossHp < boss.hp / 2 ? 0.8 : 1.4;
    const d = Math.max(0.01, p.dist(bb.x, bb.y)), ux = (p.x - bb.x) / d, uy = (p.y - bb.y) / d;
    switch (this.bossState) {
      case 0: {
        bb.move(ux * 1.3 * dt, uy * 1.3 * dt, this.map);
        if (this.bossT > 0) break;
        const pick = this.rng.int(0, 3);
        if (pick === 0) { this.bossState = 1; this.bossT = 1; this.tele = [p.x, p.y]; }
        else if (pick === 1) {
          if (this.monsters.filter((s) => s.hp > 0).length < 4) {
            const cx = (v) => Math.min(this.map.W - 2, Math.max(2, v));
            this.#spawn(cx(bb.x - 2), bb.y, 1, true); this.#spawn(cx(bb.x + 2), bb.y, 1, true);
            this.#float(bb.x, bb.y + 2.6, boss.kind === 0 ? '알림 폭탄!' : boss.kind === 3 ? '톱니 병정 출동!' : boss.kind === 4 ? '물그림자 분신!' : '노이즈 소환!', '#ff9966');
          }
          this.bossT = idle;
        } else { this.bossState = 2; this.bossT = 0.7; this.dash = [ux, uy]; this.#float(bb.x, bb.y + 2.6, '돌진 준비!', '#ffcc4d'); }
        break;
      }
      case 1: {
        const k = 1 - Math.min(1, Math.max(0, this.bossT / 1));
        const [tx, ty] = this.tele;
        bb.x += (tx - bb.x) * Math.min(1, dt * 3); bb.y += (ty - bb.y) * Math.min(1, dt * 3);
        this.hop = Math.sin(k * Math.PI) * 2.2;
        if (this.bossT <= 0) {
          this.hop = 0; this.bossState = 0; this.bossT = idle;
          let guard = 0;
          while (bb.blocked(this.map) && guard++ < 60) { bb.x += Math.sign(this.map.W / 2 - bb.x) * 0.2; bb.y += Math.sign(this.map.H / 2 - bb.y) * 0.2; }
          this.tele = null;
          if (p.dist(tx, ty) < 1.6 && this.#hurt(tx, ty)) return true;
          this.#float(tx, ty + 1, '쿵!', '#ffb366');
        }
        break;
      }
      case 2: if (this.bossT <= 0) { this.bossState = 3; this.bossT = 0.9; } break;
      case 3: {
        const ox = bb.x, oy = bb.y;
        bb.move(this.dash[0] * 11 * dt, this.dash[1] * 11 * dt, this.map);
        if (this.bossT <= 0 || Math.abs(bb.x - ox) + Math.abs(bb.y - oy) < 0.02) { this.bossState = 0; this.bossT = idle; }
        break;
      }
      default: break;
    }
    if (this.hop < 0.6 && p.overlaps(bb) && this.#hurt(bb.x, bb.y)) return true;
    return false;
  }

  #hitBoss(base) {
    let mult = 1;
    if (this.data.ledger.goalBonusGiven) {
      mult = this.b.goalBuffMultiplier;
      if (!this.buffShown) { this.buffShown = true; this.#float(this.player.x, this.player.y + 2, '오늘 목표 달성 버프! 공격력 x' + mult, '#80ffb3'); }
    }
    const dmg = Math.ceil(base * mult);
    this.bossHp -= dmg; this.bossFlash = 0.15;
    this.#float(this.bossBody.x + (Math.random() - 0.5) * 1.2, this.bossBody.y + 2.2, '-' + dmg, '#ffe680');
    if (this.bossHp > 0) return;
    this.bossHp = 0; this.bossWon = true;
    this.monsters.forEach((s) => { s.hp = 0; });
    this.#finish(this.boss.name + ' 처치!', false);
  }

  // ---------- loot and ending ----------

  #addLoot(id, n, x, y) {
    this.runLoot.set(id, (this.runLoot.get(id) ?? 0) + n);
    this.lootOrder = [id, ...this.lootOrder.filter((i) => i !== id)];
    this.#float(x, y, `+${n} ${materialName(id)}`, '#99ffbf');
    if (this.mode === 'field') this.#questDone(this.questBook.onCollect(id, n));
  }

  #float(x, y, text, col) { this.floaters.push({ x, y, text, col, t: 1.6 }); }

  #finish(reason, died) {
    this.resultTitle = reason; this.#releaseInput();
    this.finalLoot = [];
    for (const [id, n0] of this.runLoot) {
      const safe = Math.min(n0, this.banked?.get(id) ?? 0);   // saved at a save stone: kept whole
      const n = died ? safe + Math.floor((n0 - safe) * this.b.deathKeepRatio) : n0;
      if (n > 0) this.finalLoot.push([id, n]);
    }
    if (this.bossWon) this.finalLoot.push(...this.boss.rewards);
    this.diedMode = this.mode;
    this.app.save();
    this.#open('result');
  }

  #closeResult() {
    this.app.endExplore(this.finalLoot, this.bossWon ? this.boss : null);
    this.enterTown(false);
  }

  /** Quits the run from the 귀환/포기 button. */
  giveUp() { if (this.inRun && !this.popup) this.#finish(this.mode === 'boss' ? '보스전을 포기했어요' : '탐험을 마치고 마을로 돌아왔어요', this.mode === 'boss'); }

  // ---------- popups ----------

  #open(kind) { this.popup = kind; this.#releaseInput(); this.#renderPopup(); }
  #close() { this.popup = null; this.app.ui.closeModal(); this.#openPerk(); }

  #renderPopup() {
    const ui = this.app.ui, d = this.data, b = this.b;
    const p = this.player;
    switch (this.popup) {
      case 'talk':
        ui.modal(`<h2>${esc(this.talkingTo?.spot.label ?? '')}</h2><p class="talk">${esc(this.talkText)}</p>
          <div class="row end"><button data-act="ok" class="primary">알겠어요</button></div>`, { ok: () => this.#close() });
        break;
      case 'quest': {
        const q = this.offered;
        ui.modal(`<h2>${esc(q.giver)}</h2><p class="talk">“${esc(q.text)}”</p><p class="dim">보상: ${materialName(q.rewardId)} ${q.rewardN}개 · 경험치 +${this.b.questXp} · 하트 +${this.b.questHeal}</p>
          <div class="row end"><button data-act="later">나중에</button><button data-act="accept" class="primary">수락하기</button></div>`, {
          later: () => this.#close(),
          accept: () => { this.questBook.accept(q); this.#float(p.x, p.y + 2, '퀘스트 수락!', '#99ffff'); this.#close(); },
        });
        break;
      }
      case 'perk':
        ui.modal(`<h2>레벨 업! Lv.${this.perks.level} <small>하나를 골라요 (이번 탐험 동안)</small></h2>
          <div class="col">${this.offer.map((k, i) => `<button class="big" data-act="p${i}">${perkName(k)}</button>`).join('')}</div>`,
        Object.fromEntries(this.offer.map((k, i) => [`p${i}`, () => {
          const heal = applyPerk(this.perks, k);
          const pc = (d.perkCounts ??= [0, 0, 0, 0, 0, 0]); pc[k] = (pc[k] ?? 0) + 1;
          if (k === Perk.Heart) this.maxHearts++;
          this.hearts = Math.min(this.maxHearts, this.hearts + heal);
          this.pendingLevelUps--; this.#close();
        }])), { dismissable: false });
        break;
      case 'altar':
        ui.modal(`<h2>보너스 제단 <small>둘 중 하나를 골라요</small></h2><div class="col">
          <button class="big" data-act="heal">하트 모두 회복</button><button class="big" data-act="atk">공격력 +1 (이번 탐험 동안)</button></div>`, {
          heal: () => { this.hearts = this.maxHearts; this.#useAltar(); },
          atk: () => { this.perks.attackBonus++; this.#useAltar(); },
        });
        break;
      case 'start': {
        const n = d.expeditions + 1, r = d.exploreRegion;
        ui.modal(`<h2>${n}번째 탐험을 시작합니다</h2>
          <p>${r}지역 ${regionName(r)} · 게이지 ${b.exploreCost} 사용 (지금 ${d.ledger.gauge}) · 5분</p>
          <p class="dim">숲길을 위로 올라가며 몬스터를 잡고, 상자와 바위를 깨서 재료를 모아요. 길에서 만나는 사람에게 말을 걸면 퀘스트를 줘요.</p>
          ${d.progress.unlockedRegion > 1 ? '<button data-act="region">탐험지 바꾸기</button>' : ''}
          <p><button class="chip ${d.party !== false ? 'on' : ''}" data-act="party">${d.party !== false ? '✓ ' : ''}AI 동료 2명과 함께 가기</button> <small class="dim">친구가 생기기 전까지 연구소 요원들이 같이 싸워 줘요. 함께 가면 몬스터 체력이 ${this.b.partyHpMul}배예요</small></p>
          ${this.app.buffToday() ? `<p class="ok small">오늘의 마스터 버프: ${esc(this.app.buffToday().name)} (${esc(this.app.buffToday().desc)})</p>` : ''}
          <div class="row end"><button data-act="back">돌아가기</button><button data-act="go" class="primary">탐험 시작</button></div>`, {
          back: () => this.#close(),
          party: () => { d.party = d.party === false; this.app.save(); this.#renderPopup(); },
          region: () => { d.exploreRegion = (d.exploreRegion % d.progress.unlockedRegion) + 1; this.#renderPopup(); },
          go: () => { this.popup = null; ui.closeModal(); this.app.startFieldFromTown(); },
        });
        break;
      }
      case 'road':
        ui.modal(`<h2>던전 가는 길</h2>${this.app.roadPanelHtml()}<div class="row end"><button data-act="back">마을로 돌아가기</button></div>`,
          { back: () => this.#close(), ...this.app.roadPanelActions(() => this.#renderPopup(), () => { this.popup = null; ui.closeModal(); }) }, { wide: true });
        break;
      case 'lab':
        ui.modal(`<h2>스터디코드 연구소 <small>${esc(this.app.doctorTitle())}</small></h2>${this.app.labPanelHtml()}<div class="row end"><button data-act="back">나가기</button></div>`,
          { back: () => this.#close(), ...this.app.labPanelActions(() => this.#renderPopup()) }, { wide: true });
        break;
      case 'cave':
        ui.modal(`<h2>시험의 동굴</h2>${this.app.cavePanelHtml()}<div class="row end"><button data-act="back">마을로 돌아가기</button></div>`,
          { back: () => this.#close(), ...this.app.cavePanelActions(() => this.#renderPopup(), () => { this.popup = null; ui.closeModal(); }) }, { wide: true });
        break;
      case 'result': {
        const boss = this.diedMode === 'boss';
        const loot = this.finalLoot;
        const tip = boss
          ? (this.bossWon ? (this.boss.cave ? `${this.boss.cave.reward.name} 획득! ${this.boss.cave.trophy ? '성적 상승 트로피와 함께 ' : ''}아지트 트로피 장식장에서 볼 수 있어요.` : this.boss.weekly ? '보스 정수로 2등급 장비를 만들 수 있어요.' : '지역 보스를 쓰러뜨렸어요! 위쪽 던전 길에서 다음 지역 문을 열어 보세요.') : '공부로 게이지를 채우고 장비를 키워서 다시 도전해요.')
          : '레벨과 고른 능력은 이번 탐험에서만 유지돼요. 오래 남는 성장은 집 작업대의 장비예요.';
        ui.modal(`<h2>${esc(this.resultTitle)}</h2>
          ${loot.length === 0 ? `<p>${boss ? '보상 없음. 쓴 게이지는 돌아오지 않아요.' : '가져온 재료가 없어요.'}</p>`
            : `<p class="dim">가져온 것${this.questBook.done > 0 ? ` · 퀘스트 ${this.questBook.done}개 완료` : ''} · 최고 Lv.${this.perks.level}</p>
               <ul class="loot">${loot.map(([id, n]) => `<li>${materialName(id)} <b>x${n}</b></li>`).join('')}</ul>`}
          <p class="dim">${tip}</p><div class="row end"><button data-act="town" class="primary">마을로</button></div>`,
        { town: () => { this.popup = null; ui.closeModal(); this.#closeResult(); } }, { dismissable: false });
        break;
      }
      default: break;
    }
  }

  #useAltar() {
    this.talkingTo.used = true;
    this.#float(this.player.x, this.player.y + 2, '제단의 축복!', '#99e6ff');
    this.#close();
  }

  // ---------- drawing ----------

  #toScreen(x, y) { return [(x - this.cam.x) * this.ts + this.cssW / 2, (this.cam.y - y) * this.ts + this.cssH / 2]; }
  #toWorld(sx, sy) { return [(sx - this.cssW / 2) / this.ts + this.cam.x, this.cam.y - (sy - this.cssH / 2) / this.ts]; }

  #camTarget() {
    const halfH = this.cssH / 2 / this.ts, halfW = this.cssW / 2 / this.ts, m = this.map, p = this.player;
    const cx = halfW * 2 >= m.W ? m.W / 2 : Math.min(m.W - halfW, Math.max(halfW, p.x));
    const cy = halfH * 2 >= m.H ? m.H / 2 : Math.min(m.H - halfH, Math.max(halfH, p.y));
    return [cx, cy];
  }
  #snapCamera() { const [x, y] = this.#camTarget(); this.cam.x = x; this.cam.y = y; }

  #sprite(s, x, y, flip = false, alpha = 1, tint = null) {
    const k = this.ts / 16, [sx, sy] = this.#toScreen(x, y), ctx = this.ctx;
    const dw = s.w * k, dh = s.h * k, dx = sx - s.ax * k, dy = sy - (s.h - s.ay) * k;
    if (dx > this.cssW || dy > this.cssH || dx + dw < 0 || dy + dh < 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (flip) { ctx.translate(sx, 0); ctx.scale(-1, 1); ctx.translate(-sx, 0); }
    ctx.drawImage(tint ? tinted(s, tint) : s.img, dx, dy, dw, dh);
    ctx.restore();
  }

  /** Draws a frame of a Unity-exported sheet with its feet at (x, y). */
  #sheetSprite(sheet, anim, x, y, faceLeft, alpha, t = this.animT, filter = '', scale = 1) {
    const r = frameRect(sheet, anim, t); if (!r) return;
    const m = sheet.meta, size = m.frameWorld * (m.scale ?? SHEET_SCALE) * this.ts * scale, [sx, sy] = this.#toScreen(x, y), ctx = this.ctx;
    const flip = m.facesLeft ? !faceLeft : faceLeft;
    ctx.save(); ctx.globalAlpha = alpha; if (filter) ctx.filter = filter;
    if (flip) { ctx.translate(sx, 0); ctx.scale(-1, 1); ctx.translate(-sx, 0); }
    ctx.drawImage(sheet.img, r[0], r[1], r[2], r[3], sx - m.pivotX * size, sy - (1 - m.pivotY) * size, size, size);
    ctx.restore();
  }

  #render(dt) {
    const ctx = this.ctx, m = this.map, p = this.player;
    // camera
    const [tx, ty] = this.#camTarget();
    const f = Math.min(1, dt * 8);
    this.cam.x += (tx - this.cam.x) * f; this.cam.y += (ty - this.cam.y) * f;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = this.mode === 'boss' ? '#1a0810' : '#244a2c';
    ctx.fillRect(0, 0, this.cssW, this.cssH);
    // ground
    const [ox, oy] = this.#toScreen(0, m.H);
    ctx.drawImage(this.mapCanvas, ox, oy, m.W * this.ts, m.H * this.ts);
    if (this.crackCell) { const [cx, cy] = this.crackCell; this.#sprite(Art.crack(), cx + 0.5, cy + 0.5); }
    if (this.mode === 'town') { const g = m.findSpot('gate_east'); this.#sprite(Art.startCircle(this.nearGate === 'gate_east' || Math.floor(this.animT * 2) % 2 === 0), g.x, g.y + 0.5); }
    if (this.tele) { ctx.save(); ctx.globalAlpha = 0.5 + 0.5 * Math.sin(this.animT * 20); this.#sprite(Art.telegraph(), this.tele[0], this.tele[1]); ctx.restore(); }

    // sorted things: higher y is further away, drawn first
    const list = [];
    const add = (y, fn) => list.push({ y, fn });
    if (m.id === 'town') {
      add(Town.HouseY, () => this.#sprite(Art.house(), Town.HouseX, Town.HouseY));
      add(Town.LabY, () => this.#sprite(Art.lab(), Town.LabX, Town.LabY));
      const caveOpen = this.app.caveIsOpen();
      add(Town.CaveY, () => this.#sprite(Art.cave(caveOpen), Town.CaveX + 0.5, Town.CaveY - 0.15));
    }
    for (const v of this.spotViews) {
      const s = v.spot; let spr = null, yOff = 0, xOff = 0;
      if (s.npc && s.id === 'villager' && sheets.villager_baker) {
        const vb = sheets.villager_baker;
        add(s.y + 0.5, () => { this.#sprite(Art.shadowBlob(), s.x + 0.5, s.y + 0.1); this.#sheetSprite(vb, 'idle', s.x + 0.5, s.y + 0.05, this.player.x < s.x + 0.5, 1, this.animT); });
        continue;
      }
      if (s.guard) {
        // a region guardian back in town: its boss sheet, small, swaying slowly and facing the student
        if (!this.app.guardianHere(s.id)) continue;
        const g = this.app.guardian(s.id), sh = g.mirror ? this.app.heroSheet() : sheets[g.sheet], x = s.x + 0.5, left = this.player.x < x;
        add(s.y + 0.5, () => { this.#sprite(Art.shadowBlob(), x, s.y + 0.1); if (sh) this.#sheetSprite(sh, 'idle', x, s.y + 0.05, left, 1, this.animT, g.filter ?? '', g.scale); else this.#sprite(Art.npc(4), x, s.y + 0.05, left); });
        continue;
      }
      if (TIP_NPCS[s.id]) {
        // town tip NPCs: drawn sheet when the PC art is in, a slow idle sway, face the student, and a thought bubble now and then
        const n = TIP_NPCS[s.id], sh = sheets[n.sheet], sway = Math.sin(this.animT * 0.6 + s.x) * 0.25, x = s.x + 0.5 + sway, left = this.player.x < x;
        add(s.y + 0.5, () => {
          this.#sprite(Art.shadowBlob(), x, s.y + 0.1);
          if (sh) this.#sheetSprite(sh, this.player.dist(x, s.y) < 3 ? 'attack' : Math.abs(Math.cos(this.animT * 0.6 + s.x)) > 0.6 ? 'walk' : 'idle', x, s.y + 0.05, left, 1, this.animT);   // 'attack' = tip gesture (book / pocket watch) when the student is close
          else this.#sprite(Art.npc(n.kind), x, s.y + 0.05, left);
          const em = images['ui/emotes/' + (this.player.dist(x, s.y) < 3 ? 'exclaim' : n.emote)];
          if (em && (this.player.dist(x, s.y) < 3 || Math.floor(this.animT / 3 + s.x) % 3 === 0)) {
            const [sx, sy] = this.#toScreen(x + 0.55, s.y + 2.55), k = this.ts / 40;
            this.ctx.drawImage(em, sx - 12 * k, sy - 12 * k, 24 * k, 24 * k);
          }
        });
        continue;
      }
      if (s.npc) { spr = Art.npc(TIP_NPCS[s.id]?.kind ?? (s.id === 'master' ? 0 : s.id === 'villager' ? 1 : s.id === 'npc_2' ? 2 : s.id === 'npc_4' ? 3 : 4)); yOff = -0.45; }
      else if (s.id.startsWith('altar')) { spr = Art.altar(v.used); yOff = -0.45; }
      else if (s.id === 'campfire') { spr = Art.campfire(Math.floor(this.animT * 6)); yOff = -0.3; }
      else if (s.id === 'gate_north') { spr = Art.sign(); xOff = -0.6; }
      else if (s.id === 'board') { spr = Art.blackboard(); yOff = -0.5; }
      else if (s.id === 'nest') { spr = Art.petNest(); yOff = -0.45; }
      else if (s.id === 'save') { spr = Art.saveStone(); yOff = -0.5; }
      else if (s.id.startsWith('save_')) { spr = Art.waystone(v.used); yOff = -0.45; }
      if (spr) add(s.y + 0.5, () => this.#sprite(spr, s.x + 0.5 + xOff, s.y + 0.5 + yOff));
    }
    for (const s of this.monsters) {
      if (s.hp <= 0) continue;
      const foot = s.kind === MonsterKind.Golem ? 0.5 : 0.35;
      let spr;
      switch (s.kind) {
        case MonsterKind.Bat: spr = Art.bat(s.alt ? 1 : 0); break;
        case MonsterKind.Mushroom: spr = Art.mushroom(s.alt); break;
        case MonsterKind.Bee: spr = Art.bee(s.alt ? 1 : 0, s.state === 1 && Math.floor(this.animT * 14) % 2 === 0); break;
        case MonsterKind.Golem: spr = Art.golem(s.alt ? 1 : 0); break;
        default: spr = Art.slime(s.rgb, s.alt);
      }
      // sprite-gen sheets (assets/sprites/gen) replace the code art when loaded; slimes keep their subject colour by a hue shift
      const gen = sheets[MONSTER_SHEET[s.kind]];
      add(s.b.y, () => {
        this.#sprite(Art.shadowBlob(), s.b.x, s.b.y - foot);
        if (gen) {
          const hurt = s.hurtT > 0 && Math.floor(this.animT * 20) % 2 === 0;
          this.#sheetSprite(gen, s.kind === MonsterKind.Bee && s.state === 1 ? 'attack' : 'walk', s.b.x, s.b.y - foot - 0.12 + s.lift * 0.5, this.player.x < s.b.x, hurt ? 0.45 : 1, this.animT + (s.phase ??= Math.random()),
            s.kind === MonsterKind.Slime ? hueShift(s.rgb, 170) : '');
        } else this.#sprite(spr, s.b.x, s.b.y - foot + s.lift, false, 1, s.hurtT > 0 ? HURT : null);
      });
    }
    for (const sh of this.shots) add(sh.y, () => this.#sprite(Art.spore(), sh.x, sh.y + 0.3));
    if (this.mode === 'boss' && this.bossHp > 0) {
      const bb = this.bossBody, open = this.bossState === 2 || this.bossState === 3 || this.bossFlash > 0;
      const flip = p.x > bb.x;
      add(bb.y, () => {
        ctx.save(); ctx.translate(0, 0);
        const sh = Art.shadowBlob(), k = this.ts / 16, [sx, sy] = this.#toScreen(bb.x, bb.y - 1);
        ctx.drawImage(sh.img, sx - sh.w * 1.6 * k, sy - sh.h * 1.6 * k, sh.w * 3.2 * k, sh.h * 3.2 * k); ctx.restore();
        const warn = this.bossState === 2 && Math.floor(this.animT * 12) % 2 === 0;
        const bsh = BOSS_TINT[this.boss.kind]?.mirror ? this.app.heroSheet() : sheets[BOSS_SHEET[this.boss.kind]];
        if (bsh) {
          const atk = this.bossState === 2 || this.bossState === 3;
          this.#sheetSprite(bsh, atk ? 'attack' : 'idle', bb.x, bb.y - 1.25 + this.hop, p.x < bb.x,
            this.bossFlash > 0 && Math.floor(this.animT * 20) % 2 === 0 ? 0.5 : 1, atk ? (this.bossAtkT ??= this.animT, this.animT - this.bossAtkT) : (this.bossAtkT = null, this.animT),
            [BOSS_TINT[this.boss.kind]?.filter, warn ? 'brightness(1.6)' : ''].filter(Boolean).join(' '), BOSS_TINT[this.boss.kind]?.scale ?? 1);
        } else this.#sprite(Art.boss(this.boss.kind, open), bb.x, bb.y - 1 + this.hop, flip, 1,
          this.bossFlash > 0 ? HURT : warn ? WARN : null);
      });
    }
    // AI companions
    for (const m of this.party ?? []) {
      if (!m.b || !this.inRun) continue;
      const sh = sheets[m.body.sheet];
      add(m.b.y, () => {
        this.#sprite(Art.shadowBlob(), m.b.x, m.b.y - 0.45);
        if (sh) this.#sheetSprite(sh, m.atkT > 0 ? 'attack' : m.moving ? 'walk' : 'idle', m.b.x, m.b.y - 0.45, m.faceLeft, 1, m.atkT > 0 ? 0.35 - m.atkT : this.animT + m.slot * 0.3);
        else this.#sprite(Art.npc(2 + m.slot), m.b.x, m.b.y - 0.45, m.faceLeft);
      });
    }
    // player
    const bob = this.moving && !this.popup ? Math.abs(Math.sin(this.animT * 12)) * 0.08 : 0;
    add(p.y, () => {
      const hero = this.app.heroSheet();   // the picked body + hair colour (sprite-gen); SPUM export or code art as fallbacks
      const gen = !!hero && hero !== sheets.player;   // sprite-gen heroes stand on a shadow and are drawn empty-handed
      const aura = this.app.heroAura?.();   // 인연 3막 reward: a soft glow while wearing that agent's look
      if (aura) { const [ax, ay] = this.#toScreen(p.x, p.y - 0.45), k = this.ts, pulse = 0.75 + 0.25 * Math.sin(this.animT * 3);
        ctx.save(); ctx.globalAlpha = pulse; const gr = ctx.createRadialGradient(ax, ay, 0, ax, ay, k * 1.1); gr.addColorStop(0, aura); gr.addColorStop(0.6, aura + '88'); gr.addColorStop(1, 'transparent');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(ax, ay, k * 1.1, k * 0.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = aura; ctx.lineWidth = Math.max(1.5, k * 0.06); ctx.beginPath(); ctx.ellipse(ax, ay, k * 0.75 * pulse, k * 0.32 * pulse, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
      if (!hero) this.#sprite(Art.shadowBlob(), p.x, p.y - 0.4);
      else if (gen) this.#sprite(Art.shadowBlob(), p.x, p.y - 0.45);
      const frame = this.moving && Math.floor(this.animT * 8) % 2 === 1 ? 1 : 0;
      const blink = this.invuln > 0 && Math.floor(this.animT * 16) % 2 === 0;
      if (hero) {
        // the attack clip plays once from its first frame over the 0.32 s swing; idle/run loop
        const swing = this.slashT > -0.2, pm = hero.meta, a = pm.anims.attack;
        const t = swing ? (0.12 - this.slashT) / 0.32 * (a?.frames ?? 8) / (a?.fps ?? pm.fps) : this.animT;
        const y = p.y - 0.4 + bob - (gen ? 0.05 : 0);
        this.#sheetSprite(hero, swing ? 'attack' : this.moving ? 'run' : 'idle', p.x, y, this.faceX < 0, blink ? 0.4 : 1, t);
        if (gen) this.#heldWeapon(p.x, y, swing ? (0.12 - this.slashT) / 0.32 : -1, blink ? 0.4 : 1);
      }
      else this.#sprite(Art.player(frame), p.x, p.y - 0.4 + bob, this.faceX < 0, blink ? 0.4 : 1);
      if (this.slashT > 0) this.#drawSlash();
    });
    for (let i = 0; i < this.perks.orbs; i++) { const [x, y] = this.#orbPos(i); add(y - 0.05, () => this.#sprite(Art.orb(), x, y)); }
    list.sort((a, b2) => b2.y - a.y).forEach((e) => e.fn());

    // partner drone floats above everything
    const dx = p.x - Math.sign(this.faceX || 1) * 0.9, dy = p.y + 1.3 + Math.sin(this.animT * 3) * 0.15;
    this.drone ??= { x: dx, y: dy };
    this.drone.x += (dx - this.drone.x) * Math.min(1, dt * 6); this.drone.y += (dy - this.drone.y) * Math.min(1, dt * 6);
    const partner = this.app.partnerSheet();   // the picked partner (drone or fairy); hatched pets come later
    if (partner) this.#sheetSprite(partner, 'idle', this.drone.x, this.drone.y - 0.55, this.drone.x > p.x, 1, this.animT);
    else this.#sprite(Art.drone(), this.drone.x, this.drone.y);

    this.#drawLabels(dt);
  }

  /**
   * The equipped weapon drawn in the hero's hand (sprite-gen heroes are drawn empty-handed),
   * so a newly crafted weapon shows at once. swingT 0..1 during an attack, -1 when idle.
   */
  #heldWeapon(x, y, swingT, alpha) {
    const id = this.data.loadout.equipped[Slot.Weapon], ic = Art.icon(id), ctx = this.ctx, type = weaponTypeOf(id);
    // [size, hand offset, resting angle] per type
    const HOLD = { gauntlet: [0.62, 0.3, 0], daggers: [0.8, 0.28, -0.35], bow: [1.0, 0.24, -0.75], staff: [1.05, 0.26, -0.55], spear: [1.15, 0.24, -0.45], hammer: [1.0, 0.28, -0.35], sword: [0.95, 0.28, -0.35] }[type];
    const [k, off, rest] = HOLD, punch = type === 'gauntlet' && swingT >= 0 ? Math.sin(Math.min(1, swingT) * Math.PI) * 0.35 : 0;
    const left = this.faceX < 0, size = k * this.ts, [hx, hy] = this.#toScreen(x + (left ? -1 : 1) * (off + punch), y + (type === 'gauntlet' ? 0.42 : 0.55));
    // icons are drawn blade up-right (45°); idle holds it raised, a swing sweeps it forward and down.
    // Bows and staffs stay up (they shoot), spears thrust a little, gauntlets punch forward.
    const sweep = type === 'bow' || type === 'staff' ? 0.25 : type === 'spear' ? 0.6 : type === 'gauntlet' ? 0 : 2.2;
    const ang = swingT < 0 ? rest + Math.sin(this.animT * 3) * 0.05 : (sweep > 1 ? -1.2 : rest) + Math.min(1, swingT * 1.6) * sweep;
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(hx, hy); if (left) ctx.scale(-1, 1); ctx.rotate(ang);
    if (type === 'gauntlet') ctx.drawImage(ic.img, -size * 0.5, -size * 0.5, size, size);
    else ctx.drawImage(ic.img, -size * 0.18, -size * 0.82, size, size);
    ctx.restore();
  }

  #drawSlash() {
    const ctx = this.ctx, [sx, sy] = this.#toScreen(this.player.x, this.player.y), r = this.ts * 0.75;
    const wt = weaponType(this.data.loadout.equipped[Slot.Weapon]);
    if (wt.ranged && this.slashTo) {
      // bow: a white arrow streak; staff: a glowing orb flying to the target
      const [tx, ty] = this.#toScreen(this.slashTo[0], this.slashTo[1] + 0.4), k = 1 - Math.max(0, this.slashT) / 0.12;
      const hx = sx + (tx - sx) * k, hy = sy - this.ts * 0.5 + (ty - sy + this.ts * 0.5) * k;
      ctx.save();
      if (wt.splash) { ctx.fillStyle = 'rgba(255,230,120,0.95)'; ctx.shadowColor = '#ffd24a'; ctx.shadowBlur = this.ts * 0.5; ctx.beginPath(); ctx.arc(hx, hy, this.ts * 0.18, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = Math.max(2, this.ts * 0.08); ctx.lineCap = 'round'; const a = Math.atan2(ty - sy, tx - sx);
        ctx.beginPath(); ctx.moveTo(hx - Math.cos(a) * this.ts * 0.7, hy - Math.sin(a) * this.ts * 0.7); ctx.lineTo(hx, hy); ctx.stroke(); }
      ctx.restore(); return;
    }
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = Math.max(2, this.ts * 0.12); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(sx, sy, r, -this.slashAng - 0.9, -this.slashAng + 0.9); ctx.stroke();
    ctx.restore();
  }

  #drawLabels(dt) {
    const ctx = this.ctx, base = Math.max(11, Math.min(16, this.ts * 0.42));
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const label = (x, y, text, col) => {
      const [sx, sy] = this.#toScreen(x, y);
      if (sx < -150 || sx > this.cssW + 150 || sy < -30 || sy > this.cssH + 30) return;
      ctx.font = `700 ${base}px NanumSquareRound, sans-serif`;
      const w = ctx.measureText(text).width + 14;
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; roundRect(ctx, sx - w / 2, sy - base * 0.8, w, base * 1.6, base * 0.5); ctx.fill();
      ctx.fillStyle = col; ctx.fillText(text, sx, sy + 1);
    };
    if (this.inRun) for (const m of this.party ?? []) if (m.b) label(m.b.x, m.b.y + 1.25, m.body.name.split(' ')[0] + ' · AI', '#bfe3ff');
    for (const v of this.spotViews) {
      const s = v.spot;
      if (s.id === 'campfire') { label(s.x + 0.5, s.y + 1.7, '스터디 공간', '#ffe9a8'); continue; }
      if (s.id.startsWith('altar') && v.used) continue;
      if (s.guard && !this.app.guardianHere(s.id)) continue;
      const hgt = s.guard ? 2.4 : s.npc ? 1.9 : s.id === 'house' ? 5.6 : s.id === 'lab' ? 6.2 : s.id === 'cave' ? 3.6 : s.id === 'board' ? 2.4 : s.id === 'save' ? 1.9 : s.id === 'nest' ? 3.4 : 1.4;
      let mark = '';
      if (s.npc && this.mode === 'field') { const q = this.questBook.for(s.id); mark = !q ? '! ' : q.state === 2 ? '✓ ' : '… '; }
      label(s.x + 0.5, s.y + hgt, mark + s.label, s.npc ? (mark === '! ' ? '#ffe07a' : '#fffbe6') : '#fff2bf');
    }
    if (this.inRun) {
      this.#bar(this.player.x, this.player.y + 1.35, this.hearts / this.maxHearts, '#4df266');
      for (const s of this.monsters) if (s.hp > 0 && s.hp < s.maxHp) {
        const h = s.kind === MonsterKind.Golem ? 1.4 : s.kind === MonsterKind.Bat || s.kind === MonsterKind.Bee ? 1.3 : 0.75;
        this.#bar(s.b.x, s.b.y + h, s.hp / s.maxHp, '#ff4d4d');
      }
    }
    this.#drawGuide();
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const fl = this.floaters[i];
      if (!this.popup) { fl.t -= dt; fl.y += dt * 0.8; }
      if (fl.t <= 0) { this.floaters.splice(i, 1); continue; }
      const [sx, sy] = this.#toScreen(fl.x, fl.y);
      ctx.globalAlpha = Math.min(1, fl.t);
      ctx.font = `800 ${base * 1.15}px NanumSquareRound, sans-serif`;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,14,30,0.85)'; ctx.strokeText(fl.text, sx, sy);
      ctx.fillStyle = fl.col; ctx.fillText(fl.text, sx, sy);
      ctx.globalAlpha = 1;
    }
  }

  #bar(x, y, t, col) {
    const ctx = this.ctx, [sx, sy] = this.#toScreen(x, y), w = Math.max(30, this.ts * 1.4), h = Math.max(5, this.ts * 0.18);
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(sx - w / 2, sy - h / 2, w, h);
    ctx.fillStyle = col; ctx.fillRect(sx - w / 2 + 1, sy - h / 2 + 1, (w - 2) * Math.max(0, Math.min(1, t)), h - 2);
  }

  // ---------- HUD (DOM) ----------

  #hudUpdate() {
    const H = this.hudEls ??= {
      title: this.hud.querySelector('#st-title'), sub: this.hud.querySelector('#st-sub'), xp: this.hud.querySelector('#st-xp'),
      xpFill: this.hud.querySelector('#st-xp i'), quests: this.hud.querySelector('#quest-tracker'), mini: this.hud.querySelector('#minimap'),
      section: this.hud.querySelector('#section'), bossbar: this.hud.querySelector('#bossbar'), bossName: this.hud.querySelector('#bossbar b'),
      bossFill: this.hud.querySelector('#bossbar i'), loot: this.hud.querySelector('#lootbar'), back: this.hud.querySelector('#btn-back'),
      action: this.hud.querySelector('#btn-action'), stick: this.hud.querySelector('#stick'), knob: this.hud.querySelector('#stick i'),
      help: this.hud.querySelector('#keyhelp'),
    };
    const L = this.data.ledger, b = this.b;
    if (this.mode === 'town') {
      setHtml(H.title, `<b>마을</b> · 포커스 게이지 <b class="hl">${L.gauge}</b> / ${b.gaugeCap}`);
      setText(H.sub, `오늘 ${L.studiedToday}분 / 목표 ${L.goalMinutes > 0 ? L.goalMinutes + '분' : '아직 없음'} · 모닥불에서 공부하고, 오른쪽 길로 탐험`);
    } else {
      const secs = Math.max(0, Math.ceil(this.timeLeft));
      setHtml(H.title, `<span class="hearts">${'♥'.repeat(Math.max(0, this.hearts))}<span class="off">${'♥'.repeat(Math.max(0, this.maxHearts - this.hearts))}</span></span> <b>${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}</b> · Lv.${this.perks.level}`);
      setText(H.sub, this.mode === 'boss'
        ? this.boss.subtitle + (L.goalBonusGiven ? ` · 목표 달성 버프 x${b.goalBuffMultiplier}` : ` · 오늘 목표를 채우면 공격력 x${b.goalBuffMultiplier}`)
        : `${this.region}지역 ${regionName(this.region)}${this.questBook.quests.length ? ` · 퀘스트 ${this.questBook.done}/${this.questBook.quests.length}` : ''}`);
      H.xpFill.style.width = (100 * this.perks.xp / xpToNext(this.perks.level)) + '%';
    }
    H.xp.hidden = !this.inRun;
    const showQuests = this.inTown || this.mode === 'field';
    H.quests.hidden = !showQuests;
    H.quests.classList.toggle('compact', this.mode === 'field');
    if (showQuests) setHtml(H.quests, this.app.questTrackerHtml(this.mode === 'field'));
    H.bossbar.hidden = this.mode !== 'boss';
    if (this.mode === 'boss') { setText(H.bossName, `${this.boss.name}  ${this.bossHp} / ${this.boss.hp}`); H.bossFill.style.width = (100 * this.bossHp / this.boss.hp) + '%'; }
    const field = this.mode === 'field';
    H.mini.hidden = !field; H.section.hidden = !field;
    if (field) { this.#drawMinimap(H.mini); setText(H.section, `${sectionOf(Math.floor(this.player.y), this.sections)} / ${this.sections}`); }
    H.loot.hidden = !field || this.lootOrder.length === 0;
    if (field && this.lootOrder.length) setText(H.loot, this.lootOrder.slice(0, 5).map((id) => `${materialName(id)} ${this.runLoot.get(id)}`).join('   '));
    H.back.hidden = !this.inRun || !!this.popup;
    setText(H.back, this.mode === 'boss' ? '포기' : '귀환');
    const label = this.actionLabel();
    setText(H.action, label || '·');
    H.action.className = label === '' ? 'idle' : label === '공격' ? (this.attackHeld ? 'attack held' : 'attack') : 'use';
    H.action.hidden = H.stick.hidden = !!this.popup;
    H.knob.style.transform = `translate(${this.stick.x * 100}%, ${-this.stick.y * 100}%)`;
    H.stick.classList.toggle('active', Math.hypot(this.stick.x, this.stick.y) > 0.05);
    H.help.hidden = this.touchMode || !!this.popup;
    setText(H.help, this.mode === 'town' ? 'WASD·방향키 이동 · Space/E 말하기·들어가기' : 'WASD·방향키 이동 · Space/F 공격 (가까운 적 → 바위·상자 자동 조준) · 클릭해도 공격');
  }

  #drawMinimap(cv) {
    const size = cv.clientWidth || 120, dpr = this.dpr;
    if (cv.width !== Math.round(size * dpr)) { cv.width = cv.height = Math.round(size * dpr); }
    const g = cv.getContext('2d'), m = this.map, p = this.player, view = 26;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, size, size);
    g.save(); g.beginPath(); g.arc(size / 2, size / 2, size / 2 - 3, 0, Math.PI * 2); g.clip();
    const x0 = Math.min(m.W - view + 2, Math.max(-2, p.x - view / 2)), y0 = Math.min(m.H - view, Math.max(0, p.y - view / 2));
    const k = size / view;
    g.fillStyle = '#245a30'; g.fillRect(0, 0, size, size);
    g.drawImage(this.miniCanvas, -x0 * k, -(m.H - (y0 + view)) * k, m.W * k, m.H * k);
    const dot = (wx, wy, col, r) => { g.fillStyle = col; g.beginPath(); g.arc((wx - x0) * k, (y0 + view - wy) * k, r, 0, Math.PI * 2); g.fill(); };
    for (const s of this.monsters) if (s.hp > 0) dot(s.b.x, s.b.y, '#ff4d4d', 2.5);
    for (const v of this.spotViews) if (v.spot.npc || v.spot.id.startsWith('altar')) dot(v.spot.x + 0.5, v.spot.y + 0.5, '#66e6ff', 3.5);
    dot(p.x, p.y, '#66ff66', 4);
    g.restore();
    g.strokeStyle = 'rgba(30,50,30,0.95)'; g.lineWidth = 5; g.beginPath(); g.arc(size / 2, size / 2, size / 2 - 3, 0, Math.PI * 2); g.stroke();
  }

  // ---------- input ----------

  #releaseInput() { this.keys.clear(); this.stick.x = this.stick.y = 0; this.attackHeld = false; this.pointer = null; this.stickId = null; this.actionId = null; }

  #bindInput() {
    const keyName = (e) => (e.key === ' ' ? ' ' : e.key.toLowerCase());
    window.addEventListener('keydown', (e) => {
      if (!this.visible || this.popup || e.target.closest?.('input,textarea')) return;
      const k = keyName(e); this.keys.add(k); this.touchMode = false;
      if (!e.repeat && [' ', 'f', 'j', 'e', 'enter'].includes(k)) this.attackTap = true;
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(keyName(e)));
    window.addEventListener('blur', () => this.#releaseInput());

    const stickEl = this.hud.querySelector('#stick'), act = this.hud.querySelector('#btn-action');
    const radius = () => stickEl.clientWidth / 2;
    const setStick = (cx, cy) => {
      const r = stickEl.getBoundingClientRect(), mx = r.left + r.width / 2, my = r.top + r.height / 2;
      let x = (cx - mx) / radius(), y = -(cy - my) / radius(); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      this.stick.x = x; this.stick.y = y;
    };
    // the joystick zone is the left part of the screen (touch) or the stick itself (mouse)
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.popup) return;
      this.touchMode = e.pointerType !== 'mouse';
      const leftZone = e.clientX < this.cssW * 0.45 && e.clientY > this.cssH * 0.3;
      if (this.touchMode && leftZone && this.stickId == null) {
        this.stickId = e.pointerId; this.canvas.setPointerCapture(e.pointerId);
        // floating stick: jump the base to the finger
        stickEl.style.left = `${e.clientX - radius()}px`; stickEl.style.top = `${e.clientY - radius()}px`; stickEl.style.bottom = 'auto';
        setStick(e.clientX, e.clientY);
        return;
      }
      if (this.inRun) { this.pointer = { id: e.pointerId, x: e.clientX, y: e.clientY }; this.attackCd = 0; this.canvas.setPointerCapture(e.pointerId); }
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stickId) setStick(e.clientX, e.clientY);
      if (this.pointer && e.pointerId === this.pointer.id) { this.pointer.x = e.clientX; this.pointer.y = e.clientY; }
    });
    const up = (e) => {
      if (e.pointerId === this.stickId) { this.stickId = null; this.stick.x = this.stick.y = 0; stickEl.style.left = ''; stickEl.style.top = ''; stickEl.style.bottom = ''; }
      if (this.pointer && e.pointerId === this.pointer.id) { this.pointer = null; this.crackCell = null; }
    };
    this.canvas.addEventListener('pointerup', up); this.canvas.addEventListener('pointercancel', up);

    stickEl.addEventListener('pointerdown', (e) => {
      if (this.popup) return;
      this.touchMode = e.pointerType !== 'mouse';
      this.stickId = e.pointerId; stickEl.setPointerCapture(e.pointerId); setStick(e.clientX, e.clientY); e.preventDefault();
    });
    stickEl.addEventListener('pointermove', (e) => { if (e.pointerId === this.stickId) setStick(e.clientX, e.clientY); });
    const stickUp = (e) => { if (e.pointerId === this.stickId) { this.stickId = null; this.stick.x = this.stick.y = 0; } };
    stickEl.addEventListener('pointerup', stickUp); stickEl.addEventListener('pointercancel', stickUp);

    act.addEventListener('pointerdown', (e) => {
      if (this.popup) return;
      this.touchMode = e.pointerType !== 'mouse';
      this.actionId = e.pointerId; act.setPointerCapture(e.pointerId);
      this.attackTap = true; this.attackHeld = this.inRun; e.preventDefault();
    });
    const actUp = (e) => { if (e.pointerId === this.actionId) { this.actionId = null; this.attackHeld = false; } };
    act.addEventListener('pointerup', actUp); act.addEventListener('pointercancel', actUp);
    this.hud.querySelector('#btn-back').addEventListener('click', () => this.giveUp());
  }
}

const HURT = 'rgba(255,110,110,0.55)', WARN = 'rgba(255,255,140,0.5)';
const tintCache = new Map();
/** A copy of a sprite washed with a colour (works on every browser, unlike canvas filters). */
function tinted(s, col) {
  const key = col; let m = tintCache.get(s.img); if (!m) { m = new Map(); tintCache.set(s.img, m); }
  let c = m.get(key);
  if (!c) {
    c = document.createElement('canvas'); c.width = s.w; c.height = s.h;
    const g = c.getContext('2d'); g.drawImage(s.img, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = col; g.fillRect(0, 0, s.w, s.h);
    m.set(key, c);
  }
  return c;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function setText(el, s) { if (el.textContent !== s) el.textContent = s; }
function setHtml(el, s) { if (el._h !== s) { el._h = s; el.innerHTML = s; } }
export { hex };
