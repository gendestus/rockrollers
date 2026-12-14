import { Body, Box, Chain, Circle, Contact, Vec2, World } from 'planck';
import { LEVEL, type LevelData, type Point } from '../data/level';
import { TARGETS, type TargetKind, type TargetSpec } from '../data/targets';
import { TUNING } from '../data/tuning';
import { bossLane, bossPosition, sweptBossHit } from './boss';
import { ScoreSystem } from './score';
import { buildTerrainPolyline, groundAt } from './terrain';

export type RunPhase = 'aiming' | 'running' | 'ended';
export type EndReason = 'stopped' | 'out-of-bounds' | 'timeout';
export type BossOutcome = 'hit' | 'undershoot' | 'overshoot' | 'timing' | 'no-ramp';

/** A launch is fully described by these two numbers, which makes runs reproducible. */
export interface LaunchInput {
  /** Degrees above (+) or below (-) horizontal, pointing downhill. */
  angleDeg: number;
  /** 0..1 fraction of full power. */
  power: number;
}

/** What the boulder was doing as it crossed the ramp lip. */
export interface RampExit {
  time: number;
  y: number;
  vx: number;
  vy: number;
}

export interface Target {
  id: number;
  kind: TargetKind;
  spec: TargetSpec;
  x: number;
  /** Ground height and slope where it stands. */
  y: number;
  slope: number;
  broken: boolean;
  brokenAt: number;
}

/** Things that happened during a step, for effects, sound and the HUD. They never feed back into physics. */
export type SimEvent =
  | { type: 'destroyed'; target: Target; x: number; y: number; vx: number; vy: number; impact: number; base: number; points: number; multiplier: number; chain: number }
  | { type: 'thud'; target: Target; x: number; y: number; impact: number }
  | { type: 'land'; x: number; y: number; impact: number }
  | { type: 'boss-hit'; x: number; y: number; points: number }
  | { type: 'boss-outcome'; outcome: BossOutcome }
  | { type: 'ended'; reason: EndReason };

/** How many patrol positions are tried when telling a timing miss from a clean miss. */
const PATROL_SAMPLES = 32;

export function clampLaunch(input: LaunchInput): LaunchInput {
  const { minAngleDeg, maxAngleDeg, minPower } = TUNING.launch;
  return {
    angleDeg: Math.min(maxAngleDeg, Math.max(minAngleDeg, input.angleDeg)),
    power: Math.min(1, Math.max(minPower, input.power)),
  };
}

/**
 * The whole game world. It has no knowledge of the screen or the clock:
 * every call to step() advances exactly one fixed time step.
 */
export class Simulation {
  readonly level: LevelData;
  readonly terrain: Point[];

  phase: RunPhase = 'aiming';
  endReason: EndReason | null = null;
  /** Simulated seconds since launch. */
  time = 0;
  steps = 0;
  launch: LaunchInput | null = null;
  rampExit: RampExit | null = null;
  maxX = 0;
  /** Highest point reached after leaving the ramp. */
  apexAfterRamp = -Infinity;
  targets: Target[] = [];
  score = new ScoreSystem();
  bossOutcome: BossOutcome | null = null;
  bossHitTime = -1;
  /** Events from the most recent step only. */
  events: SimEvent[] = [];

  private world!: World;
  private boulder!: Body;
  private targetBodies = new Map<number, Body>();
  private pendingBreaks: { target: Target; impact: number }[] = [];
  private lowSpeedTime = 0;
  private progressX = 0;
  private noProgressTime = 0;
  private lastLandTime = -1;
  private lastThudTime = -1;
  private crossedLane = false;
  private wentOverLane = false;

  constructor(level: LevelData = LEVEL) {
    this.level = level;
    this.terrain = buildTerrainPolyline(level.terrainSections);
    this.reset();
  }

  /** Rebuilds the world from scratch so no state survives a retry. */
  reset(): void {
    const { physics, boulder, terrain } = TUNING;
    this.world = new World({ gravity: new Vec2(0, physics.gravity) });

    const ground = this.world.createBody();
    ground.createFixture(new Chain(this.terrain.map((p) => new Vec2(p.x, p.y)), false), {
      friction: terrain.friction,
      restitution: terrain.restitution,
      userData: 'ground',
    });

    this.targets = [];
    this.targetBodies.clear();
    this.level.targets.forEach((placement, id) => {
      const spec = TARGETS[placement.kind];
      const { y, slope } = groundAt(this.terrain, placement.x);
      const target: Target = { id, kind: placement.kind, spec, x: placement.x, y, slope, broken: false, brokenAt: -1 };
      const { halfWidth, height } = spec.collider;
      const body = this.world.createBody({ position: new Vec2(placement.x, y + height / 2 - 0.2) });
      body.createFixture(new Box(halfWidth, height / 2 + 0.2), { friction: 0.6, restitution: 0.15, userData: target });
      this.targets.push(target);
      this.targetBodies.set(id, body);
    });

    this.boulder = this.world.createBody({
      type: 'dynamic',
      position: new Vec2(this.level.boulderStart.x, this.level.boulderStart.y),
      bullet: true,
      allowSleep: false,
      angularDamping: boulder.angularDamping,
      linearDamping: boulder.linearDamping,
    });
    this.boulder.createFixture(new Circle(boulder.radius), {
      density: boulder.density,
      friction: boulder.friction,
      restitution: boulder.restitution,
      userData: 'boulder',
    });

    this.world.on('pre-solve', (contact) => this.onContact(contact));

    this.phase = 'aiming';
    this.endReason = null;
    this.time = 0;
    this.steps = 0;
    this.launch = null;
    this.rampExit = null;
    this.maxX = this.level.boulderStart.x;
    this.apexAfterRamp = -Infinity;
    this.score = new ScoreSystem();
    this.bossOutcome = null;
    this.bossHitTime = -1;
    this.events = [];
    this.pendingBreaks = [];
    this.lowSpeedTime = 0;
    this.progressX = this.level.boulderStart.x;
    this.noProgressTime = 0;
    this.lastLandTime = -1;
    this.lastThudTime = -1;
    this.crossedLane = false;
    this.wentOverLane = false;
  }

  /** Applies the single shove. Ignored unless the run is waiting for a launch. */
  launchBoulder(input: LaunchInput): void {
    if (this.phase !== 'aiming') return;
    const launch = clampLaunch(input);
    const angle = (launch.angleDeg * Math.PI) / 180;
    const speed = launch.power * TUNING.launch.maxSpeed;
    const mass = this.boulder.getMass();
    this.boulder.applyLinearImpulse(
      new Vec2(Math.cos(angle) * speed * mass, Math.sin(angle) * speed * mass),
      this.boulder.getWorldCenter(),
      true,
    );
    this.launch = launch;
    this.phase = 'running';
  }

  /** Advances one fixed step. Does nothing while aiming or after the run has ended. */
  step(): void {
    if (this.phase !== 'running') return;
    const { physics, runEnd, launch } = TUNING;
    this.events = [];
    const before = { x: this.boulder.getPosition().x, y: this.boulder.getPosition().y };
    const bossBefore = this.bossPosition;

    this.world.step(physics.stepSeconds, physics.velocityIterations, physics.positionIterations);
    this.time += physics.stepSeconds;
    this.steps++;
    this.resolveBreaks();

    const pos = this.boulder.getPosition();
    const vel = this.boulder.getLinearVelocity();
    this.maxX = Math.max(this.maxX, pos.x);

    const lipX = this.level.rampLipX;
    if (!this.rampExit && before.x < lipX && pos.x >= lipX) {
      this.rampExit = { time: this.time, y: pos.y, vx: vel.x, vy: vel.y };
    }
    if (this.rampExit) this.apexAfterRamp = Math.max(this.apexAfterRamp, pos.y);

    this.updateBoss(before, bossBefore);

    const { minX, maxX, minY } = this.level.bounds;
    if (pos.x < minX || pos.x > maxX || pos.y < minY) return this.end('out-of-bounds');

    // The low-speed rule only counts time spent touching something, so the
    // slow moment at the top of an airborne arc never ends a run.
    const slow = vel.length() < runEnd.lowSpeedFraction * launch.maxSpeed;
    this.lowSpeedTime = slow && this.isGrounded() ? this.lowSpeedTime + physics.stepSeconds : 0;
    if (this.lowSpeedTime >= runEnd.lowSpeedSeconds) return this.end('stopped');

    // A boulder rocking back and forth in a dip is going nowhere, even if it is not slow.
    if (pos.x >= this.progressX + runEnd.progressMetres) {
      this.progressX = pos.x;
      this.noProgressTime = 0;
    } else {
      this.noProgressTime += physics.stepSeconds;
    }
    if (this.noProgressTime >= runEnd.noProgressSeconds) return this.end('stopped');

    if (this.time >= runEnd.timeoutSeconds) return this.end('timeout');
  }

  /** Where the boss is right now. Depends only on run time. */
  get bossPosition(): Point {
    return bossPosition(this.level.boss, this.time);
  }

  isGrounded(): boolean {
    for (let edge = this.boulder.getContactList(); edge; edge = edge.next ?? null) {
      if (edge.contact.isEnabled() && edge.contact.isTouching()) return true;
    }
    return false;
  }

  get boulderState(): { x: number; y: number; angle: number; vx: number; vy: number; speed: number } {
    const pos = this.boulder.getPosition();
    const vel = this.boulder.getLinearVelocity();
    return { x: pos.x, y: pos.y, angle: this.boulder.getAngle(), vx: vel.x, vy: vel.y, speed: vel.length() };
  }

  /**
   * Called by the physics engine for every touching contact, before it is resolved.
   * A target breaks only if the boulder is closing on it fast enough along the
   * contact normal, so a boulder resting against a wall never scores.
   */
  private onContact(contact: Contact): void {
    const a = contact.getFixtureA().getUserData();
    const b = contact.getFixtureB().getUserData();
    const boulderIsA = a === 'boulder';
    if (!boulderIsA && b !== 'boulder') return;
    const other = boulderIsA ? b : a;

    const manifold = contact.getWorldManifold(null);
    const vel = this.boulder.getLinearVelocity();
    // The normal points from fixture A to fixture B.
    const impact = manifold ? (boulderIsA ? 1 : -1) * (vel.x * manifold.normal.x + vel.y * manifold.normal.y) : vel.length();
    const pos = this.boulder.getPosition();

    if (other === 'ground') {
      if (impact > 7 && this.time - this.lastLandTime > 0.2) {
        this.lastLandTime = this.time;
        this.events.push({ type: 'land', x: pos.x, y: pos.y - TUNING.boulder.radius, impact });
      }
      return;
    }

    const target = other as Target;
    if (target.broken) {
      contact.setEnabled(false);
    } else if (impact >= target.spec.breakSpeed) {
      // Mark it now so a target with several contacts in one step breaks, and scores, once.
      target.broken = true;
      target.brokenAt = this.time;
      this.pendingBreaks.push({ target, impact });
      contact.setEnabled(false);
    } else if (impact > 1.5 && this.time - this.lastThudTime > 0.3) {
      this.lastThudTime = this.time;
      this.events.push({ type: 'thud', target, x: pos.x, y: pos.y, impact });
    }
  }

  /** Scores this step's breaks, charges the boulder their momentum and removes their colliders. */
  private resolveBreaks(): void {
    for (const { target, impact } of this.pendingBreaks) {
      const body = this.targetBodies.get(target.id);
      if (body) this.world.destroyBody(body);
      this.targetBodies.delete(target.id);

      // The debris carries momentum away: the boulder keeps M / (M + m) of its speed.
      const mass = this.boulder.getMass();
      const keep = mass / (mass + target.spec.mass);
      const vel = this.boulder.getLinearVelocity();
      const award = this.score.addScenery(target.spec.points, this.time);
      this.events.push({
        type: 'destroyed',
        target,
        x: target.x,
        y: target.y + target.spec.height * 0.5,
        vx: vel.x,
        vy: vel.y,
        impact,
        ...award,
      });
      this.boulder.setLinearVelocity(new Vec2(vel.x * keep, vel.y * keep));
      this.boulder.setAngularVelocity(this.boulder.getAngularVelocity() * keep);
    }
    this.pendingBreaks = [];
  }

  /**
   * Boss hit test and miss classification. A hit needs real overlap between the
   * boulder and the boss's body during this step; nothing steers either of them.
   */
  private updateBoss(before: Point, bossBefore: Point): void {
    if (this.bossOutcome) return;
    const pos = this.boulder.getPosition();
    const radius = TUNING.boulder.radius;

    if (sweptBossHit(before, pos, radius, bossBefore, this.bossPosition)) {
      this.bossHitTime = this.time;
      const points = this.score.addBoss();
      this.events.push({ type: 'boss-hit', x: pos.x, y: pos.y, points });
      return this.setBossOutcome('hit');
    }
    if (!this.rampExit) return;

    const lane = bossLane(this.level.boss);
    if (pos.x > lane.minX - radius && pos.x < lane.maxX + radius) {
      // A timing miss means the boulder passed through somewhere the boss's body does go,
      // just not while it was there. Check this step against the boss at points all along its patrol.
      for (let k = 0; k < PATROL_SAMPLES && !this.crossedLane; k++) {
        const there = bossPosition(this.level.boss, (this.level.boss.period * k) / PATROL_SAMPLES);
        if (sweptBossHit(before, pos, radius, there, there)) this.crossedLane = true;
      }
      if (pos.y >= lane.maxY + radius) this.wentOverLane = true;
    }
    const landed = this.time - this.rampExit.time > 0.25 && this.isGrounded();
    if (landed || pos.x >= lane.maxX + radius) {
      this.setBossOutcome(this.crossedLane ? 'timing' : this.wentOverLane ? 'overshoot' : 'undershoot');
    }
  }

  private setBossOutcome(outcome: BossOutcome): void {
    this.bossOutcome = outcome;
    this.events.push({ type: 'boss-outcome', outcome });
  }

  private end(reason: EndReason): void {
    if (!this.bossOutcome) this.setBossOutcome(this.rampExit ? 'undershoot' : 'no-ramp');
    this.phase = 'ended';
    this.endReason = reason;
    this.events.push({ type: 'ended', reason });
  }
}

/** Runs one launch to completion with no rendering. Used by tests and the sweep tool. */
export function runToEnd(input: LaunchInput, level: LevelData = LEVEL): Simulation {
  const sim = new Simulation(level);
  sim.launchBoulder(input);
  while (sim.phase === 'running') sim.step();
  return sim;
}
