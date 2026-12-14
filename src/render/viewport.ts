import type { Vec2, Viewport } from '../core/types';

export function worldToScreen(
  point: Vec2,
  vp: Viewport,
  width: number,
  height: number,
): { x: number; y: number } {
  return {
    x: ((point.x - vp.xMin) / (vp.xMax - vp.xMin)) * width,
    y: ((vp.yMax - point.y) / (vp.yMax - vp.yMin)) * height,
  };
}

export function screenToWorld(
  x: number,
  y: number,
  vp: Viewport,
  width: number,
  height: number,
): Vec2 {
  return {
    x: vp.xMin + (x / width) * (vp.xMax - vp.xMin),
    y: vp.yMax - (y / height) * (vp.yMax - vp.yMin),
  };
}

export function unitsPerPixelX(vp: Viewport, width: number): number {
  return (vp.xMax - vp.xMin) / Math.max(1, width);
}

export function unitsPerPixelY(vp: Viewport, height: number): number {
  return (vp.yMax - vp.yMin) / Math.max(1, height);
}

export function zoomPercent(vp: Viewport): number {
  const span = vp.xMax - vp.xMin;
  return Math.round((20 / span) * 100);
}

export function tickDecimals(step: number): number {
  if (!Number.isFinite(step) || step <= 0) return 0;
  if (step >= 1) return 0;
  return Math.min(6, Math.max(0, Math.ceil(-Math.log10(step))));
}

export function formatTick(value: number, step: number): string {
  if (Math.abs(value) < step * 1e-6) return '0';
  const decimals = tickDecimals(step);
  const fixed = value.toFixed(decimals);
  return fixed.includes('.') ? fixed.replace(/0+$/, '').replace(/\.$/, '') : fixed;
}

export function isInViewport(p: Vec2, vp: Viewport): boolean {
  return p.x >= vp.xMin && p.x <= vp.xMax && p.y >= vp.yMin && p.y <= vp.yMax;
}
