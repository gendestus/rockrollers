import type { Point } from '../data/level';

/** Samples a Catmull-Rom curve through the control points, about every `spacing` metres. */
function sampleSection(points: Point[], spacing: number): Point[] {
  if (points.length < 3) return points.map((p) => ({ ...p }));
  const out: Point[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(i - 1, 0)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(i + 2, points.length - 1)];
    const steps = Math.max(1, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / spacing));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1.x + (p2.x - p0.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (3 * p1.x - p0.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (p2.y - p0.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (3 * p1.y - p0.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  out.push({ ...points[points.length - 1] });
  return out;
}

/** Turns the level's terrain sections into one polyline, used for both collision and drawing. */
export function buildTerrainPolyline(sections: Point[][], spacing = 0.75): Point[] {
  const out: Point[] = [];
  for (const section of sections) {
    for (const p of sampleSection(section, spacing)) {
      const last = out[out.length - 1];
      if (last && Math.hypot(p.x - last.x, p.y - last.y) < 0.01) continue;
      out.push(p);
    }
  }
  return out;
}

/** Height and slope (rise over run) of the ground surface at x. Ignores vertical faces. */
export function groundAt(polyline: Point[], x: number): { y: number; slope: number } {
  let best = { y: -Infinity, slope: 0 };
  for (let i = 0; i < polyline.length - 1; i++) {
    const a = polyline[i];
    const b = polyline[i + 1];
    if (Math.abs(b.x - a.x) < 0.05 || x < Math.min(a.x, b.x) || x > Math.max(a.x, b.x)) continue;
    const slope = (b.y - a.y) / (b.x - a.x);
    const y = a.y + (x - a.x) * slope;
    if (y > best.y) best = { y, slope };
  }
  return best;
}
