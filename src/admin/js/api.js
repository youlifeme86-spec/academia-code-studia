// Talks to the Apps Script server (apps-script/Code.gs). One POST per request, JSON in a text/plain body
// so the browser sends it without a CORS preflight (Apps Script web apps cannot answer one).
import { CONFIG } from './config.js';

/** True when a server address is set; otherwise the screen runs as a preview on example data. */
export const SERVER = !!CONFIG.API_URL;

/**
 * Sends {action, ...body} and returns the server's JSON answer.
 * Network trouble comes back as {ok:false, error} instead of throwing.
 * @param {string} action e.g. 'adminLogin', 'admin.stamp'
 * @param {object} body
 * @param {typeof fetch} [fetcher] for tests
 */
export async function api(action, body = {}, fetcher = globalThis.fetch) {
  try {
    const res = await fetcher(CONFIG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, ...body }), redirect: 'follow' });
    if (!res.ok) return { ok: false, error: `서버 응답이 이상해요 (${res.status})` };
    return await res.json();
  } catch {
    return { ok: false, error: '서버에 닿지 못했어요. 인터넷 연결을 확인해 주세요.' };
  }
}
