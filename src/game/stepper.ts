/**
 * Converts uneven frame times into a whole number of fixed simulation steps,
 * so the simulation behaves the same at any display refresh rate.
 */
export class FixedStepper {
  private accumulator = 0;

  constructor(
    private readonly stepSeconds: number,
    /** Longest frame that is honoured; longer ones (tab stalls) are cut short. */
    private readonly maxFrameSeconds = 0.25,
  ) {}

  /** Returns how many fixed steps to run for this frame. */
  advance(frameSeconds: number): number {
    this.accumulator += Math.min(Math.max(frameSeconds, 0), this.maxFrameSeconds);
    const steps = Math.floor(this.accumulator / this.stepSeconds + 1e-9);
    this.accumulator -= steps * this.stepSeconds;
    return steps;
  }

  /** Fraction of a step left over, for render interpolation. */
  get alpha(): number {
    return this.accumulator / this.stepSeconds;
  }

  /** Call when resuming from pause or a hidden tab. */
  clear(): void {
    this.accumulator = 0;
  }
}
