import { describe, expect, it } from 'vitest';
import { LEVEL } from '../src/data/level';
import { BOSS_POINTS, TARGETS } from '../src/data/targets';
import { TUNING } from '../src/data/tuning';
import { BOSS_SHAPE, bossPosition, segmentDistance, sweptBossHit } from '../src/sim/boss';
import { ScoreSystem, comboMultiplier } from '../src/sim/score';
import { Simulation, runToEnd, type SimEvent } from '../src/sim/simulation';

/** Reproducible inputs, found with `npm run sweep -- --fine`. */
const BOSS_HIT = { angleDeg: 0, power: 1 };
const RAMP_MISS = { angleDeg: 0, power: 0.5 };

function play(launch: { angleDeg: number; power: number }): { sim: Simulation; events: SimEvent[] } {
  const sim = new Simulation();
  const events: SimEvent[] = [];
  sim.launchBoulder(launch);
  while (sim.phase === 'running') {
    sim.step();
    events.push(...sim.events);
  }
  return { sim, events };
}

describe('destruction', () => {
  it('scores every target at most once and matches the catalogue', () => {
    const { sim, events } = play(RAMP_MISS);
    const destroyed = events.filter((e) => e.type === 'destroyed');
    const ids = destroyed.map((e) => e.target.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe(sim.score.destroyed);
    expect(sim.targets.filter((t) => t.broken).length).toBe(ids.length);
    expect(sim.score.basePoints).toBe(destroyed.reduce((sum, e) => sum + TARGETS[e.target.kind].points, 0));
    expect(sim.score.total).toBe(destroyed.reduce((sum, e) => sum + e.points, 0) + sim.score.bossBonus);
  });

  it('breaks at least four kinds of scenery in one run', () => {
    const { sim } = play(RAMP_MISS);
    expect(new Set(sim.targets.filter((t) => t.broken).map((t) => t.kind)).size).toBeGreaterThanOrEqual(4);
  });

  it('costs the boulder speed', () => {
    const empty = runToEnd(RAMP_MISS, { ...LEVEL, targets: [] });
    const full = runToEnd(RAMP_MISS);
    expect(Math.hypot(full.rampExit!.vx, full.rampExit!.vy)).toBeLessThan(Math.hypot(empty.rampExit!.vx, empty.rampExit!.vy) - 2);
  });

  it('does not break or score a target the boulder only leans on', () => {
    const level = { ...LEVEL, targets: [{ kind: 'barn' as const, x: 8 }] };
    const sim = runToEnd({ angleDeg: 0, power: TUNING.launch.minPower }, level);
    expect(sim.targets[0].broken).toBe(false);
    expect(sim.score.total).toBe(0);
    expect(sim.endReason).toBe('stopped');
  });

  it('builds a visible combo during a real run', () => {
    const { sim, events } = play(RAMP_MISS);
    expect(sim.score.bestChain).toBeGreaterThanOrEqual(3);
    expect(sim.score.comboBonus).toBeGreaterThan(0);
    expect(events.some((e) => e.type === 'destroyed' && e.multiplier > 1 && e.points > e.base)).toBe(true);
  });
});

describe('combo rule', () => {
  it('uses the tiers from the design', () => {
    expect([1, 2, 3, 5, 6, 9, 10, 25].map(comboMultiplier)).toEqual([1, 1, 1.5, 1.5, 2, 2, 3, 3]);
  });

  it('multiplies only the current target and rounds to the nearest point', () => {
    const score = new ScoreSystem();
    expect(score.addScenery(25, 0).points).toBe(25);
    expect(score.addScenery(25, 0.5).points).toBe(25);
    expect(score.addScenery(5, 1).points).toBe(8); // 5 x 1.5 = 7.5
    expect(score.basePoints).toBe(55);
    expect(score.comboBonus).toBe(3);
  });

  it('resets when the window expires', () => {
    const score = new ScoreSystem();
    for (let i = 0; i < 3; i++) score.addScenery(10, i * 1.4);
    expect(score.activeChain(2.8)).toBe(3);
    expect(score.activeChain(4.4)).toBe(0);
    const next = score.addScenery(10, 4.4);
    expect(next.chain).toBe(1);
    expect(next.multiplier).toBe(1);
  });
});

describe('boss', () => {
  it('follows the same patrol every run', () => {
    expect(bossPosition(LEVEL.boss, 12.3)).toEqual(bossPosition(LEVEL.boss, 12.3));
    const a = new Simulation();
    const b = new Simulation();
    a.launchBoulder(BOSS_HIT);
    b.launchBoulder(RAMP_MISS);
    for (let i = 0; i < 400; i++) {
      a.step();
      b.step();
    }
    expect(a.bossPosition).toEqual(b.bossPosition);
  });

  it('measures segment distance', () => {
    expect(segmentDistance({ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 2, y: 3 }, { x: 2, y: 1 })).toBeCloseTo(1);
    expect(segmentDistance({ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 2, y: 3 }, { x: 2, y: -1 })).toBeCloseTo(0);
    expect(segmentDistance({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 3, y: 4 }, { x: 3, y: 4 })).toBeCloseTo(5);
  });

  it('catches a boulder that crosses the whole boss in one step', () => {
    const at = { x: 100, y: 50 };
    expect(sweptBossHit({ x: 80, y: 50.5 }, { x: 120, y: 50.5 }, 1, at, at)).toBe(true);
    const top = Math.max(...BOSS_SHAPE.map((c) => Math.max(c.a.y, c.b.y) + c.radius));
    expect(sweptBossHit({ x: 80, y: 50 + top + 1.2 }, { x: 120, y: 50 + top + 1.2 }, 1, at, at)).toBe(false);
  });

  it('a known launch hits the boss, scoring the bonus exactly once', () => {
    const { sim, events } = play(BOSS_HIT);
    expect(sim.bossOutcome).toBe('hit');
    expect(sim.score.bossBonus).toBe(BOSS_POINTS);
    expect(events.filter((e) => e.type === 'boss-hit').length).toBe(1);
    expect(events.filter((e) => e.type === 'boss-outcome').length).toBe(1);
    // The hit is a real overlap at the moment it was scored.
    const again = new Simulation();
    again.launchBoulder(BOSS_HIT);
    while (again.bossOutcome === null) again.step();
    const b = again.boulderState;
    const boss = again.bossPosition;
    const gap = Math.min(...BOSS_SHAPE.map((c) => segmentDistance(b, b, { x: boss.x + c.a.x, y: boss.y + c.a.y }, { x: boss.x + c.b.x, y: boss.y + c.b.y }) - c.radius));
    expect(gap).toBeLessThan(TUNING.boulder.radius + 0.8);
  });

  it('a known launch reaches the ramp and misses, with no bonus', () => {
    const { sim, events } = play(RAMP_MISS);
    expect(sim.rampExit).not.toBeNull();
    expect(sim.bossOutcome).not.toBe('hit');
    expect(sim.bossOutcome).not.toBe('no-ramp');
    expect(sim.score.bossBonus).toBe(0);
    expect(events.some((e) => e.type === 'boss-hit')).toBe(false);
  });

  it('reports no-ramp when the boulder never gets there', () => {
    const level = { ...LEVEL, targets: [{ kind: 'barn' as const, x: 8 }] };
    expect(runToEnd({ angleDeg: 0, power: TUNING.launch.minPower }, level).bossOutcome).toBe('no-ramp');
  });
});
