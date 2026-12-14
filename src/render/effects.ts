import type { TargetSpec } from '../data/targets';
import type { Settings } from '../game/settings';
import type { SimEvent, Target } from '../sim/simulation';
import type { AssetName } from './assets';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  spin: number;
  size: number;
  color: string;
  age: number;
  life: number;
}

export interface FlyingSprite {
  sprite: AssetName;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  spin: number;
  /** Drawn width in metres. */
  width: number;
  age: number;
  life: number;
}

export interface DustPuff {
  x: number;
  y: number;
  size: number;
  age: number;
}

export interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  /** Text height in metres. */
  size: number;
  tilt: number;
  age: number;
  life: number;
}

const MAX_PARTICLES = 260;
const MAX_PUFFS = 14;
/** The dust sheet is 24 frames played at this rate. */
export const DUST_FPS = 30;
export const DUST_FRAMES = 24;

const DEBRIS: Record<TargetSpec['group'], string[]> = {
  shrub: ['#3fa34d', '#7bd15a', '#2c7a3a'],
  tree: ['#2f8f3a', '#6cc24a', '#8a4b22', '#b8742f'],
  building: ['#c8452f', '#e0563a', '#9a5a2c', '#e9d9b0', '#8b8b99', '#c98a3c'],
};
const WORDS = ['CRASH!', 'SMASH!', 'BOOM!', 'KRAK!', 'WHAM!'];

/**
 * Everything that is only for show: debris, dust, score pop-ups, shake and flashes.
 * It is driven by simulation events and never feeds back into the simulation.
 */
export class Effects {
  particles: Particle[] = [];
  sprites: FlyingSprite[] = [];
  puffs: DustPuff[] = [];
  popups: Popup[] = [];
  /** Current screen shake, in metres of camera offset. */
  shake = 0;
  /** White flash strength, 0..1. */
  flash = 0;
  private wordIndex = 0;

  clear(): void {
    this.particles = [];
    this.sprites = [];
    this.puffs = [];
    this.popups = [];
    this.shake = 0;
    this.flash = 0;
  }

  handle(event: SimEvent, settings: Settings): void {
    switch (event.type) {
      case 'destroyed':
        this.destroyed(event.target, event, settings);
        break;
      case 'land':
        if (event.impact > 9) this.puff(event.x, event.y, Math.min(5, 2 + event.impact * 0.12));
        this.addShake(Math.min(0.35, event.impact * 0.012), settings);
        break;
      case 'thud':
        this.addShake(0.12, settings);
        break;
      case 'boss-hit':
        this.burst(event.x, event.y, 40, ['#ffd23f', '#ff5a4d', '#ffffff', '#c22f3c'], 16, 0.35);
        this.popups.push({ x: event.x, y: event.y + 2.5, text: `+${event.points}`, color: '#ffd23f', size: 3.2, tilt: -0.08, age: 0, life: 2.4 });
        this.popups.push({ x: event.x, y: event.y + 6, text: 'BOSS HIT!', color: '#ffffff', size: 2.2, tilt: 0.05, age: 0, life: 2.4 });
        this.addShake(0.7, settings);
        if (!settings.reducedFlashes) this.flash = 0.7;
        break;
    }
  }

  private destroyed(target: Target, e: Extract<SimEvent, { type: 'destroyed' }>, settings: Settings): void {
    const { spec } = target;
    const big = spec.group === 'building';
    const count = spec.group === 'shrub' ? 8 : big ? 22 : 10;
    this.burst(target.x, target.y + spec.height * 0.45, count, DEBRIS[spec.group], 5 + Math.hypot(e.vx, e.vy) * 0.35, big ? 0.3 : 0.2, e.vx * 0.35);

    if (spec.group === 'tree') {
      // The treetop snaps off and spins away in the direction the boulder was going.
      this.sprites.push({
        sprite: 'tree_top',
        x: target.x,
        y: target.y + spec.height * 0.6,
        vx: e.vx * 0.55 + 2,
        vy: 7 + Math.abs(e.vx) * 0.12,
        rotation: Math.PI / 2,
        spin: -(3 + Math.random() * 3),
        width: spec.height * 0.95,
        age: 0,
        life: 1.6,
      });
    }
    if (big) {
      this.puff(target.x, target.y - 0.3, spec.height * 1.5);
      this.popups.push({
        x: target.x,
        y: target.y + spec.height + 2.4,
        text: WORDS[this.wordIndex++ % WORDS.length],
        color: '#ffffff',
        size: 1.5,
        tilt: (this.wordIndex % 2 ? 1 : -1) * 0.12,
        age: 0,
        life: 0.9,
      });
      this.addShake(0.18 + spec.mass * 0.05, settings);
    }

    const combo = e.multiplier > 1;
    this.popups.push({
      x: target.x,
      y: target.y + spec.height + 0.6,
      text: combo ? `+${e.points}  x${e.multiplier}` : `+${e.points}`,
      color: combo ? '#ffd23f' : '#ffffff',
      size: big ? 1.25 : 0.95,
      tilt: 0,
      age: 0,
      life: 1.1,
    });
  }

  private burst(x: number, y: number, count: number, colors: string[], speed: number, size: number, drift = 0): void {
    for (let i = 0; i < count && this.particles.length < MAX_PARTICLES; i++) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({
        x: x + (Math.random() - 0.5) * 1.5,
        y: y + (Math.random() - 0.5) * 1.5,
        vx: Math.cos(angle) * v + drift,
        vy: Math.abs(Math.sin(angle)) * v + 2,
        rotation: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 14,
        size: size * (0.6 + Math.random() * 0.9),
        color: colors[(Math.random() * colors.length) | 0],
        age: 0,
        life: 0.7 + Math.random() * 0.7,
      });
    }
  }

  /** A dust cloud sitting on the ground at (x, y), `size` metres across. */
  puff(x: number, y: number, size: number): void {
    if (this.puffs.length >= MAX_PUFFS) this.puffs.shift();
    this.puffs.push({ x, y, size, age: 0 });
  }

  private addShake(amount: number, settings: Settings): void {
    this.shake = Math.min(0.9, Math.max(this.shake, amount * (settings.reducedShake ? 0.15 : 1)));
  }

  update(dt: number, gravity: number): void {
    for (const p of this.particles) {
      p.age += dt;
      p.vy += gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.spin * dt;
    }
    for (const s of this.sprites) {
      s.age += dt;
      s.vy += gravity * 0.6 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rotation += s.spin * dt;
    }
    for (const p of this.puffs) p.age += dt;
    for (const p of this.popups) {
      p.age += dt;
      p.y += dt * 1.8;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
    this.sprites = this.sprites.filter((s) => s.age < s.life);
    this.puffs = this.puffs.filter((p) => p.age * DUST_FPS < DUST_FRAMES);
    this.popups = this.popups.filter((p) => p.age < p.life);
    this.shake *= Math.exp(-7 * dt);
    this.flash *= Math.exp(-6 * dt);
  }
}
