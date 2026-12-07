// The opening story: eight picture cards shown once after the first character pick (and again from 기록).
// Pictures are put together from the game's own sprites and buildings, so they always match the art.
import { sheets, frameUrl, images } from './sprites.js';
import * as Art from './art.js';
import { esc } from './ui.js';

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
    who: '', text: '눈을 뜨니 낯선 마을, 아카데미아. 멀리 금 간 시계탑, 망각의 성벽 크로노스가 보인다.' },
  { bg: 'lab', pics: [{ building: 'lab', x: 30, y: 86, h: 60 }, { sheet: 'chaian', x: 74, y: 90, h: 46, flip: true }],
    who: '세라 킴 박사', text: '어서 와, 새 연구원. 잡념들이 시간을 갉아먹어서, 사람들이 배운 걸 잊어 가고 있어.' },
  { bg: 'lab', pics: [{ hero: true, x: 38, y: 90, h: 46 }, { partner: true, x: 62, y: 54, h: 28, flip: true }],
    who: '세라 킴 박사', text: '{name}, 이 아이가 네 파트너, {partner}이야. 네가 집중한 시간만큼 이 아이가 힘을 줄 거야.' },
  { bg: 'red', pics: [{ sheet: 'gate_warden', x: 50, y: 92, h: 70 }],
    who: '첫 관문의 감시자', text: '집중의 증명 없이는 지나갈 수 없다.' },
  { bg: 'night', pics: [{ hero: true, x: 40, y: 92, h: 44 }, { building: 'campfire', x: 64, y: 92, h: 24 }], clock: '30:00',
    who: '', text: '나는 모닥불 앞에 앉아 타이머를 켠다. 게이지가 차오르고, 손에 든 무기가 빛나기 시작한다.' },
  { bg: 'title', pics: [], title: true,
    who: '', text: '오늘의 한 시간이, 내일의 나를 지킨다.' },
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
};

/** Fills {name} / {partner}. */
export const fillText = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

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
  const draw = () => {
    const s = OPENING[i];
    // an illustrated cut (assets/story/<prefix>N.png) replaces the sprite collage when it exists
    const cut = opt.cutPrefix ? images[opt.cutPrefix + (i + 1)] : null;
    const pics = cut ? `<img class="cut" src="${cut.src}" alt="">` : s.pics.map((p) => { const u = picUrl(p, ctx); return u ? `<img src="${u}" alt="" style="left:${p.x}%;top:${p.y}%;height:${p.h}%;${p.flip ? 'transform:translate(-50%,-100%) scaleX(-1)' : ''}">` : ''; }).join('');
    const extra = (s.clock ? `<div class="story-clock">${s.clock}</div>` : '') + (s.title ? '<div class="story-title">아카데미아<small>코드 스터디아</small></div>' : '');
    ui.modal(`<div class="story-stage" style="background:${BG[s.bg]}" data-act="next">${pics}${extra}
        <div class="story-dots">${OPENING.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
        <button class="story-skip" data-act="skip">건너뛰기</button></div>
      <div class="story-text" data-act="next">${opt.head && i === 0 ? `<em class="story-head">${esc(opt.head)}</em>` : ''}${s.who ? `<b>${esc(fillText(s.who, vars))}</b>` : ''}<p>${esc(fillText(s.text, vars))}</p>
        <small>${i < OPENING.length - 1 ? '눌러서 다음 ▸' : (opt.end ?? '눌러서 계속 ▸')}</small></div>`, {
      next: () => { if (++i < OPENING.length) draw(); else { ui.closeModal(); onDone?.(); } },
      skip: () => { ui.closeModal(); onDone?.(); },
    }, { cls: 'story' });
  };
  draw();
}
