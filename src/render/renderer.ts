import { comboMultiplier } from '../sim/score';
import { TUNING } from '../data/tuning';
import type { AimState } from '../game/input';
import { BOSS_SHAPE, BOSS_WIDTH, bossPosition } from '../sim/boss';
import type { Simulation } from '../sim/simulation';
import type { AssetName, Assets } from './assets';
import type { Camera } from './camera';
import { DUST_FPS, DUST_FRAMES, type Effects } from './effects';

export interface Frame {
  sim: Simulation;
  camera: Camera;
  effects: Effects;
  boulder: { x: number; y: number; angle: number; speed: number };
  /** Simulation time including the part-step being interpolated. */
  time: number;
  /** Wall-clock seconds, for idle animation only. */
  clock: number;
  aim: AimState | null;
  best: number;
  banner: { text: string; color: string; age: number } | null;
  showHud: boolean;
  debug: boolean;
  trail: { x: number; y: number }[];
}

/** The boulder art is slightly lumpy, so it is drawn a little larger than its collider. */
const BOULDER_DRAW_SCALE = 1.085;
/** Grass strip: drawn height in metres, and how far down the strip the rolling surface sits. */
const GRASS_HEIGHT = 1.7;
const GRASS_SURFACE = 0.4;
/** World size of one rock texture tile. */
const ROCK_TILE = 8;
const FONT = "'Trebuchet MS', 'Segoe UI', system-ui, sans-serif";

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private width = 1;
  private height = 1;
  private rockPattern: CanvasPattern | null = null;
  private grassStrip: HTMLCanvasElement | null = null;
  private arcLength: number[] = [];

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly assets: Assets,
  ) {
    this.ctx = canvas.getContext('2d')!;
  }

  resize(): { width: number; height: number } {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { width: this.width, height: this.height };
  }

  draw(f: Frame): void {
    const { ctx } = this;
    ctx.imageSmoothingQuality = 'high';
    this.drawBackdrop(f);

    // Shake moves the world layer only, never the HUD, and never the simulation.
    ctx.save();
    if (f.effects.shake > 0.005) {
      const s = f.effects.shake * f.camera.scale;
      ctx.translate(Math.sin(f.clock * 71) * s, Math.cos(f.clock * 53) * s);
    }
    this.drawTargets(f);
    this.drawTerrain(f);
    this.drawBoss(f);
    this.drawPuffs(f);
    if (f.aim && f.sim.phase === 'aiming') this.drawAimArrow(f, f.aim);
    this.drawBoulder(f);
    this.drawDebris(f);
    if (f.debug) this.drawDebug(f);
    this.drawPopups(f);
    ctx.restore();

    if (f.effects.flash > 0.01) {
      ctx.fillStyle = `rgba(255,255,255,${f.effects.flash})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }
    if (f.showHud) this.drawHud(f);
  }

  // ---------- world ----------

  private drawBackdrop(f: Frame): void {
    const img = this.assets.backdrop;
    const scale = Math.max(this.width / img.width, this.height / img.height) * 1.18;
    const w = img.width * scale;
    const h = img.height * scale;
    const { bounds, boulderStart } = f.sim.level;
    // Slow parallax: the backdrop drifts a little as the camera crosses the level.
    const fx = Math.max(0, Math.min(1, f.camera.x / bounds.maxX));
    const fy = Math.max(0, Math.min(1, 1 - f.camera.y / boulderStart.y));
    this.ctx.drawImage(img, -(w - this.width) * fx, -(h - this.height) * fy, w, h);
  }

  private visible(worldX: number, margin: number, camera: Camera): boolean {
    const half = this.width / 2 / camera.scale + margin;
    return Math.abs(worldX - camera.x) < half;
  }

  private drawTargets(f: Frame): void {
    const { ctx } = this;
    for (const target of f.sim.targets) {
      if (!this.visible(target.x, 8, f.camera)) continue;
      const { spec } = target;
      const intact = this.assets[`${spec.sprite}${spec.group === 'building' ? '_intact' : ''}` as AssetName];
      const metresPerPixel = spec.height / intact.height;
      // Sink the base a little so the downhill side never floats above a slope.
      const sink = 0.12 + Math.abs(target.slope) * spec.collider.halfWidth * (spec.group === 'building' ? 0.9 : 0.5);
      const base = f.camera.toScreen(target.x, target.y - sink);
      const k = metresPerPixel * f.camera.scale;

      let img = intact;
      let width = intact.width * k;
      if (target.broken) {
        if (spec.group === 'shrub') continue;
        if (spec.group === 'tree') {
          img = this.assets.tree_stump;
          width = intact.width * k * 0.55;
        } else {
          const sinceBreak = f.time - target.brokenAt;
          img = this.assets[`${spec.sprite}_${sinceBreak < 0.14 ? 'damaged' : 'rubble'}` as AssetName];
          width = img.width * k;
        }
      }
      const height = (img.height / img.width) * width;
      ctx.drawImage(img, base.x - width / 2, base.y - height, width, height);
    }
  }

  private drawTerrain(f: Frame): void {
    const { ctx } = this;
    const { sim, camera } = f;
    const terrain = sim.terrain;
    if (!this.rockPattern) this.rockPattern = ctx.createPattern(this.assets.rock, 'repeat');
    if (this.arcLength.length !== terrain.length) {
      this.arcLength = [0];
      for (let i = 1; i < terrain.length; i++) {
        this.arcLength.push(this.arcLength[i - 1] + Math.hypot(terrain[i].x - terrain[i - 1].x, terrain[i].y - terrain[i - 1].y));
      }
    }

    const pts = terrain.map((p) => camera.toScreen(p.x, p.y));
    const first = terrain[0];
    const last = terrain[terrain.length - 1];
    const floor = sim.level.bounds.minY - 60;

    // Solid ground: everything under the surface, plus the rock behind the back wall.
    ctx.beginPath();
    const backTop = camera.toScreen(first.x - 120, first.y);
    ctx.moveTo(backTop.x, backTop.y);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    const endFloor = camera.toScreen(last.x, floor);
    const startFloor = camera.toScreen(first.x - 120, floor);
    ctx.lineTo(endFloor.x, endFloor.y);
    ctx.lineTo(startFloor.x, startFloor.y);
    ctx.closePath();

    const origin = camera.toScreen(0, 0);
    const tile = (ROCK_TILE * camera.scale) / this.assets.rock.width;
    if (this.rockPattern) {
      this.rockPattern.setTransform(new DOMMatrix().translateSelf(origin.x, origin.y).scaleSelf(tile, tile));
      ctx.fillStyle = this.rockPattern;
    } else {
      ctx.fillStyle = '#7a5a45';
    }
    ctx.fill();
    // Tone the rock down so scenery and the boulder stand out against it.
    ctx.fillStyle = 'rgba(46, 28, 30, 0.28)';
    ctx.fill();

    // Dark edge so cliffs and the surface read clearly against the sky.
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#3a2418';
    ctx.lineWidth = Math.max(2, camera.scale * 0.22);
    ctx.stroke();

    // Grass strip, bent along the surface one short segment at a time.
    const grass = this.grassTexture();
    const period = (this.assets.grass.width / this.assets.grass.height) * GRASS_HEIGHT;
    const drawHeight = GRASS_HEIGHT * camera.scale;
    for (let i = 0; i < terrain.length - 1; i++) {
      const a = terrain[i];
      const b = terrain[i + 1];
      if (!this.visible((a.x + b.x) / 2, 3, camera)) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (dx <= 0 || Math.abs(dy) > dx * 1.9) continue; // no grass on cliffs
      const length = Math.hypot(dx, dy);
      const sx = ((this.arcLength[i] % period) / period) * this.assets.grass.width;
      const sw = (length / period) * this.assets.grass.width;
      ctx.save();
      ctx.translate(pts[i].x, pts[i].y);
      ctx.rotate(-Math.atan2(dy, dx));
      ctx.drawImage(grass, sx, 0, sw, this.assets.grass.height, -0.75, -GRASS_SURFACE * drawHeight, length * camera.scale + 1.5, drawHeight);
      ctx.restore();
    }
  }

  /** The grass tile repeated twice side by side, so any short slice can be cut without wrapping. */
  private grassTexture(): HTMLCanvasElement {
    if (!this.grassStrip) {
      const img = this.assets.grass;
      this.grassStrip = document.createElement('canvas');
      this.grassStrip.width = img.width * 2;
      this.grassStrip.height = img.height;
      const g = this.grassStrip.getContext('2d')!;
      g.drawImage(img, 0, 0);
      g.drawImage(img, img.width, 0);
    }
    return this.grassStrip;
  }

  private drawBoss(f: Frame): void {
    const { ctx } = this;
    const { sim, camera } = f;
    const img = this.assets.boss;
    const hitAge = sim.bossHitTime >= 0 ? f.time - sim.bossHitTime : -1;
    if (hitAge > 2.2) return;

    const pos = bossPosition(sim.level.boss, f.time);
    let x = pos.x;
    let y = pos.y;
    let rotation = Math.sin(f.time * 1.6) * 0.04;
    let scaleX = 1;
    let scaleY = 1;
    let alpha = 1;

    if (hitAge >= 0) {
      // Squash, then a spinning retreat up and away.
      const squash = Math.max(0, 1 - hitAge / 0.18);
      scaleX = 1 + squash * 0.35;
      scaleY = 1 - squash * 0.35;
      const t = Math.max(0, hitAge - 0.12);
      x += t * 9 + t * t * 6;
      y += t * 7 - t * t * 2;
      rotation = t * 9;
      const shrink = Math.max(0, 1 - t / 2);
      scaleX *= shrink;
      scaleY *= shrink;
      alpha = Math.min(1, shrink * 2);
    } else if (sim.rampExit && !sim.bossOutcome) {
      // The pilot panics while the boulder is in the air and heading his way.
      const distance = Math.hypot(f.boulder.x - x, f.boulder.y - y);
      const panic = Math.max(0, 1 - distance / 16);
      x += Math.sin(f.clock * 60) * 0.12 * panic;
      y += Math.cos(f.clock * 47) * 0.12 * panic;
      rotation += Math.sin(f.clock * 38) * 0.08 * panic;
    }

    if (!this.visible(x, BOSS_WIDTH, camera)) return;
    const c = camera.toScreen(x, y);
    const w = BOSS_WIDTH * camera.scale;
    const h = (img.height / img.width) * w;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(c.x, c.y);
    ctx.rotate(rotation);
    ctx.scale(scaleX, scaleY);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  private drawPuffs(f: Frame): void {
    const img = this.assets.dust;
    const cell = img.width / 6;
    for (const puff of f.effects.puffs) {
      const frame = Math.min(DUST_FRAMES - 1, Math.floor(puff.age * DUST_FPS));
      const size = puff.size * f.camera.scale;
      const base = f.camera.toScreen(puff.x, puff.y);
      // Each cell's cloud sits on a ground line about 80% of the way down.
      this.ctx.drawImage(img, (frame % 6) * cell, Math.floor(frame / 6) * cell, cell, cell, base.x - size / 2, base.y - size * 0.8, size, size);
    }
  }

  private drawBoulder(f: Frame): void {
    const { ctx } = this;
    const c = f.camera.toScreen(f.boulder.x, f.boulder.y);
    const size = TUNING.boulder.radius * 2 * BOULDER_DRAW_SCALE * f.camera.scale;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(-f.boulder.angle);
    ctx.drawImage(this.assets.boulder, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  private drawDebris(f: Frame): void {
    const { ctx } = this;
    const { camera, effects } = f;
    for (const s of effects.sprites) {
      const img = this.assets[s.sprite];
      const w = s.width * camera.scale;
      const h = (img.height / img.width) * w;
      const c = camera.toScreen(s.x, s.y);
      ctx.save();
      ctx.globalAlpha = Math.min(1, (s.life - s.age) * 3);
      ctx.translate(c.x, c.y);
      ctx.rotate(-s.rotation);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
    for (const p of effects.particles) {
      const c = camera.toScreen(p.x, p.y);
      const size = p.size * camera.scale;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (p.life - p.age) * 4);
      ctx.translate(c.x, c.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      ctx.fillRect(-size / 2, -size * 0.3, size, size * 0.6);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(40,24,16,0.8)';
      ctx.strokeRect(-size / 2, -size * 0.3, size, size * 0.6);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  private drawPopups(f: Frame): void {
    const { ctx } = this;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of f.effects.popups) {
      const c = f.camera.toScreen(p.x, p.y);
      const pop = Math.min(1, p.age / 0.12);
      const size = Math.max(13, p.size * f.camera.scale) * (0.6 + 0.4 * pop);
      ctx.save();
      ctx.globalAlpha = Math.min(1, (p.life - p.age) * 3);
      ctx.translate(c.x, c.y);
      ctx.rotate(p.tilt);
      this.outlined(p.text, 0, 0, size, p.color);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.textBaseline = 'alphabetic';
  }

  private drawAimArrow(f: Frame, aim: AimState): void {
    const { ctx } = this;
    const { camera, boulder } = f;
    const angle = (aim.angleDeg * Math.PI) / 180;
    const speed = aim.power * TUNING.launch.maxSpeed;
    ctx.globalAlpha = aim.valid ? 1 : 0.4;

    // Short local preview only: free flight for the first moments, ignoring terrain.
    for (let i = 1; i <= 7; i++) {
      const t = i * 0.06;
      const p = camera.toScreen(
        boulder.x + Math.cos(angle) * speed * t,
        boulder.y + Math.sin(angle) * speed * t + 0.5 * TUNING.physics.gravity * t * t,
      );
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5 - i * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#1b2a41';
      ctx.stroke();
    }

    const from = camera.toScreen(boulder.x, boulder.y);
    const reach = (1.6 + aim.power * 4.5) * camera.scale;
    const to = { x: from.x + Math.cos(angle) * reach, y: from.y - Math.sin(angle) * reach };
    for (const [color, width] of [['#1b2a41', 11], ['#ffc94a', 6]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      for (const side of [-1, 1]) {
        ctx.moveTo(to.x, to.y);
        ctx.lineTo(to.x - Math.cos(angle + side * 0.5) * 18, to.y + Math.sin(angle + side * 0.5) * 18);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private drawDebug(f: Frame): void {
    const { ctx } = this;
    const { sim, camera } = f;
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#00e5ff';
    for (const t of sim.targets) {
      if (t.broken || !this.visible(t.x, 8, camera)) continue;
      const tl = camera.toScreen(t.x - t.spec.collider.halfWidth, t.y + t.spec.collider.height);
      ctx.strokeRect(tl.x, tl.y, t.spec.collider.halfWidth * 2 * camera.scale, t.spec.collider.height * camera.scale);
    }
    const boss = bossPosition(sim.level.boss, f.time);
    ctx.strokeStyle = '#ff00d4';
    ctx.lineCap = 'round';
    for (const c of BOSS_SHAPE) {
      const a = camera.toScreen(boss.x + c.a.x, boss.y + c.a.y);
      const b = camera.toScreen(boss.x + c.b.x, boss.y + c.b.y);
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = c.radius * 2 * camera.scale;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x + 0.01, b.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const b = camera.toScreen(f.boulder.x, f.boulder.y);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#00e5ff';
    ctx.beginPath();
    ctx.arc(b.x, b.y, TUNING.boulder.radius * camera.scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,120,40,0.9)';
    for (const p of f.trail) {
      const s = camera.toScreen(p.x, p.y);
      ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    for (const zone of sim.level.zones) {
      const x = camera.toScreen(zone.fromX, 0).x;
      ctx.fillRect(x, 0, 1, this.height);
      ctx.fillText(zone.name, x + 6, this.height - 12);
    }
    const lines = [
      `t ${sim.time.toFixed(2)}  speed ${f.boulder.speed.toFixed(1)}  x ${f.boulder.x.toFixed(1)}`,
      sim.launch ? `launch ${sim.launch.angleDeg.toFixed(1)} deg, power ${sim.launch.power.toFixed(3)}` : 'aiming',
      sim.rampExit ? `lip speed ${Math.hypot(sim.rampExit.vx, sim.rampExit.vy).toFixed(1)}  outcome ${sim.bossOutcome ?? '...'}` : '',
    ];
    lines.forEach((line, i) => ctx.fillText(line, 14, this.height - 70 + i * 17));
  }

  // ---------- HUD ----------

  private outlined(text: string, x: number, y: number, size: number, color: string): void {
    const { ctx } = this;
    ctx.font = `800 ${size}px ${FONT}`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, size / 5);
    ctx.strokeStyle = '#1b2a41';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  private drawHud(f: Frame): void {
    const { ctx } = this;
    const { sim } = f;
    const small = this.width < 560;

    ctx.textAlign = 'left';
    this.outlined(String(sim.score.total), 16, small ? 38 : 46, small ? 30 : 40, '#ffffff');
    this.outlined(`BEST ${Math.max(f.best, 0)}`, 17, small ? 58 : 70, small ? 13 : 16, '#ffd23f');

    // Combo indicator, top centre, with the time left to extend it.
    const chain = sim.score.activeChain(sim.time);
    if (chain >= 2 && sim.phase === 'running') {
      const multiplier = comboMultiplier(chain);
      const cx = this.width / 2;
      const y = small ? 92 : 44;
      ctx.textAlign = 'center';
      this.outlined(`${chain} COMBO${multiplier > 1 ? `  x${multiplier}` : ''}`, cx, y, small ? 20 : 26, multiplier > 1 ? '#ffd23f' : '#ffffff');
      const w = small ? 120 : 160;
      ctx.fillStyle = 'rgba(27,42,65,0.7)';
      ctx.fillRect(cx - w / 2, y + 9, w, 6);
      ctx.fillStyle = '#ffd23f';
      ctx.fillRect(cx - w / 2, y + 9, w * sim.score.windowLeft(sim.time), 6);
    }

    if (sim.phase === 'aiming') {
      ctx.textAlign = 'center';
      if (f.aim) {
        const w = Math.min(320, this.width * 0.6);
        const x = (this.width - w) / 2;
        const y = this.height - 40;
        ctx.fillStyle = '#1b2a41';
        ctx.fillRect(x - 3, y - 3, w + 6, 22);
        ctx.fillStyle = '#ffc94a';
        ctx.fillRect(x, y, w * f.aim.power, 16);
        this.outlined(`POWER ${Math.round(f.aim.power * 100)}%`, this.width / 2, y - 12, 16, '#ffffff');
      } else {
        this.outlined('Drag back and release to shove the boulder', this.width / 2, this.height - 34, small ? 15 : 20, '#ffffff');
      }
    }

    this.drawBossIndicator(f);

    if (f.banner && f.banner.age < 2.6 && sim.phase !== 'ended') {
      const pop = Math.min(1, f.banner.age / 0.15);
      ctx.textAlign = 'center';
      ctx.globalAlpha = Math.min(1, (2.6 - f.banner.age) * 2.5);
      this.outlined(f.banner.text, this.width / 2, this.height * 0.3, (small ? 26 : 44) * (0.7 + 0.3 * pop), f.banner.color);
      ctx.globalAlpha = 1;
    }
  }

  /** A subtle pointer to the boss when it is off screen during the final stretch. */
  private drawBossIndicator(f: Frame): void {
    const { ctx } = this;
    const { sim, camera } = f;
    if (sim.phase !== 'running' || sim.bossOutcome || f.boulder.x < sim.level.rampApproachX - 40) return;
    const boss = bossPosition(sim.level.boss, f.time);
    const s = camera.toScreen(boss.x, boss.y);
    const margin = 44;
    if (s.x > 0 && s.x < this.width && s.y > 0 && s.y < this.height) return;
    const x = Math.max(margin, Math.min(this.width - margin, s.x));
    const y = Math.max(margin + 50, Math.min(this.height - margin, s.y));
    const angle = Math.atan2(s.y - y, s.x - x);
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fillStyle = '#c22f3c';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1b2a41';
    ctx.stroke();
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(34, 0);
    ctx.lineTo(22, -9);
    ctx.lineTo(22, 9);
    ctx.closePath();
    ctx.fillStyle = '#c22f3c';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    this.outlined('BOSS', x, y + 1, 11, '#ffffff');
    ctx.textBaseline = 'alphabetic';
  }
}
