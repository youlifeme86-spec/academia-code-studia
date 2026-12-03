// The game's link to the teacher server: login, save sync, study records, error reports.
// Off (everything stays in this browser) when CONFIG.API_URL is empty.
import { CONFIG } from '../config.js';

const SESSION_KEY = 'academia_session_v1';

/** True when the teacher server is set up. */
export const ONLINE = !!CONFIG.API_URL;

/** Sends {action, ...body}; trouble comes back as {ok:false, error, offline:true}. */
export async function api(action, body = {}, { keepalive = false } = {}) {
  try {
    const res = await fetch(CONFIG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, ...body }), keepalive });
    if (!res.ok) return { ok: false, error: `서버 응답이 이상해 (${res.status})`, offline: true };
    return await res.json();
  } catch {
    return { ok: false, error: '인터넷이 끊겼어. 기록은 이 폰에 두었다가 연결되면 보낼게.', offline: true };
  }
}

/** Login session kept in this browser: {token, id, cname}. */
export function loadSession() { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch { return null; } }
export function saveSession(s) { try { if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s)); else localStorage.removeItem(SESSION_KEY); } catch { /* blocked */ } }

let lastError = 0;
/** Sends an error line to the teacher's 오류 tab (at most one every 30 s). */
export function reportError(page, msg) {
  if (!ONLINE || Date.now() - lastError < 30000) return;
  lastError = Date.now();
  const s = loadSession();
  api(s ? 'error.me' : 'error', { token: s?.token, ver: CONFIG.VERSION, page, msg: String(msg).slice(0, 300) });
}
