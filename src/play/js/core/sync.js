// Pure rules for keeping a student's save in step with the teacher server (apps-script/Code.gs).

/**
 * Which save to play after login or start: the local one, the server one, or a fresh start.
 * A local save that belongs to another student (or nobody) is never kept.
 * Between two saves of the same student the newer savedAt wins.
 * @param {object|null} local parsed local save
 * @param {string|null} serverText save text from the server
 * @param {string} owner the logged-in student id
 * @returns {{use:'local'|'server'|'fresh', data:object|null}}
 */
export function pickSave(local, serverText, owner) {
  let server = null;
  try { server = serverText ? JSON.parse(serverText) : null; } catch { server = null; }
  if (server && server.owner !== owner) server = null;
  const mine = local && local.owner === owner ? local : null;
  if (mine && server) return (server.savedAt ?? 0) > (mine.savedAt ?? 0) ? { use: 'server', data: server } : { use: 'local', data: mine };
  if (server) return { use: 'server', data: server };
  if (mine) return { use: 'local', data: mine };
  return { use: 'fresh', data: null };
}

/**
 * One timer run as a study record for the server ('공부기록' tab).
 * done = finished to the end; a stopped run records the minutes reached and counts as a reset.
 * @param {{subject:number, minutes:number, elapsed:number, topic?:string, understanding?:number}} t timer state
 */
export function makeRecord(t, { done, note = '' }, now = Date.now(), rand = Math.random) {
  return {
    rid: `${now.toString(36)}-${Math.floor(rand() * 1e9).toString(36)}`,
    time: new Date(now).toISOString(),
    subject: t.subject, minutes: done ? t.minutes : Math.floor((t.elapsed ?? 0) / 60),
    done: !!done, unsure: done && t.understanding === 2, topic: t.topic ?? '', note,
  };
}

/** Summary the teacher screen shows: today's goal, worn title, highest unlocked region. */
export function summaryOf(D) { return { goal: D.ledger?.goalMinutes ?? 0, title: D.title ?? '', region: D.progress?.unlockedRegion ?? 1 }; }

/** Days since 1970-01-01 of a yyyy-mm-dd key (the game's day numbers). */
export const dayNumOf = (key) => { const [y, m, d] = key.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };

/**
 * The teacher's exam scores (server '성적' tab) as the game's exams for 시험의 동굴.
 * Scores go by subject index (국어 0, 영어 1, 수학 2; the cave uses these three); uncertified rows stay closed.
 * Local exams made with the test tool (id not starting with 'srv') are kept before them.
 */
export function mergeExams(local, rows) {
  const keep = (local ?? []).filter((e) => !String(e.id).startsWith('srv'));
  const srv = (rows ?? []).map((r) => {
    return { id: 'srv' + r.no, name: r.exam, scores: [r.ko, r.en, r.ma].map((v) => Math.max(0, Math.min(100, Math.round(+v || 0)))),
      certifiedDay: r.certified ? dayNumOf(r.certified) : -1 };
  });
  return [...keep, ...srv];
}

/** Stamp ids from the teacher screen → what the lab shows. */
export const STAMP_LABELS = Object.freeze({ good: '👍 굿', fire: '🔥 불꽃', grow: '🌱 성장', cheer: '🤗 응원' });
