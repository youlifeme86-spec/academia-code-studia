// Boss list: the weekly boss and each region's final boss.

/** Weekly boss. */
export const WEEKLY_BOSS = {
  id: 'weekly_phone', name: '폰 유혹 킹', subtitle: '주간 보스', kind: 0, hp: 24, weekly: true, region: 0,
  flavor: '알림 풍선을 뿌리며 집중을 끊는다. 이번 주에 공부를 꾸준히 했다면 쉽게 이긴다.',
  rewards: [['boss_essence', 4], ['gel', 3]],
};

const REGION_BOSSES = [
  { id: 'warden', name: '첫 관문의 감시자', subtitle: '1지역 보스 · 3월 모의고사', kind: 1, hp: 40, region: 1, weekly: false,
    flavor: '숲길 꼭대기를 지키는 거대한 눈. 쓰러뜨리면 2지역으로 가는 문이 열린다.', rewards: [['boss_essence', 2], ['iron', 6]] },
  { id: 'chronos', name: '망각의 성벽 크로노스', subtitle: '2지역 보스 · 1학기 중간고사', kind: 2, hp: 60, region: 2, weekly: false,
    flavor: '외운 것을 모래처럼 흘려 버리게 만드는 모래시계.', rewards: [['boss_essence', 3], ['iron', 8]] },
  { id: 'belloc', name: '톱니 기사 벨로크', subtitle: '3지역 보스 · 6월 모의고사', kind: 3, hp: 80, region: 3, weekly: false,
    flavor: '녹슨 도시의 다리를 지키는 기사. 완벽하지 않은 것은 아무것도 건너지 못하게 한다.', rewards: [['boss_essence', 4], ['iron', 10]] },
  { id: 'rippla', name: '물그림자 여왕 리플라', subtitle: '4지역 보스 · 1학기 기말고사', kind: 4, hp: 100, region: 4, weekly: false,
    flavor: '호수에 비친 너를 베껴 싸운다. 언제나 너보다 한 걸음 앞에 있는 너.', rewards: [['boss_essence', 5], ['iron', 12]] },
];

/** A region's final boss, or null. */
export const bossForRegion = (r) => REGION_BOSSES.find((b) => b.region === r) ?? null;
