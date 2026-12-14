import { BOSS_POINTS, COMBO } from '../data/targets';

export interface Award {
  base: number;
  points: number;
  multiplier: number;
  /** Position of this hit in the current chain, starting at 1. */
  chain: number;
}

export function comboMultiplier(chain: number): number {
  return COMBO.tiers.find((t) => chain >= t.fromHit)?.multiplier ?? 1;
}

/** Keeps the run's score. Time is simulated seconds, so pausing never breaks a combo. */
export class ScoreSystem {
  basePoints = 0;
  comboBonus = 0;
  bossBonus = 0;
  destroyed = 0;
  bestChain = 0;
  private chain = 0;
  private lastHitTime = -Infinity;

  get total(): number {
    return this.basePoints + this.comboBonus + this.bossBonus;
  }

  /** Chain length still alive at `time`, or 0 once the window has run out. */
  activeChain(time: number): number {
    return time - this.lastHitTime <= COMBO.windowSeconds ? this.chain : 0;
  }

  /** Fraction of the combo window left at `time`, 0..1. */
  windowLeft(time: number): number {
    return this.activeChain(time) ? 1 - (time - this.lastHitTime) / COMBO.windowSeconds : 0;
  }

  addScenery(base: number, time: number): Award {
    this.chain = this.activeChain(time) + 1;
    this.lastHitTime = time;
    this.bestChain = Math.max(this.bestChain, this.chain);
    const multiplier = comboMultiplier(this.chain);
    const points = Math.round(base * multiplier);
    this.basePoints += base;
    this.comboBonus += points - base;
    this.destroyed++;
    return { base, points, multiplier, chain: this.chain };
  }

  /** The boss is a fixed bonus, outside the combo, awarded at most once. */
  addBoss(): number {
    if (this.bossBonus > 0) return 0;
    this.bossBonus = BOSS_POINTS;
    return BOSS_POINTS;
  }
}
