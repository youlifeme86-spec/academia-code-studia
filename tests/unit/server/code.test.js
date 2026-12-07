import { describe, it, expect } from 'vitest';
import { loadServer } from './gasFake.js';

/** A server after [처음 설치] with teacher password 'teacherpass1'; returns the test01 password from the alert. */
function installed() {
  const S = loadServer(); S.setPrompt('teacherpass1'); S.ctx.setupMenu();
  const pw = /비밀번호: (\w+)/.exec(S.alerts[0])[1];
  return { S, pw, admin: () => S.call({ action: 'adminLogin', id: 'teacher', pw: 'teacherpass1' }).token };
}

describe('apps-script server: setup and login', () => {
  it('setup makes every tab, the teacher password and test01, without storing passwords in plain text', () => {
    const { S, pw } = installed();
    expect(Object.keys(S.sheets)).toEqual(['계정', '저장', '공부기록', '숙제', '인증요청', '성적', '공지편지', '오류', '설정']);
    expect(pw).toMatch(/^[a-z]{3}\d{3}$/);
    const sheetText = JSON.stringify(S.sheets) + JSON.stringify(S.props);
    expect(sheetText).not.toContain(pw); expect(sheetText).not.toContain('teacherpass1');
  });
  it('running setup again keeps accounts and does not ask for a new password', () => {
    const { S } = installed(); S.ctx.setupMenu();
    expect(S.sheets['계정'].rows).toHaveLength(2);
    expect(S.alerts[1]).not.toContain('test01');
  });
  it('the test01 menu sets a chosen short password, or makes one when left empty', () => {
    const { S, pw } = installed();
    S.setPrompt('1111'); S.ctx.resetTestPasswordMenu();
    expect(S.call({ action: 'login', id: 'test01', pw: '1111' }).ok).toBe(true);
    expect(S.call({ action: 'login', id: 'test01', pw }).ok).toBe(false);
    S.setPrompt(''); S.ctx.resetTestPasswordMenu();
    expect(S.alerts.at(-1)).toMatch(/test01 새 비밀번호: [a-z]{3}\d{3}$/);
  });
  it('refuses wrong passwords and locks after ten tries', () => {
    const { S, pw } = installed();
    expect(S.call({ action: 'login', id: 'test01', pw: 'nope' }).ok).toBe(false);
    for (let i = 0; i < 10; i++) S.call({ action: 'login', id: 'test01', pw: 'nope' });
    expect(S.call({ action: 'login', id: 'test01', pw }).error).toContain('막혔어');
    expect(S.call({ action: 'adminLogin', id: 'teacher', pw: 'bad' }).ok).toBe(false);
  });
  it('student login returns a token, profile and no secret fields', () => {
    const { S, pw } = installed();
    const r = S.call({ action: 'login', id: 'TEST01', pw });
    expect(r.ok).toBe(true); expect(r.token.length).toBeGreaterThan(40);
    expect(r.profile).toEqual({ id: 'test01', cname: '테스트연구원', school: '고', grade: 1, group: '국영수', goal: 60, test: true });
    expect(JSON.stringify(r)).not.toMatch(/salt|hash|parentCode/);
    expect(r.save).toBeNull();
  });
  it('admin requests need a live teacher token and a teacher password change ends old logins', () => {
    const { S, admin } = installed(); const t = admin();
    expect(S.call({ action: 'admin.load', token: 'x' }).relogin).toBe(true);
    expect(S.call({ action: 'admin.load', token: t }).ok).toBe(true);
    S.setPrompt('anotherpass9'); S.ctx.changeAdminPasswordMenu();
    expect(S.call({ action: 'admin.load', token: t }).relogin).toBe(true);
  });
  it('doPost answers JSON, and bad JSON is a friendly error', () => {
    const { S } = installed();
    expect(S.post({ action: 'nothing' }).ok).toBe(false);
    expect(JSON.parse(S.ctx.doPost({ postData: { contents: '{oops' } }).t).error).toBe('요청을 읽지 못했어요');
  });
});

describe('apps-script server: student records', () => {
  it('push stores the save in chunks, adds each timer record once and fills the teacher daily view', () => {
    const { S, pw, admin } = installed();
    const tok = S.call({ action: 'login', id: 'test01', pw }).token;
    const big = JSON.stringify({ blob: 'x'.repeat(60000) });
    const recs = [{ rid: 'a1', time: '2026-12-03T01:00:00Z', subject: 2, minutes: 30, done: true }, { rid: 'a2', time: '2026-12-03T01:40:00Z', subject: 1, minutes: 5, done: false, unsure: true }];
    expect(S.call({ action: 'push', token: tok, save: big, records: recs, summary: { goal: 90, title: '첫 불꽃', region: 2 } }).added).toBe(2);
    expect(S.call({ action: 'push', token: tok, records: recs }).added).toBe(0);
    expect(S.call({ action: 'login', id: 'test01', pw }).save).toBe(big);
    const st = S.call({ action: 'admin.load', token: admin() }).data.students[0];
    expect(st.daily['2026-12-03']).toEqual({ min: 30, bySubject: [0, 0, 30, 0, 0, 0], unsure: 1, resets: 1 });
    expect(st).toMatchObject({ goal: 90, title: '첫 불꽃', region: 2, lastFinish: '2026-12-03T01:00:00.000Z' });
  });
  it('a record late in the Seoul evening lands on the Seoul day', () => {
    const { S, pw, admin } = installed();
    const tok = S.call({ action: 'login', id: 'test01', pw }).token;
    S.call({ action: 'push', token: tok, records: [{ rid: 'n1', time: '2026-12-02T15:30:00Z', subject: 0, minutes: 30, done: true }] });   // 00:30 KST on 12-03
    expect(Object.keys(S.call({ action: 'admin.load', token: admin() }).data.students[0].daily)).toEqual(['2026-12-03']);
  });
  it('proof goes to the teacher once, and the decision comes back in the inbox', () => {
    const { S, pw, admin } = installed();
    const tok = S.call({ action: 'login', id: 'test01', pw }).token;
    const q = { action: 'proof', token: tok, qid: 'm1', quest: '영단어 20개 암기', kind: '숙제', day: '2026-12-03' };
    expect(S.call(q)).toMatchObject({ no: 1, state: '대기' });
    expect(S.call(q).no).toBe(1);
    const t = admin();
    expect(S.call({ action: 'admin.load', token: t }).data.pending).toHaveLength(1);
    const after = S.call({ action: 'admin.decide', token: t, no: 1, ok: true });
    expect(after.data.pending).toHaveLength(0);
    expect(S.call({ action: 'pull', token: tok }).inbox.decisions).toEqual([{ no: 1, qid: 'm1', day: '2026-12-03', quest: '영단어 20개 암기', ok: true }]);
  });
  it('a paused account cannot sync, and a new password ends the old token', () => {
    const { S, pw, admin } = installed();
    const tok = S.call({ action: 'login', id: 'test01', pw }).token, t = admin();
    S.call({ action: 'admin.toggle', token: t, sid: 'test01' });
    expect(S.call({ action: 'pull', token: tok }).ok).toBe(false);
    S.call({ action: 'admin.toggle', token: t, sid: 'test01' });
    const np = S.call({ action: 'admin.newpw', token: t, sid: 'test01' }).result.pw;
    expect(S.call({ action: 'pull', token: tok }).relogin).toBe(true);
    expect(S.call({ action: 'login', id: 'test01', pw: np }).ok).toBe(true);
  });
});

describe('apps-script server: teacher actions', () => {
  it('creates students with the same rules as the admin screen', () => {
    const { S, admin } = installed();
    const r = S.call({ action: 'admin.create', token: admin(), students: [
      { id: 'star07', cname: '별빛검객', school: '중', grade: 3, group: '영수', goal: 90, consent: '2026-12-01' },
      { id: 'Bad Id', cname: 'x', consent: '2026-12-01' }, { id: 'nocon', cname: '무동의' }, { id: 'test01', cname: '중복', consent: '2026-12-01' }] });
    expect(r.result[0]).toMatchObject({ id: 'star07', cname: '별빛검객' });
    expect(r.result.slice(1).map((x) => !!x.error)).toEqual([true, true, true]);
    expect(r.data.students.map((s) => s.id)).toEqual(['test01', 'star07']);
  });
  it('homework, notices and stamps reach the right student only', () => {
    const { S, pw, admin } = installed(); const t = admin();
    S.call({ action: 'admin.create', token: t, students: [{ id: 'star07', cname: '별빛검객', consent: '2026-12-01' }] });
    S.call({ action: 'admin.hwAdd', token: t, hw: { to: 'all', days: [1, 3], subject: 2, how: 'timer', amount: 30, label: '수학 30분' } });
    S.call({ action: 'admin.hwAdd', token: t, hw: { to: 'star07', days: [6], subject: 0, how: 'done', kind: 2, label: '국어' } });
    S.call({ action: 'admin.noticeAdd', token: t, notice: { to: 'star07', kind: '피드백', text: '좋아' } });
    const d = S.call({ action: 'admin.stamp', token: t, sid: 'test01', k: 'fire', msg: '최고' }).data;
    expect(d.stamps['test01|2026-12-03']).toEqual({ k: 'fire', msg: '최고' });
    S.call({ action: 'admin.stamp', token: t, sid: 'test01', k: 'good', msg: '' });
    const box = S.call({ action: 'login', id: 'test01', pw }).inbox;
    expect(box.homework.map((h) => h.label)).toEqual(['수학 30분']);
    expect(box.homework[0].days).toEqual([1, 3]);
    expect(box.letters).toEqual([expect.objectContaining({ kind: '도장', stamp: 'good' })]);
  });
  it('certifying a score opens the cave for 14 days and deleting a student removes their rows', () => {
    const { S, admin } = installed(); const t = admin();
    S.call({ action: 'admin.scoreAdd', token: t, score: { id: 'test01', exam: '2학기 기말', ko: 80, en: 90, ma: 100, extra: { 과학: 85 } } });
    const sc = S.call({ action: 'admin.certify', token: t, no: 1 }).data.scores[0];
    expect(sc).toMatchObject({ certified: '2026-12-03', caveUntil: '2026-12-17', extra: { 과학: 85 } });
    const d = S.call({ action: 'admin.del', token: t, sid: 'test01' }).data;
    expect(d.students).toHaveLength(0); expect(d.scores).toHaveLength(0);
  });
  it('the parent link shows the record without a name and stops working after a new link', () => {
    const { S, admin } = installed(); const t = admin();
    const code = S.call({ action: 'admin.load', token: t }).data.students[0].parentCode;
    const r = S.call({ action: 'report', p: code });
    expect(r.ok).toBe(true); expect(JSON.stringify(r)).not.toContain('테스트연구원');
    S.call({ action: 'admin.plink', token: t, sid: 'test01' });
    expect(S.call({ action: 'report', p: code }).ok).toBe(false);
  });
});

describe('apps-script server: pull with save', () => {
  it('pull can bring the save back for another device and keeps topic and note on records', () => {
    const { S, pw, admin } = installed();
    const tok = S.call({ action: 'login', id: 'test01', pw }).token;
    expect(S.call({ action: 'pull', token: tok, withSave: true }).save).toBeNull();
    S.call({ action: 'push', token: tok, save: '{"a":1}', records: [{ rid: 'r', subject: 0, minutes: 30, done: true, topic: '비문학', note: '요약 한 줄' }] });
    expect(S.call({ action: 'pull', token: tok, withSave: true })).toMatchObject({ save: '{"a":1}', saveUpdated: expect.any(String) });
    expect(S.sheets['공부기록'].rows[1].slice(-2)).toEqual(['비문학', '요약 한 줄']);
    expect(admin()).toBeTruthy();
  });
});

describe('apps-script server: redo after 반려', () => {
  it('a sent-back quest can be sent again the same day', () => {
    const { S, pw, admin } = installed();
    const tok = S.call({ action: 'login', id: 'test01', pw }).token, t = admin();
    const q = { action: 'proof', token: tok, qid: 'hw2', quest: '암기', kind: '숙제', day: '2026-12-03' };
    S.call(q); S.call({ action: 'admin.decide', token: t, no: 1, ok: false });
    expect(S.call(q)).toMatchObject({ no: 2, state: '대기' });
  });
});

describe('apps-script server: sheets that turn text into dates', () => {
  it('keeps dates as text, and still reads rows the sheet already turned into dates', () => {
    const { S, admin } = installed();
    const st = S.call({ action: 'admin.load', token: admin() }).data.students[0];
    expect(st).toMatchObject({ created: '2026-12-03', consent: '2026-12-03', active: true, goal: 60 });
    const row = S.sheets['계정'].rows[1];
    row[6] = new Date('2026-11-20T00:00:00+09:00'); row[8] = true; row[5] = 90;   // as an old row stored without '
    expect(S.call({ action: 'admin.load', token: admin() }).data.students[0]).toMatchObject({ consent: '2026-11-20', active: true, goal: 90 });
  });
});

describe('apps-script server: class board', () => {
  it('sends this week minutes and streak by character name only', () => {
    const { S, pw, admin } = installed(); const t = admin();
    S.call({ action: 'admin.create', token: t, students: [{ id: 'kim1', cname: '별빛검객', school: '중', grade: 2, group: '국영수', goal: 60, consent: '2026-12-01' }] });
    const tok = S.call({ action: 'login', id: 'test01', pw }).token;
    const now = S.ctx.Date.now();
    const box = S.call({ action: 'push', token: tok, records: [{ rid: 'a', time: now, subject: 2, minutes: 30, done: true }, { rid: 'b', time: now, subject: 1, minutes: 60, done: false }] }).inbox;
    const me = box.board.find((r) => r.me);
    expect(me).toMatchObject({ name: '테스트연구원', week: 30, streak: 1 });
    expect(box.board.map((r) => r.name)).toContain('별빛검객');
    expect(JSON.stringify(box.board)).not.toMatch(/kim1|test01/);
  });
  it('hides test accounts from real students', () => {
    const { S, admin } = installed(); const t = admin();
    const pw = S.call({ action: 'admin.create', token: t, students: [{ id: 'kim1', cname: '별빛검객', school: '중', grade: 2, group: '국영수', goal: 60, consent: '2026-12-01' }] }).result[0].pw;
    const tok = S.call({ action: 'login', id: 'kim1', pw }).token;
    const board = S.call({ action: 'pull', token: tok }).inbox.board;
    expect(board.map((r) => r.name)).toEqual(['별빛검객']);
  });
  it('the parent report counts teacher quest requests', () => {
    const { S, pw, admin } = installed(); const t = admin();
    const tok = S.call({ action: 'login', id: 'test01', pw }).token;
    S.call({ action: 'proof', token: tok, qid: 'hw1', quest: '영단어', kind: '숙제' });
    const code = S.call({ action: 'admin.load', token: t }).data.students[0].parentCode;
    expect(S.call({ action: 'report', p: code }).report.quests).toEqual({ asked: 1, ok: 0, waiting: 1 });
  });
});
