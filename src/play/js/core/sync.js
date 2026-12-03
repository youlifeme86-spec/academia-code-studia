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
