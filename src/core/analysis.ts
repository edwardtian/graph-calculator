import type { Viewport } from './types';
import { findExtrema, findRoots, simpson } from './geometry';

export interface ExtremumInfo {
  x: number;
  y: number;
  kind: 'min' | 'max';
}

export interface FunctionAnalysis {
  domain: { min: number; max: number } | null;
  range: { min: number; max: number } | null;
  roots: number[];
  extrema: ExtremumInfo[];
  yIntercept: number | null;
  integral: number | null;
  symmetry: 'even' | 'odd' | 'none';
  endLeft: string;
  endRight: string;
  sampleCount: number;
}

function endLabel(value: number): string {
  if (!Number.isFinite(value)) return 'undefined';
  if (Math.abs(value) > 1e6) return value > 0 ? '+∞' : '−∞';
  return Number(value.toFixed(3)).toString();
}

export function analyzeFunction(fn: (x: number) => number, vp: Viewport): FunctionAnalysis {
  const samples = 1200;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let finiteCount = 0;
  const points: { x: number; y: number }[] = [];

  for (let i = 0; i <= samples; i += 1) {
    const x = vp.xMin + ((vp.xMax - vp.xMin) * i) / samples;
    const y = fn(x);
    if (!Number.isFinite(y)) continue;
    finiteCount += 1;
    points.push({ x, y });
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  if (finiteCount === 0) {
    return {
      domain: null,
      range: null,
      roots: [],
      extrema: [],
      yIntercept: null,
      integral: null,
      symmetry: 'none',
      endLeft: 'undefined',
      endRight: 'undefined',
      sampleCount: 0,
    };
  }

  // Ignore wild outliers when estimating range (poles produce huge values).
  const ys = points.map((p) => p.y).sort((a, b) => a - b);
  const lo = ys[Math.floor(ys.length * 0.01)];
  const hi = ys[Math.floor(ys.length * 0.99)];
  const finiteRatio = finiteCount / (samples + 1);
  const useFullRange = finiteRatio > 0.98 && maxY - minY < 1e6;
  const rangeMin = useFullRange ? minY : lo;
  const rangeMax = useFullRange ? maxY : hi;

  const roots = findRoots(fn, vp.xMin, vp.xMax, { limit: 30 });
  const extrema = findExtrema(fn, vp.xMin, vp.xMax, 15);
  const y0 = fn(0);
  const yIntercept = Number.isFinite(y0) ? y0 : null;

  let symmetry: 'even' | 'odd' | 'none' = 'none';
  let evenOk = true;
  let oddOk = true;
  for (let i = 1; i <= 20; i += 1) {
    const x = (vp.xMax / 20) * i;
    const a = fn(x);
    const b = fn(-x);
    if (!Number.isFinite(a) || !Number.isFinite(b)) {
      evenOk = false;
      oddOk = false;
      break;
    }
    if (Math.abs(a - b) > 1e-4 * Math.max(1, Math.abs(a))) evenOk = false;
    if (Math.abs(a + b) > 1e-4 * Math.max(1, Math.abs(a))) oddOk = false;
  }
  if (evenOk) symmetry = 'even';
  else if (oddOk) symmetry = 'odd';

  const integralValue = simpson(fn, vp.xMin, vp.xMax);
  return {
    domain: { min: minX, max: maxX },
    range: { min: rangeMin, max: rangeMax },
    roots,
    extrema,
    yIntercept,
    integral: Number.isFinite(integralValue) ? integralValue : null,
    symmetry,
    endLeft: endLabel(fn(vp.xMin)),
    endRight: endLabel(fn(vp.xMax)),
    sampleCount: finiteCount,
  };
}

export function describeSymmetry(symmetry: FunctionAnalysis['symmetry']): string {
  switch (symmetry) {
    case 'even':
      return 'Even — symmetric about the y-axis';
    case 'odd':
      return 'Odd — symmetric about the origin';
    default:
      return 'No simple symmetry detected';
  }
}

export function formatInterval(
  interval: { min: number; max: number } | null,
  formatter: (n: number) => string,
): string {
  if (!interval) return '—';
  return `${formatter(interval.min)} … ${formatter(interval.max)}`;
}
