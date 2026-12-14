/**
 * Runs a grid of launches headlessly and prints where each one ends up.
 * Usage: npm run sweep           (summary grids)
 *        npm run sweep -- --fine (denser grid, outcome counts only)
 */
import { LEVEL } from '../src/data/level';
import { TUNING } from '../src/data/tuning';
import { Simulation } from '../src/sim/simulation';

const fine = process.argv.includes('--fine');
const angles: number[] = [];
for (let a = TUNING.launch.minAngleDeg; a <= TUNING.launch.maxAngleDeg; a += fine ? 2.5 : 10) angles.push(a);
const powers: number[] = [];
for (let p = fine ? 0.1 : 0.2; p <= 1.0001; p += fine ? 0.05 : 0.2) powers.push(Math.round(p * 100) / 100);
if (!fine) powers.unshift(TUNING.launch.minPower);

const lipY = Math.max(...LEVEL.terrainSections.flat().filter((p) => Math.abs(p.x - LEVEL.rampLipX) < 0.01).map((p) => p.y));
/** Ledges and kickers where the boulder's speed decides how far it flies. */
const GATES = [12, 73, 133];
const gateSpeeds = new Map<Simulation, (number | undefined)[]>();

function run(angleDeg: number, power: number): Simulation {
  const sim = new Simulation();
  const speeds: (number | undefined)[] = GATES.map(() => undefined);
  sim.launchBoulder({ angleDeg, power });
  while (sim.phase === 'running') {
    const before = sim.boulderState.x;
    sim.step();
    const b = sim.boulderState;
    GATES.forEach((x, i) => {
      if (speeds[i] === undefined && before < x && b.x >= x) speeds[i] = b.speed;
    });
  }
  gateSpeeds.set(sim, speeds);
  return sim;
}

const runs = angles.map((angleDeg) => powers.map((power) => run(angleDeg, power)));

function grid(title: string, cell: (sim: Simulation) => string): void {
  console.log(`\n${title}`);
  console.log(`  angle | ${powers.map((p) => `p=${p.toFixed(2)}`.padStart(8)).join('')}`);
  runs.forEach((row, i) => console.log(`  ${String(angles[i]).padStart(5)} | ${row.map((s) => cell(s).padStart(8)).join('')}`));
}

const num = (v: number | undefined, digits = 1) => (v === undefined ? '-' : v.toFixed(digits));
if (!fine) {
  GATES.forEach((x, i) => grid(`Speed at x=${x} (m/s)`, (s) => num(gateSpeeds.get(s)![i])));
  grid('Speed crossing the ramp lip (m/s)', (s) => num(s.rampExit ? Math.hypot(s.rampExit.vx, s.rampExit.vy) : undefined));
  grid('Apex above the ramp lip (m)', (s) => num(s.rampExit ? s.apexAfterRamp - lipY : undefined));
  grid('Furthest x reached (m)', (s) => num(s.maxX, 0));
  grid('Run length (s)', (s) => num(s.time));
  grid('Targets destroyed', (s) => `${s.score.destroyed}/${s.targets.length}`);
  grid('Scenery score (base + combo)', (s) => String(s.score.basePoints + s.score.comboBonus));
}
grid('Boss outcome', (s) => s.bossOutcome ?? '');

const all = runs.flat();
const count = (f: (s: Simulation) => boolean) => all.filter(f).length;
const scenery = all.map((s) => s.score.basePoints + s.score.comboBonus).sort((a, b) => a - b);
console.log(`\n${all.length} launches:`);
for (const o of ['hit', 'timing', 'undershoot', 'overshoot', 'no-ramp'] as const) console.log(`  ${o.padEnd(11)} ${count((s) => s.bossOutcome === o)}`);
console.log(`  scenery score min ${scenery[0]}, median ${scenery[scenery.length >> 1]}, max ${scenery[scenery.length - 1]}`);
const times = all.map((s) => s.time).sort((a, b) => a - b);
console.log(`  run length min ${times[0].toFixed(1)} s, median ${times[times.length >> 1].toFixed(1)} s, max ${times[times.length - 1].toFixed(1)} s`);
