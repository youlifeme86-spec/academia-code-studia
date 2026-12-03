// Preview data for the teacher screen: test01 plus four example students with made-up character names.
// Dates are made relative to `now` so the preview always shows a live-looking week. No real student data.
import { dayKey } from './status.js';

export const SUBJECTS = ['국어', '영어', '수학', '과학', '사회', '한국사'];

const at = (now, daysBack, hour) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysBack, hour, 10);

/** One student with `days` of records: pattern(daysBack) → [minutes per subject] or null for no study. */
function student(now, base, pattern, extraToday = {}) {
  const daily = {}; let lastFinish = null;
  for (let b = 20; b >= 0; b--) {
    const by = pattern(b);
    if (!by) continue;
    const min = by.reduce((a, m) => a + m, 0);
    if (!min) continue;
    daily[dayKey(at(now, b, 0))] = { min, bySubject: by, ...(b === 0 ? extraToday : {}) };
    lastFinish = at(now, b, b === 0 ? Math.min(now.getHours(), 19) : 21).toISOString();
  }
  return { active: true, parentCode: Math.random().toString(36).slice(2, 10), ...base, daily, lastFinish };
}

/** Builds the whole preview state. */
export function makeMock(now = new Date()) {
  const d = (b) => dayKey(at(now, b, 0));
  const students = [
    student(now, { id: 'test01', cname: '테스트연구원', school: '고', grade: 1, group: '국영수', goal: 60, consent: d(10), created: d(10), lastLogin: at(now, 0, 9).toISOString(), title: '첫 불꽃', region: 2 },
      (b) => [20, 20, 25, 0, 0, 0].map((m, i) => (b % 3 === i % 3 ? m + 10 : m))),
    student(now, { id: 'star07', cname: '별빛검객', school: '중', grade: 3, group: '영수', goal: 90, consent: d(20), created: d(20), lastLogin: at(now, 4, 22).toISOString(), title: '', region: 1 },
      (b) => (b < 4 ? null : [30, 30, 30, 0, 0, 0])),
    student(now, { id: 'dawn22', cname: '새벽달', school: '고', grade: 2, group: '국영수 EBS', goal: 60, consent: d(15), created: d(15), lastLogin: at(now, 0, 20).toISOString(), title: '연구소 단골', region: 3 },
      (b) => (b === 0 ? [0, 0, 20, 0, 0, 0] : [20, 25, 30, 0, 0, 0]), { unsure: 2 }),
    student(now, { id: 'wind11', cname: '바람결', school: '고', grade: 1, goal: 120, consent: d(18), created: d(18), lastLogin: at(now, 0, 18).toISOString(), title: '숲길 개척자', region: 2 },
      (b) => [30, 40, 40, 10, 10, 0]),
    student(now, { id: 'ember05', cname: '작은불씨', school: '중', grade: 2, goal: 60, consent: d(12), created: d(12), lastLogin: at(now, 1, 21).toISOString(), title: '', region: 1 },
      (b) => (b === 0 ? null : [10, 60, 0, 0, 0, 0]), {}),
  ];
  return {
    students,
    pending: [
      { no: 1, id: 'dawn22', quest: '영단어 20개 암기', kind: '숙제', at: at(now, 0, 20).toISOString() },
      { no: 2, id: 'wind11', quest: '수학 · 심화문제 풀기', kind: '스스로', at: at(now, 0, 18).toISOString() },
      { no: 3, id: 'test01', quest: '국어 · 요약정리하기', kind: '스스로', at: at(now, 1, 21).toISOString() },
    ],
    homework: [
      { no: 1, to: 'all', days: [1, 2, 3, 4, 5], subject: 2, how: 'timer', amount: 30, label: '수학 과제 30분' },
      { no: 2, to: 'all', days: [1, 3, 5], subject: 1, how: 'accept', kind: 3, amount: 0, label: '영단어 20개 암기' },
      { no: 3, to: 'all', days: [2, 4], subject: 1, how: 'timer', amount: 30, label: '영어 과제 30분' },
      { no: 4, to: 'star07', days: [6, 0], subject: 0, how: 'timer', amount: 40, label: '국어 비문학 40분' },
      { no: 5, to: 'all', days: [1, 2, 3, 4, 5], subject: 2, how: 'done', kind: 2, amount: 0, label: '수학 익힘책 4쪽' },
    ],
    scores: [
      { no: 1, id: 'wind11', exam: '2학기 중간', ko: 78, en: 92, ma: 85, extra: { 과학: 88 }, certified: d(3), caveUntil: dayKey(at(now, -11, 0)) },
      { no: 2, id: 'test01', exam: '2학기 중간', ko: 84, en: 88, ma: 91, extra: {}, certified: '', caveUntil: '' },
    ],
    notices: [
      { no: 1, to: 'all', kind: '공지', text: '이번 주 토요일 수업은 오후 2시로 옮겨요.', date: d(1) },
      { no: 2, to: 'all', kind: '업데이트', text: '연구소가 바뀌었어요. 물건을 눌러 보세요.', date: d(0) },
      { no: 3, to: 'wind11', kind: '피드백', text: '영어 꾸준한 거 최고. 이번 주는 과학 하루만 끼워 넣자.', date: d(2) },
    ],
    stamps: { },
    errors: [
      { time: at(now, 1, 22).toISOString(), id: 'ember05', ver: 'v1.5', page: '모닥불', msg: '타이머 저장 실패 (네트워크)' },
    ],
  };
}
