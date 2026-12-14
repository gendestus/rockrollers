/** The destruction catalogue. Sizes are metres; speeds are metres per second. */
export type TargetKind = 'shrub' | 'treeSmall' | 'treeMedium' | 'treeLarge' | 'cottage' | 'tallHouse' | 'barn' | 'tower';

export interface TargetSpec {
  label: string;
  group: 'shrub' | 'tree' | 'building';
  points: number;
  /** Drawn height; width follows from the sprite's proportions. */
  height: number;
  /** Solid part: a box standing on the ground, centred on the target. */
  collider: { halfWidth: number; height: number };
  /** Slowest impact, measured along the contact normal, that breaks it. */
  breakSpeed: number;
  /** How much the boulder is slowed on breaking it, as an equivalent mass in kg. */
  mass: number;
  /** Sprite name stem in public/art. */
  sprite: string;
}

export const TARGETS: Record<TargetKind, TargetSpec> = {
  shrub: { label: 'Shrub', group: 'shrub', points: 5, height: 1.7, collider: { halfWidth: 0.7, height: 1.2 }, breakSpeed: 1, mass: 0.1, sprite: 'shrub' },
  treeSmall: { label: 'Pine tree', group: 'tree', points: 25, height: 3.2, collider: { halfWidth: 0.35, height: 2.5 }, breakSpeed: 3, mass: 0.3, sprite: 'tree_small' },
  treeMedium: { label: 'Pine tree', group: 'tree', points: 25, height: 4.4, collider: { halfWidth: 0.45, height: 3.5 }, breakSpeed: 4, mass: 0.45, sprite: 'tree_medium' },
  treeLarge: { label: 'Pine tree', group: 'tree', points: 25, height: 5.8, collider: { halfWidth: 0.55, height: 4.7 }, breakSpeed: 5, mass: 0.65, sprite: 'tree_large' },
  cottage: { label: 'Cottage', group: 'building', points: 100, height: 3.8, collider: { halfWidth: 1.9, height: 3.0 }, breakSpeed: 7, mass: 2, sprite: 'cottage' },
  tower: { label: 'Watchtower', group: 'building', points: 125, height: 6.2, collider: { halfWidth: 1.3, height: 5.2 }, breakSpeed: 6, mass: 1.5, sprite: 'tower' },
  tallHouse: { label: 'Tall house', group: 'building', points: 150, height: 5.4, collider: { halfWidth: 1.8, height: 4.6 }, breakSpeed: 9.5, mass: 2.8, sprite: 'tall_house' },
  barn: { label: 'Large barn', group: 'building', points: 200, height: 4.6, collider: { halfWidth: 2.9, height: 3.8 }, breakSpeed: 11, mass: 4, sprite: 'barn' },
};

export const BOSS_POINTS = 1000;

/** Combo rule: chain length reached -> multiplier for that hit. */
export const COMBO = {
  windowSeconds: 1.5,
  tiers: [
    { fromHit: 10, multiplier: 3 },
    { fromHit: 6, multiplier: 2 },
    { fromHit: 3, multiplier: 1.5 },
    { fromHit: 1, multiplier: 1 },
  ],
} as const;
