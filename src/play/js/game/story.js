// The opening story: eight picture cards shown once after the first character pick (and again from 기록).
// Pictures are put together from the game's own sprites and buildings, so they always match the art.
import { BELLOC_TINT, RIPPLA_TINT } from '../core/chapters.js';
import { sheets, frameUrl, images } from './sprites.js';
import * as Art from './art.js';
import { esc } from './ui.js';
import { LUMI } from '../core/chapters.js';

/**
 * Opening scenes. bg = CSS background of the stage; pics = [{sheet|building|code, x, y, h, flip}] in % of the stage;
 * who = speaker ('' for narration). {name} and {partner} are replaced with the student's picks.
 */
export const OPENING = [
  { bg: 'room', pics: [{ hero: true, x: 50, y: 92, h: 48 }], clock: '23:59',
    who: '', text: '밤 11시 59분, 책상 앞. 휴대폰 알림이 계속 울린다. "딱 5분만…"' },
  { bg: 'fog', pics: [{ sheet: 'noise_slime', x: 22, y: 84, h: 28 }, { sheet: 'sleepy_bat', x: 42, y: 52, h: 26 }, { sheet: 'alert_bee', x: 62, y: 40, h: 24 }, { sheet: 'procrastination_mushroom', x: 80, y: 84, h: 30, flip: true }],
    who: '', text: '화면이 지지직 흔들리더니 노이즈가 방을 삼켰다. 알림, 졸음, 미루기가 몬스터가 되어 튀어나온다!' },
  { bg: 'day', pics: [{ building: 'house', x: 24, y: 86, h: 40 }, { sheet: 'chronos_wall', x: 74, y: 80, h: 56, flip: true }],
    who: '', text: '눈을 뜨니 낯선 섬, 아카데미아. 섬 한가운데 거대한 시계탑이 23시 59분에 멈춰 있다.' },
  { bg: 'lab', pics: [{ building: 'lab', x: 30, y: 86, h: 60 }, { sheet: 'chaian', x: 74, y: 90, h: 46, flip: true }],
    who: '세라 킴 박사', text: '어서 와, 새 연구원. 이 섬의 시계는 100년째 멈춰 있어. 시계를 움직이던 시간의 조각 7개가 흩어졌거든.' },
  { bg: 'lab', pics: [{ hero: true, x: 38, y: 90, h: 46 }, { partner: true, x: 62, y: 54, h: 28, flip: true }],
    who: '세라 킴 박사', text: '{name}, 이 아이가 네 파트너, {partner}이야. 바깥에서 무언가에 집중하고 온 사람만 "집중의 불꽃"을 가져올 수 있어. 그 불꽃이 노이즈를 태워.' },
  { bg: 'day', pics: [{ sheet: 'pico_b12', x: 50, y: 92, h: 46 }],
    who: '피코 B-12', text: '삐빅! 나는 피코, 마을 심부름 담당이야. 시계탑 앞에만 가면 가슴이 지지직거리는 건… 비밀!' },
  { bg: 'red', pics: [{ sheet: 'gate_warden', x: 50, y: 92, h: 70 }],
    who: '첫 관문의 감시자', text: '시작했다는 증거 없이는 지나갈 수 없다.' },
  { bg: 'night', pics: [{ hero: true, x: 40, y: 92, h: 44 }, { building: 'campfire', x: 64, y: 92, h: 24 }], clock: '30:00',
    who: '', text: '나는 모닥불 앞에 앉아 불꽃을 모은다. 게이지가 차오르고, 손에 든 무기가 빛나기 시작한다.' },
  { bg: 'title', pics: [], title: true,
    who: '', text: '조각을 모아, 멈춘 시간을 다시 움직여라.' },
];

const BG = {
  night: 'radial-gradient(circle at 50% 80%, #6a3a1a 0%, #1a1330 45%, #0b0b1c 100%)',
  fog: 'linear-gradient(#20183a, #3b2d55 60%, #5b4a6b)',
  red: 'radial-gradient(circle at 50% 40%, #6b1f2a, #241020 70%)',
  lab: 'linear-gradient(#183a4a, #0f2430 70%, #0a1820)',
  day: 'linear-gradient(#7fc8f0, #bfe6c4 65%, #6fb35a 66%, #4f8f3f)',
  forest: 'linear-gradient(#3f7a52, #2c5a3c 60%, #2a6a36 61%, #1f4f2a)',
  room: 'linear-gradient(#1b1d3a, #2a2440 60%, #4a3428 61%, #3a281e)',
  title: 'radial-gradient(circle at 50% 45%, #2b4a7a, #10142a 70%)',
  stone: 'linear-gradient(#5a5470, #3e3a52 60%, #6b6476 61%, #4a4558)',
  lake: 'linear-gradient(#1a2a52, #2a3f6e 55%, #2c4a86 56%, #22386a)',
  rust: 'linear-gradient(#6a4a3a, #4a3428 55%, #7a6a5e 56%, #5a4e46)',
};

/** Fills {name} / {partner}. */
export const fillText = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

/** The talk-box face for a card: face = 'hero' | 'partner' | 'lumi' | 'belloc' | 'rippla' | a sheet key. {url, filter} or null. */
function faceOf(face, ctx) {
  if (!face) return null;
  if (face === 'hero') return { url: picUrl({ hero: true }, ctx), filter: '' };
  if (face === 'partner') return { url: picUrl({ partner: true }, ctx), filter: '' };
  if (face === 'rippla') return { url: picUrl({ hero: true }, ctx), filter: RIPPLA_TINT };
  if (face === 'belloc') return sheets.exam_golem ? { url: frameUrl(sheets.exam_golem, 'idle', 0), filter: BELLOC_TINT } : null;
  if (face === 'lumi') return sheets[LUMI.sheet] ? { url: frameUrl(sheets[LUMI.sheet], 'idle', 0), filter: LUMI.filter } : null;
  return sheets[face] ? { url: frameUrl(sheets[face], 'idle', 0), filter: '' } : null;
}

function picUrl(p, ctx) {
  if (p.hero) return ctx.hero ? frameUrl(ctx.hero, 'idle', 0) : Art.player(0).img.toDataURL();
  if (p.partner) return ctx.partner ? frameUrl(ctx.partner, 'idle', 0) : Art.drone().img.toDataURL();
  if (p.sheet) return sheets[p.sheet] ? frameUrl(sheets[p.sheet], 'idle', 0) : '';
  if (p.building === 'campfire') return Art.campfire(1).img.toDataURL();
  if (p.building === 'lab') return Art.lab().img.toDataURL();
  if (p.building === 'house') return Art.house().img.toDataURL();
  return '';
}

/**
 * Shows the opening inside the modal card element. onDone runs after the last card or 건너뛰기.
 * @param {import('./ui.js').Ui} ui
 * @param {{hero:object|null, partner:object|null, name:string, partnerName:string}} ctx
 */
export function playOpening(ui, ctx, onDone) {
  playCards(ui, ctx, OPENING, onDone, { cutPrefix: 'story/cut', end: '눌러서 모험 시작 ▸' });
}

/**
 * Plays any list of story cards (opening or a chapter). opt.cutPrefix = images key prefix for drawn cuts
 * (e.g. 'story/r1in_' → story/r1in_1.png), opt.end = hint on the last card, opt.head = small heading.
 */
export function playCards(ui, ctx, cards, onDone, opt = {}) {
  const OPENING = cards;
  let i = 0;
  const vars = { name: ctx.name, partner: ctx.partnerName };
  let reply = null;   // the reply line after a choice (shown in place of the card's own line)
  const draw = () => {
    const s = OPENING[i], line = reply ?? s;
    // an illustrated cut (assets/story/<prefix>N.png) replaces the sprite collage when it exists
    const cut = opt.cutPrefix ? images[opt.cutPrefix + (i + 1)] : null;
    const pics = cut ? `<img class="cut" src="${cut.src}" alt="">` : (s.pics ?? []).map((p) => { const u = picUrl(p, ctx); return u ? `<img src="${u}" alt="" style="left:${p.x}%;top:${p.y}%;height:${p.h}%;${p.flip ? 'transform:translate(-50%,-100%) scaleX(-1);' : ''}${p.filter ? `filter:${p.filter};` : ''}">` : ''; }).join('');
    const extra = (s.clock ? `<div class="story-clock">${s.clock}</div>` : '') + (s.title ? '<div class="story-title">아카데미아<small>코드 스터디아</small></div>' : '');
    ui.modal(`<div class="story-stage" style="background:${BG[s.bg]}" ${s.choices && !reply ? "" : `data-act="next"`}>${pics}${extra}
        <div class="story-dots">${OPENING.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
        <button class="story-skip" data-act="skip">건너뛰기</button></div>
      <div class="story-text" ${s.choices && !reply ? '' : 'data-act="next"'}>${opt.head && i === 0 ? `<em class="story-head">${esc(opt.head)}</em>` : ''}${line.who ? `<b>${esc(fillText(line.who, vars))}</b>` : ''}<p>${esc(fillText(line.text, vars))}</p>
        ${s.choices && !reply ? choiceHtml(s.choices) : `<small>${i < OPENING.length - 1 ? '눌러서 다음 ▸' : (opt.end ?? '눌러서 계속 ▸')}</small>`}</div>`, {
      next: () => { reply = null; if (++i < OPENING.length) draw(); else { ui.closeModal(); onDone?.(); } },
      pick: (el) => { reply = s.choices[+el.dataset.v].reply; draw(); },
      skip: () => { ui.closeModal(); onDone?.(); },
    }, { cls: 'story' });
  };
  draw();
}

const choiceHtml = (choices) => `<div class="story-choices">${choices.map((c, k) => `<button class="chip" data-act="pick" data-v="${k}">${esc(c.label)}</button>`).join('')}</div>`;

/**
 * A talk box at the bottom of the screen (the game stays visible behind it): face, name and text
 * typed out letter by letter; a tap shows the whole line, the next tap goes on. Cards with choices
 * show two buttons; a choice only changes the next line. Used for chapter middles, campfire talks
 * and other short scenes.
 * @param {import('./ui.js').Ui} ui
 * @param {{hero:object|null, partner:object|null, name:string, partnerName:string}} ctx
 */
export function playTalk(ui, ctx, cards, onDone, opt = {}) {
  let i = 0, reply = null, shown = 0, timer = 0;
  const vars = { name: ctx.name, partner: ctx.partnerName };
  const stop = () => { clearInterval(timer); timer = 0; };
  const finish = () => { stop(); ui.closeModal(); onDone?.(); };
  const draw = () => {
    stop();
    const s = cards[i], line = reply ?? s, text = fillText(line.text, vars), f = faceOf(line.face, ctx);
    const ask = s.choices && !reply;
    shown = 0;
    ui.modal(`<div class="talk-box" ${ask ? '' : 'data-act="next"'}>
        ${f ? `<div class="talk-face"><img src="${f.url}" alt="" style="${f.filter ? `filter:${f.filter}` : ''}"></div>` : ''}
        <div class="talk-body">${opt.head && i === 0 && !reply ? `<em class="story-head">${esc(opt.head)}</em>` : ''}${line.who ? `<b>${esc(fillText(line.who, vars))}</b>` : ''}
          <p class="talk-line"></p>
          ${ask ? choiceHtml(s.choices) : `<small>${i < cards.length - 1 ? '▸' : '닫기 ▸'}</small>`}</div>
        <button class="story-skip" data-act="skip">건너뛰기</button></div>`, {
      next: () => {
        if (shown < text.length) { shown = text.length; paint(); stop(); return; }
        reply = null; if (++i < cards.length) draw(); else finish();
      },
      pick: (el) => { reply = s.choices[+el.dataset.v].reply; draw(); },
      skip: finish,
    }, { cls: 'talk' });
    const el = ui.card.querySelector('.talk-line');
    const paint = () => { el.textContent = text.slice(0, shown); };
    timer = setInterval(() => { shown = Math.min(text.length, shown + 1); paint(); if (shown >= text.length) stop(); }, 28);
  };
  draw();
}
