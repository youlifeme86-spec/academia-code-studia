// Character stats shown in the equipment window and used by the world.
// One place so the window and the game can never disagree.
import { BALANCE } from './balance.js';
import { Slot, findItem, gearScore } from './gear.js';
import { weaponType } from './weapons.js';

const tierOf = (lo, slot) => findItem(lo.equipped[slot])?.tier ?? 0;

/**
 * Base stats from main gear, and the extra from worn cave treasures.
 * @param {object} lo loadout
 * @param {{speed:number, attack:number, seconds:number, hearts:number, block?:number}} bonus from gradeCave.sumBonus (+ clothes block)
 * @returns {{base:object, extra:object, total:object}} each {attack, hearts, speed, seconds, pick, block, score, reach, cooldown}
 */
export function playerStats(lo, bonus, b = BALANCE) {
  const wt = weaponType(lo.equipped[Slot.Weapon]);
  const base = {
    attack: 1 + tierOf(lo, Slot.Weapon) + wt.attack,
    hearts: b.playerHearts + tierOf(lo, Slot.Armor),
    speed: b.moveSpeed,
    seconds: b.exploreSeconds + b.petSecondsPerTier * tierOf(lo, Slot.Pet),
    pick: tierOf(lo, Slot.Tool) + wt.pick,
    block: (tierOf(lo, Slot.Armor) >= 1 ? 25 : 0) + wt.block,
    score: gearScore(lo, b),
    reach: wt.reach,          // multiplier on attackReach
    cooldown: wt.cooldown,    // seconds between attacks
  };
  const extra = { attack: bonus.attack, hearts: bonus.hearts, speed: +(b.moveSpeed * bonus.speed).toFixed(2), seconds: bonus.seconds, pick: 0, block: bonus.block ?? 0, score: 0, reach: 0, cooldown: 0 };
  const total = Object.fromEntries(Object.keys(base).map((k) => [k, +(base[k] + extra[k]).toFixed(2)]));
  return { base, extra, total };
}

/** Which worn-treasure slot a treasure type fits: wings go in 'wing', everything else in 'charm'. */
export const wornSlotOf = (type) => (type === 'wing' ? 'wing' : 'charm');
