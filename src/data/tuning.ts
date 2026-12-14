/** All gameplay constants. World units are metres, seconds, kilograms; +y is up. */
export const TUNING = {
  physics: {
    stepSeconds: 1 / 60,
    velocityIterations: 8,
    positionIterations: 3,
    gravity: -20,
  },
  boulder: {
    radius: 1,
    density: 6,
    friction: 0.9,
    restitution: 0.3,
    /** Stand-ins for rolling resistance and air drag. */
    angularDamping: 0.03,
    linearDamping: 0.01,
  },
  terrain: {
    friction: 0.9,
    restitution: 0.1,
  },
  launch: {
    /** Speed given to the boulder at full power. */
    maxSpeed: 32,
    /** Weakest shove a release can produce, as a fraction of full power. */
    minPower: 0.08,
    /** Allowed launch direction, degrees above (+) or below (-) horizontal. */
    minAngleDeg: -35,
    maxAngleDeg: 75,
    /** Screen-space drag, as a fraction of the shorter screen side, that gives full power. */
    fullPowerDragFraction: 0.3,
  },
  runEnd: {
    /** Fraction of launch.maxSpeed below which the boulder counts as stopped. */
    lowSpeedFraction: 0.05,
    lowSpeedSeconds: 3,
    /** Also counts as stopped: this long without getting at least progressMetres further downhill. */
    noProgressSeconds: 6,
    progressMetres: 1,
    timeoutSeconds: 90,
  },
  camera: {
    viewHeight: 30,
    rampViewHeight: 42,
    lookAheadSeconds: 0.45,
    maxLookAhead: 8,
    followSharpness: 5,
    zoomSharpness: 1.5,
  },
} as const;
