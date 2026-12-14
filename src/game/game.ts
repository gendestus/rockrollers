import { TUNING } from '../data/tuning';
import type { Assets } from '../render/assets';
import { Camera, type CameraTarget } from '../render/camera';
import { Effects } from '../render/effects';
import { Renderer } from '../render/renderer';
import { Simulation, type BossOutcome, type LaunchInput, type SimEvent } from '../sim/simulation';
import { GameAudio } from './audio';
import { AimInput } from './input';
import { loadBest, loadSettings, saveBest, saveSettings, type Settings } from './settings';
import { FixedStepper } from './stepper';

type BoulderState = Simulation['boulderState'];

const OUTCOME_TEXT: Record<BossOutcome, { text: string; color: string }> = {
  hit: { text: 'BOSS HIT!  +1000', color: '#ffd23f' },
  undershoot: { text: 'Missed the boss: too low', color: '#ffffff' },
  overshoot: { text: 'Missed the boss: too high', color: '#ffffff' },
  timing: { text: 'Missed the boss: bad timing', color: '#ffffff' },
  'no-ramp': { text: 'Never made the jump', color: '#ffffff' },
};

function el<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

/** Ties input, simulation, camera, effects, sound and UI together in the browser. */
export class Game {
  readonly sim = new Simulation();
  private readonly camera = new Camera();
  private readonly effects = new Effects();
  private readonly audio = new GameAudio();
  private readonly renderer: Renderer;
  private readonly input: AimInput;
  private readonly stepper = new FixedStepper(TUNING.physics.stepSeconds);
  private readonly settings: Settings = loadSettings();

  private started = false;
  private paused = false;
  private debug = false;
  private best = loadBest();
  /** Real seconds left of a visual impact pause. The simulation simply waits, so its outcome is unchanged. */
  private freeze = 0;
  private clock = 0;
  private lastFrameMs: number | null = null;
  private previous: BoulderState;
  private current: BoulderState;
  private trail: { x: number; y: number }[] = [];
  private banner: { text: string; color: string; age: number } | null = null;
  private rollDust = 0;

  constructor(canvas: HTMLCanvasElement, assets: Assets) {
    this.renderer = new Renderer(canvas, assets);
    this.input = new AimInput(canvas, (launch) => this.launch(launch));
    this.previous = this.current = this.sim.boulderState;
    this.audio.muted = this.settings.muted;

    window.addEventListener('resize', () => this.resize());
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('pointerdown', () => this.audio.unlock());
    document.addEventListener('visibilitychange', () => this.resumeClock());

    el('play').addEventListener('click', () => this.start());
    el('retry').addEventListener('click', () => this.retry());
    el('results-retry').addEventListener('click', () => this.retry());
    el('pause').addEventListener('click', () => this.togglePause());
    el('resume').addEventListener('click', () => this.togglePause());
    el('mute').addEventListener('click', () => this.setSetting('muted', !this.settings.muted));
    this.bindToggle('opt-sound', 'muted', true);
    this.bindToggle('opt-shake', 'reducedShake', true);
    this.bindToggle('opt-flash', 'reducedFlashes', true);

    this.syncUi();
    this.resize();
    this.camera.snap(this.cameraTarget());
    requestAnimationFrame(this.frame);
  }

  /** Leaves the title screen and goes straight to aiming. */
  start(): void {
    this.started = true;
    this.audio.unlock();
    this.syncUi();
  }

  launch(input: LaunchInput): void {
    if (this.paused || !this.started || this.sim.phase !== 'aiming') return;
    this.sim.launchBoulder(input);
    this.audio.launch(this.sim.launch!.power);
    this.resumeClock();
  }

  /** Runs the simulation ahead instantly. For testing a moment late in a run. */
  fastForward(seconds: number): void {
    for (let n = Math.round(seconds / TUNING.physics.stepSeconds); n > 0 && this.sim.phase === 'running'; n--) this.stepOnce(false);
    this.resumeClock();
    this.camera.snap(this.cameraTarget());
    this.syncUi();
  }

  /** One action, no reload: rebuilds the world and returns to aiming. */
  retry(): void {
    if (!this.started) return;
    this.trail = [];
    this.sim.reset();
    this.effects.clear();
    this.banner = null;
    this.freeze = 0;
    this.rollDust = 0;
    this.previous = this.current = this.sim.boulderState;
    this.input.cancel();
    this.paused = false;
    this.resumeClock();
    this.camera.snap(this.cameraTarget());
    this.syncUi();
  }

  togglePause(): void {
    if (!this.started || this.sim.phase === 'ended') return;
    this.paused = !this.paused;
    this.input.cancel();
    this.resumeClock();
    this.syncUi();
  }

  toggleDebug(): void {
    this.debug = !this.debug;
  }

  private onKey(e: KeyboardEvent): void {
    const key = e.key.toLowerCase();
    if (!this.started) {
      if (key === 'enter' || key === ' ') this.start();
      return;
    }
    if (key === 'r') this.retry();
    else if (key === 'escape' || key === 'p') this.togglePause();
    else if (key === 'm') this.setSetting('muted', !this.settings.muted);
    else if (key === 'd') this.toggleDebug();
    else if ((key === 'enter' || key === ' ') && this.sim.phase === 'ended') this.retry();
  }

  private bindToggle(id: string, key: keyof Settings, inverted: boolean): void {
    const box = el<HTMLInputElement>(id);
    box.addEventListener('change', () => this.setSetting(key, inverted ? !box.checked : box.checked));
  }

  private setSetting(key: keyof Settings, value: boolean): void {
    this.settings[key] = value;
    this.audio.muted = this.settings.muted;
    saveSettings(this.settings);
    this.syncUi();
  }

  /** Shows and hides the DOM overlays to match the game state. */
  private syncUi(): void {
    const ended = this.sim.phase === 'ended';
    el('title').hidden = this.started;
    el('buttons').hidden = !this.started;
    el('pause-menu').hidden = !this.paused;
    el('results').hidden = !ended || !this.started;
    el('pause').hidden = ended;
    el('mute').textContent = this.settings.muted ? 'Sound off' : 'Sound on';
    el<HTMLInputElement>('opt-sound').checked = !this.settings.muted;
    el<HTMLInputElement>('opt-shake').checked = !this.settings.reducedShake;
    el<HTMLInputElement>('opt-flash').checked = !this.settings.reducedFlashes;
  }

  private showResults(): void {
    const { score } = this.sim;
    const newBest = score.total > this.best;
    if (newBest) {
      this.best = score.total;
      saveBest(this.best);
      this.audio.newBest();
    }
    const outcome = this.sim.bossOutcome ?? 'no-ramp';
    el('results-outcome').textContent = outcome === 'hit' ? 'Boss hit!' : OUTCOME_TEXT[outcome].text;
    el('results-total').textContent = String(score.total);
    el('results-base').textContent = String(score.basePoints);
    el('results-combo').textContent = `+${score.comboBonus}`;
    el('results-boss').textContent = score.bossBonus ? `+${score.bossBonus}` : '0';
    el('results-count').textContent = `${score.destroyed} of ${this.sim.targets.length}`;
    el('results-best').textContent = String(this.best);
    el('results-newbest').hidden = !newBest;
    this.syncUi();
  }

  /** Drops any banked time so a pause or hidden tab never causes a burst of catch-up steps. */
  private resumeClock(): void {
    this.stepper.clear();
    this.lastFrameMs = null;
  }

  private resize(): void {
    const { width, height } = this.renderer.resize();
    this.camera.resize(width, height);
  }

  private stepOnce(withEffects = true): void {
    this.previous = this.current;
    this.sim.step();
    this.current = this.sim.boulderState;
    if (this.sim.steps % 3 === 0) this.trail.push({ x: this.current.x, y: this.current.y });
    for (const event of this.sim.events) this.onEvent(event, withEffects);
  }

  private onEvent(event: SimEvent, withEffects: boolean): void {
    if (event.type === 'ended') return this.showResults();
    if (event.type === 'boss-outcome') {
      this.banner = { ...OUTCOME_TEXT[event.outcome], age: 0 };
      if (withEffects && event.outcome !== 'hit') this.audio.miss();
      return;
    }
    if (!withEffects) return;
    this.effects.handle(event, this.settings);
    switch (event.type) {
      case 'destroyed': {
        const { group, mass } = event.target.spec;
        if (group === 'shrub') this.audio.pop();
        else if (group === 'tree') this.audio.crack();
        else {
          this.audio.crash(Math.min(1, mass / 4));
          this.freeze = Math.max(this.freeze, 0.03 + mass * 0.01);
        }
        break;
      }
      case 'land':
      case 'thud':
        this.audio.thud(event.impact);
        break;
      case 'boss-hit':
        this.audio.bossHit();
        this.freeze = 0.14;
        break;
    }
  }

  private cameraTarget(): CameraTarget {
    const b = this.interpolated();
    return {
      x: b.x,
      y: b.y,
      vx: this.current.vx,
      vy: this.current.vy,
      nearRamp: b.x > this.sim.level.rampApproachX,
      aiming: this.sim.phase === 'aiming',
    };
  }

  private interpolated(): { x: number; y: number; angle: number; speed: number } {
    const a = this.sim.phase === 'running' ? this.stepper.alpha : 1;
    const p = this.previous;
    const c = this.current;
    return {
      x: p.x + (c.x - p.x) * a,
      y: p.y + (c.y - p.y) * a,
      angle: p.angle + (c.angle - p.angle) * a,
      speed: c.speed,
    };
  }

  private frame = (nowMs: number): void => {
    const frameSeconds = this.lastFrameMs === null ? 0 : Math.min((nowMs - this.lastFrameMs) / 1000, 0.25);
    this.lastFrameMs = nowMs;
    const active = this.started && !this.paused;

    if (active) {
      this.clock += frameSeconds;
      if (this.freeze > 0) {
        this.freeze -= frameSeconds;
      } else if (this.sim.phase === 'running') {
        for (let n = this.stepper.advance(frameSeconds); n > 0 && this.sim.phase === 'running' && this.freeze <= 0; n--) this.stepOnce();
        this.spawnRollingDust(frameSeconds);
      }
      this.effects.update(frameSeconds, TUNING.physics.gravity);
      if (this.banner) this.banner.age += frameSeconds;
      this.camera.update(this.cameraTarget(), frameSeconds);
    }

    this.input.enabled = active && this.sim.phase === 'aiming';
    const running = this.sim.phase === 'running';
    this.renderer.draw({
      sim: this.sim,
      camera: this.camera,
      effects: this.effects,
      boulder: this.interpolated(),
      time: this.sim.time + (running ? (this.stepper.alpha - 1) * TUNING.physics.stepSeconds : 0),
      clock: this.clock,
      aim: this.input.aim,
      best: this.best,
      banner: this.banner,
      showHud: this.started,
      debug: this.debug,
      trail: this.trail,
    });
    requestAnimationFrame(this.frame);
  };

  /** Small dust clouds kicked up while rolling fast along the ground. */
  private spawnRollingDust(frameSeconds: number): void {
    this.rollDust -= frameSeconds;
    if (this.rollDust > 0 || this.current.speed < 9 || !this.sim.isGrounded()) return;
    this.rollDust = 0.16;
    this.effects.puff(this.current.x - 0.8, this.current.y - TUNING.boulder.radius, 1.6 + Math.min(1.6, this.current.speed * 0.05));
  }
}
