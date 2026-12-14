import type { Point } from '../data/level';

export interface BossConfig {
  /** Centre of the patrol lane. */
  x: number;
  y: number;
  /** Half the width of the patrol. */
  amplitude: number;
  /** Seconds for one full back-and-forth. */
  period: number;
  /** Small vertical bob, in metres, at twice the patrol rate. */
  bob: number;
}

/**
 * The boss's solid body as capsules (a segment with a radius), in metres relative
 * to the centre of its sprite. It covers the barrel body, the gondola and the
 * banner hanging under it, and leaves out the rotors and horns.
 */
export const BOSS_SHAPE: { a: Point; b: Point; radius: number }[] = [
  { a: { x: -1.48, y: 0.59 }, b: { x: 3.03, y: 0.9 }, radius: 1.8 },
  { a: { x: -0.05, y: -1.95 }, b: { x: -0.05, y: -1.95 }, radius: 1.15 },
  { a: { x: -0.05, y: -2.6 }, b: { x: -0.05, y: -4.0 }, radius: 0.6 },
];

/** Drawn width of the boss sprite in metres; BOSS_SHAPE is measured against this. */
export const BOSS_WIDTH = 9;

/** Where the boss is at a given run time. A pure function, so every run sees the same patrol. */
export function bossPosition(cfg: BossConfig, time: number): Point {
  const phase = (2 * Math.PI * time) / cfg.period;
  return { x: cfg.x - cfg.amplitude * Math.cos(phase), y: cfg.y + cfg.bob * Math.sin(2 * phase) };
}

/** The box the solid body can ever occupy, used to tell a timing miss from a clean miss. */
export function bossLane(cfg: BossConfig): { minX: number; maxX: number; minY: number; maxY: number } {
  const xs = BOSS_SHAPE.flatMap((c) => [c.a.x - c.radius, c.b.x + c.radius]);
  const ys = BOSS_SHAPE.flatMap((c) => [Math.min(c.a.y, c.b.y) - c.radius, Math.max(c.a.y, c.b.y) + c.radius]);
  return {
    minX: cfg.x - cfg.amplitude + Math.min(...xs),
    maxX: cfg.x + cfg.amplitude + Math.max(...xs),
    minY: cfg.y - cfg.bob + Math.min(...ys),
    maxY: cfg.y + cfg.bob + Math.max(...ys),
  };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/** Shortest distance between segments p1-q1 and p2-q2. */
export function segmentDistance(p1: Point, q1: Point, p2: Point, q2: Point): number {
  const d1 = { x: q1.x - p1.x, y: q1.y - p1.y };
  const d2 = { x: q2.x - p2.x, y: q2.y - p2.y };
  const r = { x: p1.x - p2.x, y: p1.y - p2.y };
  const a = d1.x * d1.x + d1.y * d1.y;
  const e = d2.x * d2.x + d2.y * d2.y;
  const f = d2.x * r.x + d2.y * r.y;
  let s = 0;
  let t = 0;
  if (a <= 1e-12 && e <= 1e-12) {
    return Math.hypot(r.x, r.y);
  } else if (a <= 1e-12) {
    t = clamp01(f / e);
  } else {
    const c = d1.x * r.x + d1.y * r.y;
    if (e <= 1e-12) {
      s = clamp01(-c / a);
    } else {
      const b = d1.x * d2.x + d1.y * d2.y;
      const denom = a * e - b * b;
      s = denom > 1e-12 ? clamp01((b * f - c * e) / denom) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = clamp01(-c / a);
      } else if (t > 1) {
        t = 1;
        s = clamp01((b - c) / a);
      }
    }
  }
  return Math.hypot(p1.x + d1.x * s - (p2.x + d2.x * t), p1.y + d1.y * s - (p2.y + d2.y * t));
}

/**
 * True if a circle moving from `from` to `to` touches the boss while the boss
 * moves from `bossFrom` to `bossTo` over the same step. Working in the boss's
 * frame makes this a swept test, so a fast boulder cannot skip through.
 */
export function sweptBossHit(from: Point, to: Point, radius: number, bossFrom: Point, bossTo: Point): boolean {
  const p = { x: from.x - bossFrom.x, y: from.y - bossFrom.y };
  const q = { x: to.x - bossTo.x, y: to.y - bossTo.y };
  return BOSS_SHAPE.some((c) => segmentDistance(p, q, c.a, c.b) <= radius + c.radius);
}
