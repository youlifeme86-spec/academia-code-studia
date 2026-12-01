// Field monsters: study distractions as creatures. New kinds join as the path climbs.

/** Monster kinds. */
export const MonsterKind = { Slime: 0, Bat: 1, Mushroom: 2, Bee: 3, Golem: 4 };
const KINDS = [0, 1, 2, 3, 4];

/** First section where a kind can appear. */
export const firstSection = (k) => [1, 2, 3, 4, 6][k] ?? 1;
const weight = (k, s) => (s < firstSection(k) ? 0 : k === MonsterKind.Slime ? 3 : k === MonsterKind.Golem ? 1 : 2);

/** Picks a kind for a section (slimes stay common). */
export function pickMonster(section, rng) {
  const total = KINDS.reduce((a, k) => a + weight(k, section), 0);
  let p = rng.next() * total;
  for (const k of KINDS) { p -= weight(k, section); if (p < 0) return k; }
  return MonsterKind.Slime;
}

/** Stats at a section: hp, xp, speed, aggroRange. */
export function monsterStats(k, section) {
  const g = Math.floor(section / 3);
  switch (k) {
    case MonsterKind.Bat: return { hp: 1 + g, xp: 1, speed: 3.2, aggroRange: 4 };
    case MonsterKind.Mushroom: return { hp: 3 + g, xp: 2, speed: 0, aggroRange: 6 };
    case MonsterKind.Bee: return { hp: 2 + g, xp: 2, speed: 9, aggroRange: 6 };
    case MonsterKind.Golem: return { hp: 6 + g * 2, xp: 4, speed: 1.3, aggroRange: 3.5 };
    default: return { hp: 2 + g, xp: 1, speed: 2.6, aggroRange: 2.6 };
  }
}

/** Display name. */
export const monsterName = (k) => ['노이즈 슬라임', '졸음 박쥐', '미루기 버섯', '알림 벌', '시험지 골렘'][k] ?? '노이즈 슬라임';
