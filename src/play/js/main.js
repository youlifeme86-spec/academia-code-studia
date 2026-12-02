// Boots the game once the page and the Korean font are ready.
import { AcademiaApp } from './game/app.js';
import { loadSheets, loadImages } from './game/sprites.js';

const $ = (id) => document.getElementById(id);
const start = () => {
  window.academia = new AcademiaApp({
    canvas: $('world'), hud: $('hud'), house: $('house'), modal: $('modal'), toast: $('toast'), toolsBtn: $('btn-tools'), musicBtn: $('btn-music'),
  });
  $('loading').remove();
};
const fonts = document.fonts?.load('16px NanumSquareRound') ?? Promise.resolve();
Promise.race([Promise.all([fonts, loadSheets(), loadImages()]), new Promise((r) => setTimeout(r, 3000))]).then(start);
