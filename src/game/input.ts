import { TUNING } from '../data/tuning';
import { clampLaunch, type LaunchInput } from '../sim/simulation';

export interface AimState extends LaunchInput {
  /** False while the drag is too short to count as a launch. */
  valid: boolean;
}

const MIN_DRAG_PIXELS = 12;

/**
 * Converts a screen-space drag into a launch. The shove points opposite to the
 * drag; screen y grows downward while world y grows upward.
 */
export function aimFromDrag(dx: number, dy: number, fullPowerPixels: number): AimState {
  const length = Math.hypot(dx, dy);
  const launch = clampLaunch({ angleDeg: (Math.atan2(dy, -dx) * 180) / Math.PI, power: length / fullPowerPixels });
  return { ...launch, valid: length >= MIN_DRAG_PIXELS };
}

/**
 * Drag-back-and-release aiming for mouse and touch. The drag can start anywhere:
 * only its direction and length matter, like pulling a slingshot.
 */
export class AimInput {
  aim: AimState | null = null;
  enabled = true;
  private start: { x: number; y: number } | null = null;
  private pointerId: number | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly onLaunch: (input: LaunchInput) => void,
  ) {
    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointermove', this.move);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', this.cancel);
  }

  private down = (e: PointerEvent): void => {
    if (!this.enabled || this.pointerId !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
    this.pointerId = e.pointerId;
    this.start = { x: e.clientX, y: e.clientY };
    this.canvas.setPointerCapture(e.pointerId);
    this.aim = this.aimFor(e);
    e.preventDefault();
  };

  private move = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    this.aim = this.aimFor(e);
  };

  private up = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    const aim = this.aimFor(e);
    this.cancel();
    if (this.enabled && aim.valid) this.onLaunch({ angleDeg: aim.angleDeg, power: aim.power });
  };

  cancel = (): void => {
    this.start = null;
    this.pointerId = null;
    this.aim = null;
  };

  private aimFor(e: PointerEvent): AimState {
    const full = TUNING.launch.fullPowerDragFraction * Math.min(this.canvas.clientWidth, this.canvas.clientHeight);
    return aimFromDrag(e.clientX - this.start!.x, e.clientY - this.start!.y, full);
  }
}
