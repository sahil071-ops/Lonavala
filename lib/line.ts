import type { Point } from "./standings";

/** Fit a route line into a box, keeping its shape. Returns points in box units. */
export function fitLine(line: Point[] | null, box: { x: number; y: number; w: number; h: number }, photoAspect = 1.45): Point[] {
  const pts = line && line.length > 1 ? line : ([[0.45, 0.95], [0.5, 0.7], [0.48, 0.45], [0.55, 0.2], [0.5, 0.05]] as Point[]);
  const xs = pts.map((p) => p[0] * photoAspect);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const s = Math.min(box.w / Math.max(maxX - minX, 0.001), box.h / Math.max(maxY - minY, 0.001));
  const offX = box.x + (box.w - (maxX - minX) * s) / 2;
  const offY = box.y + (box.h - (maxY - minY) * s) / 2;
  return pts.map((_, i) => [offX + (xs[i] - minX) * s, offY + (ys[i] - minY) * s] as Point);
}

export function toPath(pts: Point[]): string {
  return pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
}
