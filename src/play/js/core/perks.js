// In-run growth: XP → level-ups → pick 1 of 3 perks. Lasts one run only.

/** Perk ids. */
export const Perk = { Attack: 0, Speed: 1, Heart: 2, Orb: 3, Reach: 4, Heal: 5 };

/** XP needed from a level to the next. */
export const xpToNext = (level) => 3 + level * 2;

/** Fresh run perks. */
export const newPerks = () => ({ xp: 0, level: 1, attackBonus: 0, hearts: 0, orbs: 0, speedMul: 1, reachMul: 1, picked: [] });

/** Adds XP; returns how many level-ups happened. */
export function addXp(p, n) {
  p.xp += n; let ups = 0;
  while (p.xp >= xpToNext(p.level)) { p.xp -= xpToNext(p.level); p.level++; ups++; }
  return ups;
}

/** Three different perks (no Orb after three orbs). */
export function offerPerks(p, rng) {
  const pool = [Perk.Attack, Perk.Speed, Perk.Heart, Perk.Reach, Perk.Heal];
  if (p.orbs < 3) pool.push(Perk.Orb);
  const res = [];
  for (let i = 0; i < 3; i++) res.push(pool.splice(rng.int(0, pool.length), 1)[0]);
  return res;
}

/** Applies a perk; returns hearts to restore. */
export function applyPerk(p, k) {
  p.picked.push(k);
  switch (k) {
    case Perk.Attack: p.attackBonus++; return 0;
    case Perk.Speed: p.speedMul += 0.15; return 0;
    case Perk.Heart: p.hearts++; return 1;
    case Perk.Orb: p.orbs++; return 0;
    case Perk.Reach: p.reachMul += 0.25; return 0;
    default: return 2;
  }
}

/** Display name. */
export const perkName = (k) => ['공격력 +1', '이동 속도 +15%', '최대 하트 +1', '집중 구슬 (몸 주위를 돌며 공격)', '공격 범위 +25%', '하트 2개 회복'][k];
