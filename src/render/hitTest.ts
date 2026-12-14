import type { MathObject, ResolvedObject, Vec2, Viewport } from '../core/types';
import {
  distance,
  distancePointLine,
  distancePointSegment,
  polygonContains,
} from '../core/geometry';
import { sliderRect } from './slider';
import { unitsPerPixelX, unitsPerPixelY } from './viewport';

export interface HitTestArgs {
  objects: MathObject[];
  resolved: Record<string, ResolvedObject>;
  point: Vec2;
  viewport: Viewport;
  width: number;
  height: number;
  tolerancePx?: number;
}

function nearEdgePolygon(points: Vec2[], p: Vec2, tol: number): boolean {
  if (polygonContains(points, p)) return true;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (distancePointSegment(p, { type: 'segment', p1: { type: 'point', ...a }, p2: { type: 'point', ...b } }) < tol) {
      return true;
    }
  }
  return false;
}

/**
 * Picking must follow the visual layer order, not creation order. Otherwise a
 * polygon fill created after its vertices steals clicks from the vertices,
 * and a shaded inequality steals clicks from the curve drawn on top of it.
 */
function hitPriority(obj: MathObject): number {
  if (obj.kind === 'number' && obj.slider?.showInGraphics) return 10;
  switch (obj.kind) {
    case 'text': return 9;
    case 'point': return 8;
    case 'angle':
    case 'distance':
    case 'area': return 7;
    case 'segment':
    case 'ray':
    case 'vector': return 6;
    case 'line': return 5;
    case 'function': return 4;
    case 'circle': return 3;
    case 'polygon': return 2;
    case 'implicit': return 1;
    case 'inequality': return 0;
    default: return 3;
  }
}

export function hitTest(args: HitTestArgs): string | null {
  const { objects, resolved, point, viewport, width, height } = args;
  const tolerancePx = args.tolerancePx ?? 10;
  const tolX = tolerancePx * unitsPerPixelX(viewport, width);
  const tolY = tolerancePx * unitsPerPixelY(viewport, height);
  const tol = Math.max(tolX, tolY);

  const ordered = objects
    .map((obj, index) => ({ obj, index }))
    .sort((a, b) => hitPriority(a.obj) - hitPriority(b.obj) || a.index - b.index)
    .reverse();

  for (const { obj } of ordered) {
    if (!obj.visible) continue;
    const r = resolved[obj.label];
    if (!r || r.error || r.value === undefined) continue;
    const value = r.value;

    if (obj.kind === 'number' && obj.slider?.showInGraphics) {
      const rect = sliderRect(obj, viewport, width, height);
      if (rect) {
        // Convert the world-space anchor to screen space for the pointer.
        const screenX = ((point.x - viewport.xMin) / (viewport.xMax - viewport.xMin)) * width;
        const screenY = ((viewport.yMax - point.y) / (viewport.yMax - viewport.yMin)) * height;
        if (screenX >= rect.x && screenX <= rect.x + rect.w && screenY >= rect.y && screenY <= rect.y + rect.h) {
          return obj.label;
        }
      }
    }

    if (typeof value === 'object') {
      switch (value.type) {
        case 'point':
          if (distance(value, point) <= tol * 1.6) return obj.label;
          break;
        case 'line':
          if (distancePointLine(point, value) <= tol) return obj.label;
          break;
        case 'segment':
          if (distancePointSegment(point, value) <= tol) return obj.label;
          break;
        case 'ray': {
          const line = {
            type: 'line' as const,
            a: value.origin.y - value.through.y,
            b: value.through.x - value.origin.x,
            c: value.origin.x * value.through.y - value.through.x * value.origin.y,
          };
          const d = distancePointLine(point, line);
          const dot = (point.x - value.origin.x) * (value.through.x - value.origin.x)
            + (point.y - value.origin.y) * (value.through.y - value.origin.y);
          if (d <= tol && dot >= 0) return obj.label;
          break;
        }
        case 'vector':
          if (distancePointSegment(point, {
            type: 'segment',
            p1: value.from,
            p2: value.to,
          }) <= tol) return obj.label;
          break;
        case 'circle':
          if (Math.abs(distance(value.center, point) - value.radius) <= tol) return obj.label;
          break;
        case 'polygon':
          if (nearEdgePolygon(value.points, point, tol)) return obj.label;
          break;
        case 'function': {
          for (const dx of [0, -tolX, tolX]) {
            const y = value.fn(point.x + dx);
            if (Number.isFinite(y) && Math.abs(y - point.y) <= tolY * 1.8) return obj.label;
          }
          break;
        }
        case 'implicit':
          if (Math.abs(value.eval(point.x, point.y)) <= Math.max(0.08, tol * 3)) return obj.label;
          break;
        case 'inequality':
          if (value.eval(point.x, point.y) >= 0) return obj.label;
          break;
        case 'angle':
          if (distance(value.vertex, point) <= tol * 3) return obj.label;
          break;
        case 'distance': {
          const mid = { x: (value.p1.x + value.p2.x) / 2, y: (value.p1.y + value.p2.y) / 2 };
          if (distance(mid, point) <= tol * 2) return obj.label;
          break;
        }
        case 'area':
          if (distance(value.centroid, point) <= tol * 2) return obj.label;
          break;
        case 'text':
          if (distance(value.anchor, point) <= tol * 3) return obj.label;
          break;
        default:
          break;
      }
    }
  }
  return null;
}

/** A representative point for selection rectangles and focus. */
export function objectAnchor(obj: MathObject, resolved: Record<string, ResolvedObject>): Vec2 | null {
  const value = resolved[obj.label]?.value;
  if (!value || typeof value !== 'object') return null;
  switch (value.type) {
    case 'point':
      return { x: value.x, y: value.y };
    case 'line':
      return null;
    case 'segment':
      return { x: (value.p1.x + value.p2.x) / 2, y: (value.p1.y + value.p2.y) / 2 };
    case 'ray':
      return { x: (value.origin.x + value.through.x) / 2, y: (value.origin.y + value.through.y) / 2 };
    case 'vector':
      return { x: (value.from.x + value.to.x) / 2, y: (value.from.y + value.to.y) / 2 };
    case 'circle':
      return { x: value.center.x, y: value.center.y };
    case 'polygon':
      return value.points[0] ?? null;
    case 'angle':
      return { x: value.vertex.x, y: value.vertex.y };
    case 'distance':
      return { x: (value.p1.x + value.p2.x) / 2, y: (value.p1.y + value.p2.y) / 2 };
    case 'area':
      return { x: value.centroid.x, y: value.centroid.y };
    case 'text':
      return { x: value.anchor.x, y: value.anchor.y };
    case 'function': {
      const y = value.fn(0);
      return Number.isFinite(y) ? { x: 0, y } : null;
    }
    case 'implicit':
      return null;
    case 'inequality':
      return null;
    default:
      return null;
  }
}
