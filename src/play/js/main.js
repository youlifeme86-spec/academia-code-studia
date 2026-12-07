// Boots the game once the page and the Korean font are ready.
import { AcademiaApp } from './game/app.js';
import { loadSheets, loadImages } from './game/sprites.js';

const $ = (id) => document.getElementById(id);
// the teacher's 보호자 링크 (?p=code) opens the parent report instead of the game
const parentCode = new URLSearchParams(location.search).get('p');
const start = () => {
  window.academia = new AcademiaApp({
    canvas: $('world'), hud: $('hud'), house: $('house'), modal: $('modal'), toast: $('toast'), toolsBtn: $('btn-tools'), musicBtn: $('btn-music'),
  });
  $('loading').remove();
};
const fonts = document.fonts?.load('16px NanumSquareRound') ?? Promise.resolve();
if (parentCode) import('./game/report.js').then((m) => m.showReport(parentCode));
else Promise.race([Promise.all([fonts, loadSheets(), loadImages()]), new Promise((r) => setTimeout(r, 3000))]).then(start);
