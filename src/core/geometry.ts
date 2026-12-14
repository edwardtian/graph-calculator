import type {
  CircleValue,
  LineValue,
  PointValue,
  PolygonValue,
  RayValue,
  SegmentValue,
  Vec2,
  VectorValue,
  Viewport,
} from './types';

export const EPS = 1e-9;

export function pt(x: number, y: number): PointValue {
  // Avoid -0 leaking into labels, JSON, or equality checks.
  return { type: 'point', x: x === 0 ? 0 : x, y: y === 0 ? 0 : y };
}

export function samePoint(a: Vec2, b: Vec2, eps = 1e-7): boolean {
  return Math.abs(a.x - b.x) <= eps && Math.abs(a.y - b.y) <= eps;
}

export function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function lineThrough(p1: Vec2, p2: Vec2): LineValue | null {
  const a = p1.y - p2.y;
  const b = p2.x - p1.x;
  const c = p1.x * p2.y - p2.x * p1.y;
  const norm = Math.hypot(a, b);
  if (norm < EPS) return null;
  return { type: 'line', a: a / norm, b: b / norm, c: c / norm };
}

export function lineFromSlopeIntercept(m: number, b: number): LineValue {
  const norm = Math.hypot(m, -1);
  return { type: 'line', a: m / norm, b: -1 / norm, c: b / norm };
}

export function lineFromVertical(x: number): LineValue {
  return { type: 'line', a: 1, b: 0, c: -x };
}

export function lineIsVertical(l: LineValue): boolean {
  return Math.abs(l.b) < EPS;
}

export function lineSlope(l: LineValue): number | null {
  if (Math.abs(l.b) < EPS) return null;
  return -l.a / l.b;
}

export function lineYAt(l: LineValue, x: number): number | null {
  if (Math.abs(l.b) < EPS) return null;
  return -(l.a * x + l.c) / l.b;
}

export function lineXAt(l: LineValue, y: number): number | null {
  if (Math.abs(l.a) < EPS) return null;
  return -(l.b * y + l.c) / l.a;
}

export function lineIntersection(l1: LineValue, l2: LineValue): PointValue | null {
  const det = l1.a * l2.b - l2.a * l1.b;
  if (Math.abs(det) < 1e-12) return null;
  const x = (l1.b * l2.c - l2.b * l1.c) / det;
  const y = (l1.c * l2.a - l2.c * l1.a) / det;
  return pt(x, y);
}

export function perpendicularLine(p: Vec2, l: LineValue): LineValue {
  // Direction of l is (b, -a); normal of the perpendicular is (b, -a).
  const a = l.b;
  const b = -l.a;
  const c = -(a * p.x + b * p.y);
  const norm = Math.hypot(a, b) || 1;
  return { type: 'line', a: a / norm, b: b / norm, c: c / norm };
}

export function parallelLine(p: Vec2, l: LineValue): LineValue {
  const c = -(l.a * p.x + l.b * p.y);
  return { type: 'line', a: l.a, b: l.b, c };
}

export function perpendicularBisector(p1: Vec2, p2: Vec2): LineValue | null {
  const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
  const a = p2.x - p1.x;
  const b = p2.y - p1.y;
  if (Math.hypot(a, b) < EPS) return null;
  const c = -(a * mid.x + b * mid.y);
  const norm = Math.hypot(a, b);
  return { type: 'line', a: a / norm, b: b / norm, c: c / norm };
}

export function projectPointOnLine(p: Vec2, l: LineValue): PointValue {
  const d = l.a * p.x + l.b * p.y + l.c;
  const denom = l.a * l.a + l.b * l.b || 1;
  return pt(p.x - (l.a * d) / denom, p.y - (l.b * d) / denom);
}

export function distancePointLine(p: Vec2, l: LineValue): number {
  const denom = Math.hypot(l.a, l.b) || 1;
  return Math.abs(l.a * p.x + l.b * p.y + l.c) / denom;
}

export function distancePointSegment(p: Vec2, s: SegmentValue): number {
  const dx = s.p2.x - s.p1.x;
  const dy = s.p2.y - s.p1.y;
  const len2 = dx * dx + dy * dy;
  if (len2 < EPS) return distance(p, s.p1);
  let t = ((p.x - s.p1.x) * dx + (p.y - s.p1.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (s.p1.x + t * dx), p.y - (s.p1.y + t * dy));
}

export function lineCircleIntersections(l: LineValue, c: CircleValue): PointValue[] {
  const d = l.a * c.center.x + l.b * c.center.y + l.c;
  const denom = l.a * l.a + l.b * l.b || 1;
  const foot = pt(c.center.x - (l.a * d) / denom, c.center.y - (l.b * d) / denom);
  const dist = Math.abs(d) / Math.sqrt(denom);
  if (dist > c.radius + 1e-7) return [];
  const half = Math.sqrt(Math.max(0, c.radius * c.radius - dist * dist));
  const len = Math.hypot(l.a, l.b) || 1;
  const ux = -l.b / len;
  const uy = l.a / len;
  if (half < 1e-9) return [foot];
  return [
    pt(foot.x + ux * half, foot.y + uy * half),
    pt(foot.x - ux * half, foot.y - uy * half),
  ];
}

export function circleCircleIntersections(c1: CircleValue, c2: CircleValue): PointValue[] {
  const d = distance(c1.center, c2.center);
  if (d < 1e-9 || d > c1.radius + c2.radius + 1e-7 || d < Math.abs(c1.radius - c2.radius) - 1e-7) {
    return [];
  }
  const a = (c1.radius * c1.radius - c2.radius * c2.radius + d * d) / (2 * d);
  const h2 = c1.radius * c1.radius - a * a;
  if (h2 < -1e-7) return [];
  const h = Math.sqrt(Math.max(0, h2));
  const mid = {
    x: c1.center.x + (a * (c2.center.x - c1.center.x)) / d,
    y: c1.center.y + (a * (c2.center.y - c1.center.y)) / d,
  };
  const rx = -(c2.center.y - c1.center.y) * (h / d);
  const ry = (c2.center.x - c1.center.x) * (h / d);
  if (h < 1e-9) return [pt(mid.x, mid.y)];
  return [pt(mid.x + rx, mid.y + ry), pt(mid.x - rx, mid.y - ry)];
}

export function segmentIntersection(s1: SegmentValue, s2: SegmentValue): PointValue | null {
  const l1 = lineThrough(s1.p1, s1.p2);
  const l2 = lineThrough(s2.p1, s2.p2);
  if (!l1 || !l2) return null;
  const p = lineIntersection(l1, l2);
  if (!p) return null;
  const within = (s: SegmentValue, q: PointValue) => {
    const minX = Math.min(s.p1.x, s.p2.x) - 1e-7;
    const maxX = Math.max(s.p1.x, s.p2.x) + 1e-7;
    const minY = Math.min(s.p1.y, s.p2.y) - 1e-7;
    const maxY = Math.max(s.p1.y, s.p2.y) + 1e-7;
    return q.x >= minX && q.x <= maxX && q.y >= minY && q.y <= maxY;
  };
  return within(s1, p) && within(s2, p) ? p : null;
}

export function polygonArea(points: Vec2[]): number {
  let area = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) / 2;
}

export function polygonCentroid(points: Vec2[]): PointValue {
  if (points.length === 0) return pt(0, 0);
  let cx = 0;
  let cy = 0;
  let area = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const cross = a.x * b.y - b.x * a.y;
    area += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  if (Math.abs(area) < 1e-9) {
    return pt(
      points.reduce((sum, p) => sum + p.x, 0) / points.length,
      points.reduce((sum, p) => sum + p.y, 0) / points.length,
    );
  }
  area /= 2;
  return pt(cx / (6 * area), cy / (6 * area));
}

export function angleAt(a: Vec2, vertex: Vec2, c: Vec2): number {
  const v1 = { x: a.x - vertex.x, y: a.y - vertex.y };
  const v2 = { x: c.x - vertex.x, y: c.y - vertex.y };
  const n1 = Math.hypot(v1.x, v1.y);
  const n2 = Math.hypot(v2.x, v2.y);
  if (n1 < EPS || n2 < EPS) return 0;
  const cos = Math.max(-1, Math.min(1, (v1.x * v2.x + v1.y * v2.y) / (n1 * n2)));
  return Math.acos(cos);
}

export function pointOnCircle(c: CircleValue, angle: number): PointValue {
  return pt(c.center.x + c.radius * Math.cos(angle), c.center.y + c.radius * Math.sin(angle));
}

/** Clip an infinite line to the viewport; returns null when it misses. */
export function clipLineToViewport(l: LineValue, vp: Viewport): [PointValue, PointValue] | null {
  const pts: PointValue[] = [];
  const add = (x: number, y: number) => {
    if (
      x >= vp.xMin - 1e-7
      && x <= vp.xMax + 1e-7
      && y >= vp.yMin - 1e-7
      && y <= vp.yMax + 1e-7
    ) {
      if (!pts.some((p) => Math.abs(p.x - x) < 1e-7 && Math.abs(p.y - y) < 1e-7)) {
        pts.push(pt(x, y));
      }
    }
  };
  if (Math.abs(l.b) > EPS) {
    add(vp.xMin, -(l.a * vp.xMin + l.c) / l.b);
    add(vp.xMax, -(l.a * vp.xMax + l.c) / l.b);
  }
  if (Math.abs(l.a) > EPS) {
    add(-(l.b * vp.yMin + l.c) / l.a, vp.yMin);
    add(-(l.b * vp.yMax + l.c) / l.a, vp.yMax);
  }
  if (pts.length < 2) return null;
  // Pick the two furthest points.
  let best: [PointValue, PointValue] = [pts[0], pts[1]];
  let bestD = -1;
  for (let i = 0; i < pts.length; i += 1) {
    for (let j = i + 1; j < pts.length; j += 1) {
      const d = distance(pts[i], pts[j]);
      if (d > bestD) {
        bestD = d;
        best = [pts[i], pts[j]];
      }
    }
  }
  return best;
}

export function numericalDerivative(fn: (x: number) => number, x: number): number {
  const h = Math.max(1e-6, Math.abs(x) * 1e-6);
  return (fn(x + h) - fn(x - h)) / (2 * h);
}

export function simpson(fn: (x: number) => number, a: number, b: number, n = 400): number {
  const steps = n % 2 === 0 ? n : n + 1;
  const h = (b - a) / steps;
  let sum = 0;
  for (let i = 0; i <= steps; i += 1) {
    const x = a + i * h;
    const y = fn(x);
    if (!Number.isFinite(y)) return NaN;
    const weight = i === 0 || i === steps ? 1 : i % 2 === 0 ? 2 : 4;
    sum += weight * y;
  }
  return (h / 3) * sum;
}

export interface RootOptions {
  samples?: number;
  limit?: number;
  tolerance?: number;
}

/** Find roots by sampling + bisection; filters asymptotes. */
export function findRoots(
  fn: (x: number) => number,
  xMin: number,
  xMax: number,
  opts: RootOptions = {},
): number[] {
  const samples = opts.samples ?? 900;
  const limit = opts.limit ?? 40;
  const tol = opts.tolerance ?? 1e-9;
  if (!(xMax > xMin)) return [];
  const roots: number[] = [];
  const addRoot = (x: number) => {
    if (!Number.isFinite(x)) return;
    if (roots.some((r) => Math.abs(r - x) < 1e-6)) return;
    const value = fn(x);
    if (Number.isFinite(value) && Math.abs(value) < 1e-5) roots.push(x);
  };

  let prevX = xMin;
  let prevY = fn(xMin);
  if (Number.isFinite(prevY) && Math.abs(prevY) < tol) addRoot(xMin);

  for (let i = 1; i <= samples && roots.length < limit; i += 1) {
    const x = xMin + ((xMax - xMin) * i) / samples;
    const y = fn(x);
    if (!Number.isFinite(y)) {
      prevX = x;
      prevY = y;
      continue;
    }
    if (Math.abs(y) < tol) addRoot(x);
    if (Number.isFinite(prevY) && prevY * y < 0) {
      let lo = prevX;
      let hi = x;
      let flo = prevY;
      for (let k = 0; k < 80; k += 1) {
        const mid = (lo + hi) / 2;
        const fmid = fn(mid);
        if (!Number.isFinite(fmid)) break;
        if (Math.abs(fmid) < 1e-12) {
          lo = mid;
          hi = mid;
          break;
        }
        if (flo * fmid < 0) {
          hi = mid;
        } else {
          lo = mid;
          flo = fmid;
        }
      }
      const root = (lo + hi) / 2;
      // Reject jump discontinuities (1/x etc.).
      if (Math.abs(fn(root)) < 1e-3) addRoot(root);
    }
    prevX = x;
    prevY = y;
  }
  return roots.sort((a, b) => a - b).slice(0, limit);
}

export function findExtrema(
  fn: (x: number) => number,
  xMin: number,
  xMax: number,
  limit = 20,
): { x: number; y: number; kind: 'min' | 'max' }[] {
  const samples = 900;
  const out: { x: number; y: number; kind: 'min' | 'max' }[] = [];
  let prevX = xMin;
  let prevD = numericalDerivative(fn, xMin);
  for (let i = 1; i <= samples && out.length < limit; i += 1) {
    const x = xMin + ((xMax - xMin) * i) / samples;
    const d = numericalDerivative(fn, x);
    if (Number.isFinite(prevD) && Number.isFinite(d) && prevD * d < 0) {
      // Ternary search on the derivative sign change.
      let lo = prevX;
      let hi = x;
      for (let k = 0; k < 70; k += 1) {
        const m1 = lo + (hi - lo) / 3;
        const m2 = hi - (hi - lo) / 3;
        const d1 = numericalDerivative(fn, m1);
        const d2 = numericalDerivative(fn, m2);
        if (d1 < d2) hi = m2;
        else lo = m1;
      }
      const ex = (lo + hi) / 2;
      const y = fn(ex);
      if (Number.isFinite(y)) {
        const kind: 'min' | 'max' = prevD < 0 ? 'min' : 'max';
        if (!out.some((e) => Math.abs(e.x - ex) < 1e-5)) out.push({ x: ex, y, kind });
      }
    } else if (Number.isFinite(d) && Math.abs(d) < 1e-6) {
      // A sample may land exactly on a stationary point; classify it with
      // neighbouring function values instead of a derivative sign change.
      const h = Math.max(1e-5, (xMax - xMin) / Math.max(1, samples));
      const left = fn(x - h);
      const center = fn(x);
      const right = fn(x + h);
      if (Number.isFinite(left) && Number.isFinite(center) && Number.isFinite(right)) {
        const kind: 'min' | 'max' | null = center <= left && center <= right
          ? 'min'
          : center >= left && center >= right
            ? 'max'
            : null;
        if (kind && !out.some((e) => Math.abs(e.x - x) < 1e-5)) {
          out.push({ x, y: center, kind });
        }
      }
    }
    prevX = x;
    prevD = d;
  }
  return out;
}

export function findIntersections(
  f1: (x: number) => number,
  f2: (x: number) => number,
  xMin: number,
  xMax: number,
  limit = 30,
): PointValue[] {
  const roots = findRoots((x) => f1(x) - f2(x), xMin, xMax, { limit });
  return roots
    .filter((x) => Number.isFinite(f1(x)) && Number.isFinite(f2(x)))
    .map((x) => pt(x, f1(x)));
}

export function fitLine(points: Vec2[]): LineValue | null {
  if (points.length < 2) return null;
  const n = points.length;
  const meanX = points.reduce((s, p) => s + p.x, 0) / n;
  const meanY = points.reduce((s, p) => s + p.y, 0) / n;
  let num = 0;
  let den = 0;
  for (const p of points) {
    num += (p.x - meanX) * (p.y - meanY);
    den += (p.x - meanX) ** 2;
  }
  if (den < 1e-12) return lineFromVertical(meanX);
  const m = num / den;
  const b = meanY - m * meanX;
  return lineFromSlopeIntercept(m, b);
}

export function tangentLine(fn: (x: number) => number, x0: number): LineValue | null {
  const y0 = fn(x0);
  if (!Number.isFinite(y0)) return null;
  const m = numericalDerivative(fn, x0);
  if (!Number.isFinite(m)) return null;
  return lineFromSlopeIntercept(m, y0 - m * x0);
}

export function normalLine(fn: (x: number) => number, x0: number): LineValue | null {
  const y0 = fn(x0);
  if (!Number.isFinite(y0)) return null;
  const m = numericalDerivative(fn, x0);
  if (!Number.isFinite(m)) return null;
  if (Math.abs(m) < 1e-9) return lineFromVertical(x0);
  const nm = -1 / m;
  return lineFromSlopeIntercept(nm, y0 - nm * x0);
}

export function polygonContains(points: Vec2[], p: Vec2): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const xi = points[i].x;
    const yi = points[i].y;
    const xj = points[j].x;
    const yj = points[j].y;
    const intersect = yi > p.y !== yj > p.y
      && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function polygonFromPoints(points: PointValue[]): PolygonValue {
  return { type: 'polygon', points };
}


export type LinearValue = LineValue | SegmentValue | RayValue | VectorValue;

export function isLinearValue(value: unknown): value is LinearValue {
  if (!value || typeof value !== 'object') return false;
  const type = (value as { type?: string }).type;
  return type === 'line' || type === 'segment' || type === 'ray' || type === 'vector';
}

/** The supporting infinite line of a line/segment/ray/vector. */
export function linearToLine(value: LinearValue): LineValue | null {
  switch (value.type) {
    case 'line':
      return value;
    case 'segment':
      return lineThrough(value.p1, value.p2);
    case 'ray':
      return lineThrough(value.origin, value.through);
    case 'vector':
      return lineThrough(value.from, value.to);
    default:
      return null;
  }
}

export function linearEndpoints(value: LinearValue): PointValue[] {
  switch (value.type) {
    case 'segment':
      return [value.p1, value.p2];
    case 'ray':
      return [value.origin];
    case 'vector':
      return [value.from, value.to];
    default:
      return [];
  }
}

function coordinateScale(...points: Vec2[]): number {
  return Math.max(1, ...points.flatMap((p) => [Math.abs(p.x), Math.abs(p.y)]));
}

export function pointOnLinear(value: LinearValue, p: Vec2, tolerance = 1e-7): boolean {
  const tol = tolerance * coordinateScale(p);
  switch (value.type) {
    case 'line':
      return distancePointLine(p, value) <= tol;
    case 'segment':
      return distancePointSegment(p, value) <= tol;
    case 'vector':
      return distancePointSegment(p, {
        type: 'segment',
        p1: value.from,
        p2: value.to,
      }) <= tol;
    case 'ray': {
      const line = linearToLine(value);
      if (!line) return distance(p, value.origin) <= tol;
      const dx = value.through.x - value.origin.x;
      const dy = value.through.y - value.origin.y;
      const dot = (p.x - value.origin.x) * dx + (p.y - value.origin.y) * dy;
      return distancePointLine(p, line) <= tol && dot >= -tol * Math.max(1, Math.hypot(dx, dy));
    }
    default:
      return false;
  }
}

function dedupeAndSortPoints(points: PointValue[], tolerance = 1e-6): PointValue[] {
  const unique: PointValue[] = [];
  for (const p of points) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    if (unique.some((q) => Math.abs(q.x - p.x) <= tolerance && Math.abs(q.y - p.y) <= tolerance)) {
      continue;
    }
    unique.push(pt(p.x, p.y));
  }
  return unique.sort((a, b) => (a.x - b.x) || (a.y - b.y));
}

/** Intersections of two bounded or unbounded linear objects. */
export function linearLinearIntersections(a: LinearValue, b: LinearValue): PointValue[] {
  const l1 = linearToLine(a);
  const l2 = linearToLine(b);
  if (!l1 || !l2) return [];
  const p = lineIntersection(l1, l2);
  if (p) {
    return pointOnLinear(a, p) && pointOnLinear(b, p) ? [p] : [];
  }
  // Collinear overlap: return shared endpoints (a finite representation for
  // segment/ray/vector overlaps). Full coincident lines are infinitely many
  // points, so they intentionally yield no finite result.
  const candidates = dedupeAndSortPoints([...linearEndpoints(a), ...linearEndpoints(b)]);
  return candidates.filter((q) => pointOnLinear(a, q) && pointOnLinear(b, q));
}

/** Intersections of a line/segment/ray/vector with a circle. */
export function linearCircleIntersections(
  linear: LinearValue,
  circle: CircleValue,
): PointValue[] {
  const line = linearToLine(linear);
  if (!line) return [];
  return dedupeAndSortPoints(
    lineCircleIntersections(line, circle).filter((p) => pointOnLinear(linear, p)),
  );
}

/**
 * Intersections of y = fn(x) with a line/segment/ray/vector.
 * The viewport bounds the numerical search; bounded objects filter the results.
 */
export function functionLinearIntersections(
  fn: (x: number) => number,
  linear: LinearValue,
  xMin: number,
  xMax: number,
): PointValue[] {
  const line = linearToLine(linear);
  if (!line) return [];

  // Vertical supporting line: solve the single x value instead of sampling y.
  if (Math.abs(line.b) < EPS) {
    const x = -line.c / line.a;
    const y = fn(x);
    if (!Number.isFinite(y)) return [];
    const p = pt(x, y);
    return pointOnLinear(linear, p) ? [p] : [];
  }

  const roots = findRoots((x) => {
    const lineY = lineYAt(line, x);
    if (lineY === null) return NaN;
    return fn(x) - lineY;
  }, xMin, xMax, { limit: 50 });

  return dedupeAndSortPoints(
    roots
      .filter((x) => Number.isFinite(fn(x)))
      .map((x) => pt(x, fn(x)))
      .filter((p) => pointOnLinear(linear, p)),
  );
}

export function functionCircleIntersections(
  fn: (x: number) => number,
  circle: CircleValue,
  xMin: number,
  xMax: number,
): PointValue[] {
  const roots = findRoots((x) => {
    const y = fn(x);
    if (!Number.isFinite(y)) return NaN;
    return (x - circle.center.x) ** 2 + (y - circle.center.y) ** 2 - circle.radius ** 2;
  }, xMin, xMax, { limit: 50 });
  return dedupeAndSortPoints(
    roots
      .filter((x) => Number.isFinite(fn(x)))
      .map((x) => pt(x, fn(x))),
  );
}

export function functionImplicitIntersections(
  fn: (x: number) => number,
  evalXY: (x: number, y: number) => number,
  xMin: number,
  xMax: number,
): PointValue[] {
  const roots = findRoots((x) => evalXY(x, fn(x)), xMin, xMax, { limit: 50 });
  return dedupeAndSortPoints(
    roots
      .filter((x) => Number.isFinite(fn(x)))
      .map((x) => pt(x, fn(x))),
  );
}

interface Parametrization {
  p0: Vec2;
  dir: Vec2;
  tMin: number;
  tMax: number;
}

function linearParametrization(linear: LinearValue, vp: Viewport): Parametrization | null {
  if (linear.type === 'line') {
    // A point on ax + by + c = 0, and the direction (-b, a).
    const denom = linear.a * linear.a + linear.b * linear.b;
    if (denom < EPS) return null;
    const p0 = {
      x: (-linear.a * linear.c) / denom,
      y: (-linear.b * linear.c) / denom,
    };
    const dir = { x: -linear.b, y: linear.a };
    const corners = [
      { x: vp.xMin, y: vp.yMin }, { x: vp.xMax, y: vp.yMin },
      { x: vp.xMin, y: vp.yMax }, { x: vp.xMax, y: vp.yMax },
    ];
    const ts = corners.map((c) => (c.x - p0.x) * dir.x + (c.y - p0.y) * dir.y);
    return { p0, dir, tMin: Math.min(...ts), tMax: Math.max(...ts) };
  }

  const p0 = linear.type === 'segment'
    ? linear.p1
    : linear.type === 'ray'
      ? linear.origin
      : linear.from;
  const p1 = linear.type === 'segment'
    ? linear.p2
    : linear.type === 'ray'
      ? linear.through
      : linear.to;
  const dir = { x: p1.x - p0.x, y: p1.y - p0.y };
  if (Math.hypot(dir.x, dir.y) < EPS) return null;

  if (linear.type === 'segment' || linear.type === 'vector') {
    return { p0, dir, tMin: 0, tMax: 1 };
  }

  // Ray: cover the viewport in the direction of travel.
  const corners = [
    { x: vp.xMin, y: vp.yMin }, { x: vp.xMax, y: vp.yMin },
    { x: vp.xMin, y: vp.yMax }, { x: vp.xMax, y: vp.yMax },
  ];
  const tMax = Math.max(
    1,
    ...corners.map((c) => (c.x - p0.x) * dir.x + (c.y - p0.y) * dir.y),
  );
  return { p0, dir, tMin: 0, tMax };
}

/** Intersections of a linear object with an implicit curve f(x,y) = 0. */
export function linearImplicitIntersections(
  linear: LinearValue,
  evalXY: (x: number, y: number) => number,
  vp: Viewport,
): PointValue[] {
  const param = linearParametrization(linear, vp);
  if (!param) return [];
  const { p0, dir, tMin, tMax } = param;
  const roots = findRoots(
    (t) => evalXY(p0.x + dir.x * t, p0.y + dir.y * t),
    tMin,
    tMax,
    { limit: 40, samples: linear.type === 'line' ? 800 : 500 },
  );
  return dedupeAndSortPoints(
    roots
      .filter((t) => t >= tMin - 1e-7 && t <= tMax + 1e-7)
      .map((t) => pt(p0.x + dir.x * t, p0.y + dir.y * t)),
  );
}

export { dedupeAndSortPoints };
