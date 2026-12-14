import { TUNING } from '../data/tuning';

/** Narrow (portrait) screens zoom out so at least this much of the course is visible. */
const MIN_VIEW_WIDTH = 34;

export interface CameraTarget {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** True once the boulder is close enough to the ramp to reveal the flight lane. */
  nearRamp: boolean;
  aiming: boolean;
}

/** Follows the boulder. Purely visual: it reads the simulation and never writes to it. */
export class Camera {
  x = 0;
  y = 0;
  viewHeight: number = TUNING.camera.viewHeight;
  private width = 1;
  private height = 1;

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
  }

  /** Pixels per metre. */
  get scale(): number {
    return this.height / this.viewHeight;
  }

  private goal(t: CameraTarget): { x: number; y: number; viewHeight: number } {
    const c = TUNING.camera;
    const base = t.nearRamp ? c.rampViewHeight : c.viewHeight;
    const viewHeight = Math.max(base, (MIN_VIEW_WIDTH * this.height) / this.width);
    const clamp = (v: number) => Math.max(-c.maxLookAhead, Math.min(c.maxLookAhead, v));
    const viewWidth = (viewHeight * this.width) / this.height;
    if (t.aiming) return { x: t.x + viewWidth * 0.28, y: t.y - viewHeight * 0.1, viewHeight };
    return {
      x: t.x + viewWidth * 0.05 + clamp(t.vx * c.lookAheadSeconds),
      y: t.y + viewHeight * (t.nearRamp ? 0.12 : -0.04) + clamp(t.vy * c.lookAheadSeconds * 0.5),
      viewHeight,
    };
  }

  snap(t: CameraTarget): void {
    const g = this.goal(t);
    this.x = g.x;
    this.y = g.y;
    this.viewHeight = g.viewHeight;
  }

  update(t: CameraTarget, frameSeconds: number): void {
    const g = this.goal(t);
    const follow = 1 - Math.exp(-TUNING.camera.followSharpness * frameSeconds);
    const zoom = 1 - Math.exp(-TUNING.camera.zoomSharpness * frameSeconds);
    this.x += (g.x - this.x) * follow;
    this.y += (g.y - this.y) * follow;
    this.viewHeight += (g.viewHeight - this.viewHeight) * zoom;
  }

  toScreen(wx: number, wy: number): { x: number; y: number } {
    return { x: (wx - this.x) * this.scale + this.width / 2, y: this.height / 2 - (wy - this.y) * this.scale };
  }
}
