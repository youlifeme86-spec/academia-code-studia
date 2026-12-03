// A small in-memory stand-in for the Apps Script services Code.gs uses, so the server runs under Vitest.
import { readFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import vm from 'node:vm';

/**
 * Like Google Sheets: a leading ' keeps the text as typed (and is dropped); without it, a date-looking
 * text becomes a Date, true/false become booleans and numbers become numbers.
 */
function sheetValue(x) {
  const t = String(x);
  if (t.startsWith("'")) return t.slice(1);
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return new Date(t + 'T00:00:00+09:00');
  if (t === 'true' || t === 'false') return t === 'true';
  if (t !== '' && !isNaN(Number(t))) return Number(t);
  return t;
}

class FakeRange {
  constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
  getValues() { return Array.from({ length: this.nr }, (_, i) => Array.from({ length: this.nc }, (_, j) => this.sh.rows[this.r - 1 + i]?.[this.c - 1 + j] ?? '')); }
  setValues(v) { v.forEach((row, i) => row.forEach((x, j) => { const R = this.r - 1 + i; (this.sh.rows[R] ??= []); this.sh.rows[R][this.c - 1 + j] = sheetValue(x); })); return this; }
  setNumberFormat() { return this; }
}
class FakeSheet {
  constructor(name) { this.name = name; this.rows = []; }
  getRange(r, c, nr = 1, nc = 1) { return new FakeRange(this, r, c, nr, nc); }
  getLastRow() { return this.rows.length; }
  getMaxRows() { return Math.max(1000, this.rows.length); }
  appendRow(v) { this.rows.push(v.map(sheetValue)); }
  deleteRow(r) { this.rows.splice(r - 1, 1); }
  deleteRows(r, n) { this.rows.splice(r - 1, n); }
  setFrozenRows() {}
}

/** Loads Code.gs into a fresh sandbox. `clock` lets a test move time. */
export function loadServer({ now = new Date('2026-12-03T02:00:00Z') } = {}) {
  const sheets = {}, props = {}, cache = {}, alerts = [];
  let clock = now.getTime();
  const RealDate = Date;
  class FakeDate extends RealDate { constructor(...a) { super(...(a.length ? a : [clock])); } static now() { return clock; } }
  const ss = { getSheetByName: (n) => sheets[n] ?? null, insertSheet: (n) => (sheets[n] = new FakeSheet(n)) };
  const ctx = {
    Date: FakeDate, JSON, Math, Number, String, Object, Array, isNaN, Error,
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      getUi: () => ({ alert: (m) => alerts.push(m), prompt: () => ({ getSelectedButton: () => 'OK', getResponseText: () => ctx.__nextPrompt }), Button: { OK: 'OK' }, ButtonSet: { OK_CANCEL: 1 },
        createMenu: () => ({ addItem() { return this; }, addToUi() {} }) }),
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = String(v); } }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache[k] ?? null, put: (k, v) => { cache[k] = String(v); } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { createTextOutput: (t) => ({ t, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
    Utilities: {
      getUuid: () => randomUUID(),
      computeDigest: (_a, s) => [...createHash('sha256').update(s, 'utf8').digest()],
      base64Encode: (b) => Buffer.from(b).toString('base64'),
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      formatDate: (d, tz, pat) => {
        const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
          .formatToParts(d).map((x) => [x.type, x.value]));
        return pat.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute).replace('ss', p.second);
      },
    },
  };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL('../../../apps-script/Code.gs', import.meta.url), 'utf8'), ctx);
  const call = (req) => JSON.parse(JSON.stringify(ctx.handle_(req)));
  const post = (req) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(req) } }).t);
  return { ctx, sheets, props, alerts, call, post, tick: (ms) => { clock += ms; }, setPrompt: (v) => { ctx.__nextPrompt = v; } };
}
