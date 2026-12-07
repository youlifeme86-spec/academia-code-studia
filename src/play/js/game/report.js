// The parent report page (opened from the teacher's 보호자 링크, ?p=code). Replaces the game on that link.
import { api, ONLINE } from './net.js';
import { reportView, headline } from '../core/parentReport.js';
import { esc } from './ui.js';

const fmt = (m) => (m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}` : `${m}분`);
const seoulToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());

/** Draws the report into document.body. */
export async function showReport(code) {
  document.body.className = 'report-page';
  document.body.innerHTML = '<main class="rp"><p class="rp-wait">자녀의 공부 기록을 불러오는 중이에요…</p></main>';
  const main = document.querySelector('main');
  if (!ONLINE) { main.innerHTML = '<p class="rp-wait">아직 선생님 서버가 연결되지 않았어요.</p>'; return; }
  const res = await api('report', { p: code });
  if (!res.ok) { main.innerHTML = `<p class="rp-wait">${esc(res.error || '불러오지 못했어요. 잠시 뒤 다시 열어 주세요.')}</p>`; return; }
  const v = reportView(res.report, seoulToday());
  const max = Math.max(v.goal, 30, ...v.chart.map((c) => c.min));
  const bars = v.chart.map((c, i) => `<div class="rp-bar ${c.goal ? 'goal' : ''}" title="${c.date} ${c.min}분"><i style="height:${Math.round((c.min / max) * 100)}%"></i>${i % 7 === 6 ? `<small>${c.date.slice(5).replace('-', '/')}</small>` : ''}</div>`).join('');
  const goalLine = v.goal ? `<div class="rp-goal" style="bottom:${Math.round((v.goal / max) * 100)}%"><span>하루 목표 ${v.goal}분</span></div>` : '';
  const mix = v.mix.length ? v.mix.map((s) => `<li><b>${esc(s.subject)}</b><span class="rp-mix"><i style="width:${s.pct}%"></i></span><small>${fmt(s.min)} · ${s.pct}%</small></li>`).join('') : '<li class="dim">아직 기록이 없어요.</li>';
  const scores = v.scores.length ? `<section><h2>시험 점수 <small>선생님이 확인한 점수</small></h2><table class="rp-table"><tr><th>시험</th><th>국어</th><th>영어</th><th>수학</th></tr>
      ${v.scores.map((s) => `<tr><td>${esc(s.exam)}</td><td>${s.ko ?? '-'}</td><td>${s.en ?? '-'}</td><td>${s.ma ?? '-'}</td></tr>`).join('')}</table></section>` : '';
  const notes = v.notes.length ? `<section><h2>선생님 한마디</h2>${v.notes.map((n) => `<p class="rp-note"><small>${esc(n.date)}</small>${esc(n.text)}</p>`).join('')}</section>` : '';
  main.innerHTML = `
    <header><h1>자녀 공부 리포트</h1><p>${esc(v.school ?? '')}${v.grade ? ` ${v.grade}학년` : ''} · 최근 4주 · ${seoulToday()} 기준</p></header>
    <p class="rp-head">${esc(headline(v))}</p>
    <section class="rp-cards">
      <div><b>${fmt(v.thisWeek)}</b><small>이번 주 공부</small><em class="${v.diff >= 0 ? 'up' : 'down'}">지난주 같은 요일까지 ${fmt(v.lastSameDays)}</em></div>
      <div><b>${v.studyDays}일</b><small>최근 4주 공부한 날</small><em>목표 달성 ${v.goalDays}일</em></div>
      <div><b>${v.streak}일</b><small>연속 공부</small><em>마지막 기록 ${v.lastStudy ? v.lastStudy.slice(5).replace('-', '/') : '-'}</em></div>
      <div><b>${v.questRate === null ? '-' : v.questRate + '%'}</b><small>선생님 과제 확인</small><em>확인 ${v.quests.ok}개 · 대기 ${v.quests.waiting}개</em></div>
    </section>
    <section><h2>날짜별 공부 시간 <small>끝까지 마친 집중 시간만 세요</small></h2><div class="rp-chart">${goalLine}${bars}</div></section>
    <section><h2>과목별 비율 <small>최근 4주</small></h2><ul class="rp-list">${mix}</ul></section>
    <section><h2>집중 습관</h2><p>중간에 멈춘 집중 시간 <b>${v.resets}번</b>, 공부 뒤 "잘 모르겠음"으로 체크한 공부 <b>${v.unsure}번</b>.
      ${v.unsure > 0 ? '모르는 부분을 스스로 표시했다는 뜻이에요. 다음 수업에서 선생님이 함께 봐요.' : ''}</p></section>
    ${scores}${notes}
    <footer>이 링크는 이 학생의 보호자만을 위한 주소예요. 다른 분과 나누지 말아 주세요. 링크가 바뀌면 예전 주소는 열리지 않아요.</footer>`;
}
