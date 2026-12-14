/**
 * Level 1 geometry. World units are metres, +x is downhill (right), +y is up.
 *
 * The terrain is a list of sections. Each section is a list of control points
 * joined by a smooth curve; consecutive sections meet at a sharp corner.
 */
import type { BossConfig } from '../sim/boss';
import type { TargetKind } from './targets';

export interface Point {
  x: number;
  y: number;
}

export interface TargetPlacement {
  kind: TargetKind;
  /** Position along the course; the target stands on the ground there. */
  x: number;
}

export interface LevelData {
  terrainSections: Point[][];
  targets: TargetPlacement[];
  boss: BossConfig;
  boulderStart: Point;
  /** x of the ramp lip; crossing it counts as "reached the ramp". */
  rampLipX: number;
  /** x where the camera starts zooming out for the ramp and boss. */
  rampApproachX: number;
  bounds: { minX: number; maxX: number; minY: number };
  /** Named stretches of the course, for level authoring and debug display. */
  zones: { name: string; fromX: number; toX: number }[];
}

export const LEVEL: LevelData = {
  terrainSections: [
    // Back wall behind the summit.
    [
      { x: -6, y: 86 },
      { x: -6, y: 70.6 },
    ],
    // Summit: a launch pad that ends in a ledge, so the shove decides where the boulder first lands.
    [
      { x: -6, y: 70.6 },
      { x: 0, y: 70.3 },
      { x: 7, y: 69.9 },
      { x: 12, y: 69.7 },
    ],
    [
      { x: 12, y: 69.7 },
      { x: 12.5, y: 65.6 },
    ],
    // Pine forest: gentle, so smashing trees costs speed that the slope does not hand straight back.
    [
      { x: 12.5, y: 65.6 },
      { x: 22, y: 64.4 },
      { x: 34, y: 62.6 },
      { x: 40, y: 62.3 },
      { x: 50, y: 60.4 },
      { x: 60, y: 58.8 },
      { x: 66, y: 58.2 },
      { x: 70, y: 58.5 },
      { x: 73, y: 59.5 },
    ],
    [
      { x: 73, y: 59.5 },
      { x: 73.5, y: 54.5 },
    ],
    // Village: steeper, ending in a kicker.
    [
      { x: 73.5, y: 54.5 },
      { x: 84, y: 50.5 },
      { x: 96, y: 45 },
      { x: 106, y: 41.5 },
      { x: 116, y: 36 },
      { x: 124, y: 33 },
      { x: 129, y: 32.4 },
      { x: 133, y: 33.6 },
    ],
    [
      { x: 133, y: 33.6 },
      { x: 133.5, y: 28 },
    ],
    // Rocky runout: uneven, with a dip and a hump, running into the grand ramp.
    [
      { x: 133.5, y: 28 },
      { x: 140, y: 25.6 },
      { x: 146, y: 22.4 },
      { x: 151, y: 21 },
      { x: 156, y: 21.9 },
      { x: 160, y: 20.6 },
      { x: 170, y: 15.5 },
      { x: 182, y: 10.5 },
      { x: 194, y: 7 },
      { x: 203, y: 5.6 },
      { x: 210, y: 6.2 },
      { x: 216, y: 8.8 },
      { x: 221, y: 13 },
    ],
    // Cliff under the ramp lip.
    [
      { x: 221, y: 13 },
      { x: 221.6, y: 1.2 },
    ],
    // Landing meadow.
    [
      { x: 221.6, y: 1.2 },
      { x: 240, y: 0.4 },
      { x: 280, y: 0 },
      { x: 345, y: 0 },
      { x: 440, y: 0 },
    ],
  ],
  targets: [
    // Pine forest: closely spaced trees and shrubs.
    { kind: 'shrub', x: 16 },
    { kind: 'treeSmall', x: 19 },
    { kind: 'treeMedium', x: 22.5 },
    { kind: 'shrub', x: 25.5 },
    { kind: 'treeLarge', x: 28.5 },
    { kind: 'treeMedium', x: 32 },
    { kind: 'treeSmall', x: 35 },
    { kind: 'shrub', x: 37.5 },
    { kind: 'treeLarge', x: 41 },
    { kind: 'treeMedium', x: 44.5 },
    { kind: 'treeLarge', x: 48 },
    { kind: 'shrub', x: 51 },
    { kind: 'treeSmall', x: 54 },
    { kind: 'treeMedium', x: 57 },
    { kind: 'treeLarge', x: 60.5 },
    { kind: 'treeSmall', x: 64 },
    // Village: houses packed where a slow boulder drops in, a clearer line further down.
    { kind: 'cottage', x: 84 },
    { kind: 'tallHouse', x: 89.5 },
    { kind: 'shrub', x: 79 },
    { kind: 'cottage', x: 95 },
    { kind: 'barn', x: 101.5 },
    { kind: 'tower', x: 112 },
    { kind: 'shrub', x: 117 },
    { kind: 'cottage', x: 122 },
    // Rocky runout: the same idea, with open ground before the ramp.
    { kind: 'treeLarge', x: 137.5 },
    { kind: 'tower', x: 142 },
    { kind: 'shrub', x: 147 },
    { kind: 'cottage', x: 152 },
    { kind: 'treeMedium', x: 158 },
    { kind: 'tallHouse', x: 163 },
    { kind: 'barn', x: 170 },
  ],
  boss: { x: 236, y: 20.9, amplitude: 5, period: 4, bob: 0.4 },
  boulderStart: { x: 0, y: 71.3 },
  rampLipX: 221,
  rampApproachX: 165,
  bounds: { minX: -30, maxX: 300, minY: -25 },
  zones: [
    { name: 'Summit', fromX: -6, toX: 12 },
    { name: 'Pine forest', fromX: 12, toX: 73 },
    { name: 'Village', fromX: 73, toX: 133 },
    { name: 'Rocky runout', fromX: 133, toX: 194 },
    { name: 'Grand ramp', fromX: 194, toX: 221 },
    { name: 'Landing meadow', fromX: 221, toX: 300 },
  ],
};
