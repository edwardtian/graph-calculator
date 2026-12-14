import type { Vec2, Viewport } from './types';

export interface FunctionPath {
  points: Vec2[];
}

export interface ImplicitSamples {
  segments: [Vec2, Vec2][];
  /** Row-run rectangles for inequality shading, in world coordinates. */
  cells: { x: number; y: number; w: number; h: number }[];
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** A 1/2/5 × 10^n step that is at least `targetPx` pixels wide. */
export function niceStep(unitsPerPixel: number, targetPx = 24): number {
  const raw = targetPx * unitsPerPixel;
  if (!Number.isFinite(raw) || raw <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const candidates = [1, 2, 5, 10].map((m) => m * pow);
  return candidates.find((c) => c >= raw) ?? 10 * pow;
}

/**
 * Sample y = f(x) into polylines. Breaks at poles and domain gaps, and keeps
 * enough samples for a crisp curve at any zoom level.
 */
export function sampleFunction(
  fn: (x: number) => number,
  vp: Viewport,
  pixelWidth: number,
  pixelHeight: number,
): FunctionPath[] {
  if (!(vp.xMax > vp.xMin) || pixelWidth <= 0) return [];
  const width = Math.max(1, pixelWidth);
  const samples = Math.round(clamp(width * 1.35, 500, 2600));
  const step = (vp.xMax - vp.xMin) / samples;
  const range = vp.yMax - vp.yMin;
  const paths: FunctionPath[] = [];
  let current: Vec2[] = [];
  let prev: Vec2 | null = null;

  const breakPath = () => {
    if (current.length >= 2) paths.push({ points: current });
    current = [];
    prev = null;
  };

  for (let i = 0; i <= samples; i += 1) {
    const x = vp.xMin + i * step;
    const y = fn(x);
    if (!Number.isFinite(y) || Math.abs(y) > 1e12) {
      breakPath();
      continue;
    }
    const point = { x, y };
    if (prev) {
      const dy = y - prev.y;
      const signChange = Math.sign(y) !== Math.sign(prev.y);
      // A pole: both sides far outside the viewport with opposite signs.
      if (signChange && Math.abs(dy) > range * 8) {
        breakPath();
        current.push(point);
        prev = point;
        continue;
      }
      if (Math.abs(dy) > range * 1e4) {
        breakPath();
        current.push(point);
        prev = point;
        continue;
      }
    }
    current.push(point);
    prev = point;
  }
  breakPath();
  return paths;
}

function lerp(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/**
 * Marching squares for f(x,y) = 0. For inequalities, also returns row-run
 * rectangles covering the inside region.
 */
export function sampleImplicit(
  evalXY: (x: number, y: number) => number,
  vp: Viewport,
  pixelWidth: number,
  pixelHeight: number,
  options: { shade?: boolean } = {},
): ImplicitSamples {
  const segments: [Vec2, Vec2][] = [];
  const cells: { x: number; y: number; w: number; h: number }[] = [];
  if (!(vp.xMax > vp.xMin) || !(vp.yMax > vp.yMin)) return { segments, cells };

  const cols = Math.round(clamp(pixelWidth / 6, 50, 220));
  const rows = Math.round(clamp(pixelHeight / 6, 40, 170));
  const dx = (vp.xMax - vp.xMin) / cols;
  const dy = (vp.yMax - vp.yMin) / rows;

  const values: number[][] = [];
  for (let j = 0; j <= rows; j += 1) {
    const row: number[] = [];
    const y = vp.yMin + j * dy;
    for (let i = 0; i <= cols; i += 1) {
      const x = vp.xMin + i * dx;
      row.push(evalXY(x, y));
    }
    values.push(row);
  }

  const insideAt = (v: number) => Number.isFinite(v) && v >= 0;

  for (let j = 0; j < rows; j += 1) {
    let runStart = -1;
    for (let i = 0; i < cols; i += 1) {
      const x0 = vp.xMin + i * dx;
      const x1 = x0 + dx;
      const y0 = vp.yMin + j * dy;
      const y1 = y0 + dy;
      const v0 = values[j][i]; // bottom-left
      const v1 = values[j][i + 1]; // bottom-right
      const v2 = values[j + 1][i + 1]; // top-right
      const v3 = values[j + 1][i]; // top-left
      const corners = [v0, v1, v2, v3];
      const points = [
        { x: x0, y: y0 },
        { x: x1, y: y0 },
        { x: x1, y: y1 },
        { x: x0, y: y1 },
      ];

      if (options.shade) {
        const center = (v0 + v1 + v2 + v3) / 4;
        if (insideAt(center)) {
          if (runStart < 0) runStart = i;
        } else if (runStart >= 0) {
          cells.push({ x: vp.xMin + runStart * dx, y: y0, w: (i - runStart) * dx, h: dy });
          runStart = -1;
        }
      }

      if (!corners.every((v) => Number.isFinite(v))) continue;
      const crossings: Vec2[] = [];
      const edges: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 0]];
      for (const [a, b] of edges) {
        const va = corners[a];
        const vb = corners[b];
        if (va === 0 && vb === 0) continue;
        if ((va < 0 && vb >= 0) || (va >= 0 && vb < 0)) {
          const t = va / (va - vb);
          crossings.push(lerp(points[a], points[b], t));
        }
      }
      // Deduplicate corner hits.
      const unique = crossings.filter(
        (p, idx) => crossings.findIndex((q) => Math.abs(q.x - p.x) < 1e-12 && Math.abs(q.y - p.y) < 1e-12) === idx,
      );
      if (unique.length === 2) {
        segments.push([unique[0], unique[1]]);
      } else if (unique.length === 4) {
        // Ambiguous saddle: use the centre value to pair edges.
        const center = (v0 + v1 + v2 + v3) / 4;
        if (insideAt(center)) {
          segments.push([unique[0], unique[3]]);
          segments.push([unique[1], unique[2]]);
        } else {
          segments.push([unique[0], unique[1]]);
          segments.push([unique[2], unique[3]]);
        }
      }
    }
    if (options.shade && runStart >= 0) {
      const y0 = vp.yMin + j * dy;
      cells.push({ x: vp.xMin + runStart * dx, y: y0, w: (cols - runStart) * dx, h: dy });
    }
  }

  return { segments, cells };
}

/** Sample a function for a table of values. */
export function tableValues(
  fn: (x: number) => number,
  start: number,
  end: number,
  step: number,
  limit = 200,
): { x: number; y: number }[] {
  if (!(step > 0) || !(end >= start)) return [];
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i <= limit; i += 1) {
    const x = start + i * step;
    if (x > end + step * 1e-9) break;
    out.push({ x, y: fn(x) });
  }
  return out;
}
