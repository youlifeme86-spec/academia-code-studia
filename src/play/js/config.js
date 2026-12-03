// Where the game talks to. API_URL stays empty until the teacher's Apps Script server is deployed:
// then the game asks for an id and password and keeps each student's save on the server.
export const CONFIG = {
  /** Apps Script web app URL (https://script.google.com/macros/s/…/exec). Empty = this browser only, no login. */
  API_URL: 'https://script.google.com/macros/s/AKfycbyM8b_vp4Et-mtWfzAkVDavrVkIL3WQVIlVvS2Yk-N36HprPe13_0392abidVoBWLmK/exec',
  /** Shown in error reports so the teacher knows which build a student had. */
  VERSION: 'web-1.6',
};
