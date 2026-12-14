import { describe, expect, it } from 'vitest';
import { LEVEL } from '../src/data/level';
import { TUNING } from '../src/data/tuning';
import { aimFromDrag } from '../src/game/input';
import { FixedStepper } from '../src/game/stepper';
import { Simulation, clampLaunch, runToEnd } from '../src/sim/simulation';

const STRONG = { angleDeg: 10, power: 1 };
const WEAK = { angleDeg: 0, power: 0.08 };

function terrainHeightAt(sim: Simulation, x: number): number {
  let best = -Infinity;
  for (let i = 0; i < sim.terrain.length - 1; i++) {
    const a = sim.terrain[i];
    const b = sim.terrain[i + 1];
    if (a.x === b.x || x < Math.min(a.x, b.x) || x > Math.max(a.x, b.x)) continue;
    best = Math.max(best, a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y));
  }
  return best;
}

describe('launch', () => {
  it('does not move before launch', () => {
    const sim = new Simulation();
    const start = sim.boulderState;
    for (let i = 0; i < 120; i++) sim.step();
    expect(sim.boulderState).toEqual(start);
    expect(sim.phase).toBe('aiming');
  });

  it('clamps angle and power', () => {
    expect(clampLaunch({ angleDeg: 200, power: 9 })).toEqual({ angleDeg: TUNING.launch.maxAngleDeg, power: 1 });
    expect(clampLaunch({ angleDeg: -200, power: -1 })).toEqual({
      angleDeg: TUNING.launch.minAngleDeg,
      power: TUNING.launch.minPower,
    });
  });

  it('aim and power materially change the trajectory', () => {
    const at = (angleDeg: number, power: number) => {
      const sim = new Simulation();
      sim.launchBoulder({ angleDeg, power });
      for (let i = 0; i < 180; i++) sim.step();
      return sim.boulderState;
    };
    const base = at(10, 0.6);
    expect(Math.abs(at(10, 1).x - base.x)).toBeGreaterThan(3);
    expect(Math.hypot(at(50, 0.6).x - base.x, at(50, 0.6).y - base.y)).toBeGreaterThan(3);
  });

  it('a weak launch still rolls downhill under gravity', () => {
    expect(runToEnd(WEAK).maxX).toBeGreaterThan(LEVEL.boulderStart.x + 40);
  });
});

describe('run', () => {
  it('is reproducible: the same launch gives the same run', () => {
    const a = runToEnd(STRONG);
    const b = runToEnd(STRONG);
    expect(b.steps).toBe(a.steps);
    expect(b.boulderState).toEqual(a.boulderState);
    expect(b.endReason).toBe(a.endReason);
  });

  it('gives the same result at different display refresh rates', () => {
    const play = (frameSeconds: () => number) => {
      const sim = new Simulation();
      const stepper = new FixedStepper(TUNING.physics.stepSeconds);
      sim.launchBoulder(STRONG);
      while (sim.phase === 'running') {
        for (let n = stepper.advance(frameSeconds()); n > 0; n--) sim.step();
      }
      return { steps: sim.steps, state: sim.boulderState, end: sim.endReason };
    };
    let seed = 7;
    const jitter = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return 0.004 + (seed / 2147483648) * 0.05;
    };
    const at60 = play(() => 1 / 60);
    expect(play(() => 1 / 30)).toEqual(at60);
    expect(play(() => 1 / 144)).toEqual(at60);
    expect(play(jitter)).toEqual(at60);
  });

  it('never tunnels through the terrain on a fast run', () => {
    const sim = new Simulation();
    sim.launchBoulder(STRONG);
    let topSpeed = 0;
    while (sim.phase === 'running') {
      sim.step();
      const b = sim.boulderState;
      topSpeed = Math.max(topSpeed, b.speed);
      const ground = terrainHeightAt(sim, b.x);
      if (ground > -Infinity) expect(b.y).toBeGreaterThan(ground + TUNING.boulder.radius * 0.5);
    }
    expect(topSpeed).toBeGreaterThan(20);
  });

  it('rotates as it rolls', () => {
    const sim = new Simulation();
    sim.launchBoulder(STRONG);
    for (let i = 0; i < 240; i++) sim.step();
    expect(Math.abs(sim.boulderState.angle)).toBeGreaterThan(Math.PI);
  });

  it('a strong launch leaves the ramp airborne', () => {
    const sim = runToEnd(STRONG);
    expect(sim.rampExit).not.toBeNull();
    expect(sim.rampExit!.vy).toBeGreaterThan(5);
    expect(sim.apexAfterRamp).toBeGreaterThan(sim.rampExit!.y + 2);
  });

  it('always ends, by stopping or leaving the level', () => {
    for (const launch of [STRONG, WEAK, { angleDeg: 75, power: 1 }, { angleDeg: -35, power: 0.5 }]) {
      const sim = runToEnd(launch);
      expect(sim.phase).toBe('ended');
      expect(['stopped', 'out-of-bounds', 'timeout']).toContain(sim.endReason);
      expect(sim.time).toBeLessThanOrEqual(TUNING.runEnd.timeoutSeconds + 0.1);
    }
  });

  it('reset restores the starting state', () => {
    const sim = new Simulation();
    const start = sim.boulderState;
    sim.launchBoulder(STRONG);
    for (let i = 0; i < 300; i++) sim.step();
    sim.reset();
    expect(sim.phase).toBe('aiming');
    expect(sim.time).toBe(0);
    expect(sim.rampExit).toBeNull();
    expect(sim.boulderState).toEqual(start);
  });
});

describe('run end', () => {
  it('ends as stopped when the boulder settles in a bowl', () => {
    const bowl = {
      ...LEVEL,
      terrainSections: [
        [
          { x: -20, y: 10 },
          { x: -10, y: 2 },
          { x: 0, y: 0 },
          { x: 10, y: 2 },
          { x: 20, y: 10 },
        ],
      ],
      targets: [],
      boulderStart: { x: -8, y: 2.6 },
      rampLipX: 1000,
    };
    const sim = runToEnd({ angleDeg: 0, power: 0.3 }, bowl);
    expect(sim.endReason).toBe('stopped');
    expect(sim.time).toBeLessThan(30);
    expect(sim.rampExit).toBeNull();
  });
});

describe('aiming', () => {
  it('shoves opposite to the drag', () => {
    // Dragging left and down on screen launches right and up.
    const aim = aimFromDrag(-100, 50, 200);
    expect(aim.angleDeg).toBeCloseTo(26.57, 1);
    expect(aim.power).toBeCloseTo(0.559, 2);
    expect(aim.valid).toBe(true);
    // Dragging left and up launches right and down.
    expect(aimFromDrag(-100, -30, 200).angleDeg).toBeLessThan(0);
  });

  it('clamps power and ignores tiny drags', () => {
    expect(aimFromDrag(-900, 0, 200).power).toBe(1);
    expect(aimFromDrag(-4, 2, 200).valid).toBe(false);
  });
});
