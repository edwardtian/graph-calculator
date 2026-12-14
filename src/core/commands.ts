import type {
  AngleValue,
  AreaValue,
  CircleValue,
  DistanceValue,
  FunctionValue,
  GeoValue,
  LineValue,
  MathObject,
  PointValue,
  PolygonValue,
  ResolvedObject,
  Settings,
  Viewport,
} from './types';
import {
  angleAt,
  circleCircleIntersections,
  dedupeAndSortPoints,
  distance,
  findExtrema,
  findIntersections,
  findRoots,
  fitLine,
  functionCircleIntersections,
  functionImplicitIntersections,
  functionLinearIntersections,
  isLinearValue,
  lineThrough,
  linearCircleIntersections,
  linearImplicitIntersections,
  linearLinearIntersections,
  numericalDerivative,
  normalLine,
  parallelLine,
  perpendicularBisector,
  perpendicularLine,
  polygonArea,
  polygonCentroid,
  pt,
  simpson,
  tangentLine,
} from './geometry';
import { splitTopLevel, unquote } from './normalize';

export interface CommandContext {
  object: MathObject;
  args: string[];
  resolveObject: (label: string) => ResolvedObject | undefined;
  evaluate: (expr: string) => number;
  viewport: Viewport;
  settings: Settings;
}

function fail(message: string): never {
  throw new Error(message);
}

function valueOf(ctx: CommandContext, raw: string): GeoValue {
  const trimmed = raw.trim();
  // Allow coordinate pairs directly as command arguments, e.g. Circle((0, 0), 2).
  if (trimmed.startsWith('(') && trimmed.endsWith(')')) {
    const parts = splitTopLevel(trimmed.slice(1, -1));
    if (parts.length === 2) {
      return pt(ctx.evaluate(parts[0]), ctx.evaluate(parts[1]));
    }
  }
  const obj = ctx.resolveObject(trimmed);
  if (obj) {
    if (obj.error) fail(obj.error);
    if (obj.value === undefined) fail(`“${trimmed}” has no value yet.`);
    return obj.value;
  }
  return ctx.evaluate(trimmed);
}

function pointOf(ctx: CommandContext, raw: string): PointValue {
  const value = valueOf(ctx, raw);
  if (typeof value === 'object' && value.type === 'point') return value;
  if (typeof value === 'object' && value.type === 'circle') return value.center;
  fail(`Expected a point, but got “${raw}”.`);
}

function numberArg(ctx: CommandContext, raw: string): number {
  const value = valueOf(ctx, raw);
  if (typeof value === 'number') return value;
  if (typeof value === 'object' && value.type === 'point') return value.x;
  fail(`Expected a number, but got “${raw}”.`);
}

function functionOf(ctx: CommandContext, raw: string): FunctionValue {
  const value = valueOf(ctx, raw);
  if (typeof value === 'object' && value.type === 'function') return value;
  fail(`Expected a function, but got “${raw}”.`);
}

function lineOf(ctx: CommandContext, raw: string): LineValue {
  const value = valueOf(ctx, raw);
  if (typeof value === 'object' && value.type === 'line') return value;
  if (typeof value === 'object' && value.type === 'segment') {
    const line = lineThrough(value.p1, value.p2);
    if (!line) fail('The segment is too short to define a line.');
    return line;
  }
  if (typeof value === 'object' && value.type === 'ray') {
    const line = lineThrough(value.origin, value.through);
    if (!line) fail('The ray is too short to define a line.');
    return line;
  }
  fail(`Expected a line, but got “${raw}”.`);
}

function circleOf(ctx: CommandContext, raw: string): CircleValue {
  const value = valueOf(ctx, raw);
  if (typeof value === 'object' && value.type === 'circle') return value;
  fail(`Expected a circle, but got “${raw}”.`);
}

function polygonOf(ctx: CommandContext, raw: string): PolygonValue {
  const value = valueOf(ctx, raw);
  if (typeof value === 'object' && value.type === 'polygon') return value;
  fail(`Expected a polygon, but got “${raw}”.`);
}

function nth<T>(items: T[], index: number | undefined, what: string): T {
  if (items.length === 0) fail(`No ${what} found in the current view. Try zooming or panning.`);
  const i = index === undefined ? 0 : Math.round(index) - 1;
  if (i < 0 || i >= items.length) {
    fail(`Only ${items.length} ${what}${items.length === 1 ? '' : 's'} found in the current view.`);
  }
  return items[i];
}


/**
 * All intersections between two resolved values, deduplicated and sorted for
 * stable n-th indexing. Shared by the `Intersect` command and the Intersect tool.
 */
export function intersectGeoValues(
  first: GeoValue,
  second: GeoValue,
  viewport: Viewport,
): PointValue[] {
  let points: PointValue[] = [];

  const firstFunction = typeof first === 'object' && first.type === 'function' ? first : null;
  const secondFunction = typeof second === 'object' && second.type === 'function' ? second : null;
  const firstImplicit = typeof first === 'object' && first.type === 'implicit' ? first : null;
  const secondImplicit = typeof second === 'object' && second.type === 'implicit' ? second : null;
  const firstCircle = typeof first === 'object' && first.type === 'circle' ? first : null;
  const secondCircle = typeof second === 'object' && second.type === 'circle' ? second : null;
  const firstLinear = isLinearValue(first) ? first : null;
  const secondLinear = isLinearValue(second) ? second : null;

  if (firstFunction && secondFunction) {
    points = findIntersections(firstFunction.fn, secondFunction.fn, viewport.xMin, viewport.xMax);
  } else if (firstLinear && secondLinear) {
    points = linearLinearIntersections(firstLinear, secondLinear);
  } else if (firstLinear && secondCircle) {
    points = linearCircleIntersections(firstLinear, secondCircle);
  } else if (firstCircle && secondLinear) {
    points = linearCircleIntersections(secondLinear, firstCircle);
  } else if (firstCircle && secondCircle) {
    points = dedupeAndSortPoints(circleCircleIntersections(firstCircle, secondCircle));
  } else if (firstFunction && secondCircle) {
    points = functionCircleIntersections(firstFunction.fn, secondCircle, viewport.xMin, viewport.xMax);
  } else if (firstCircle && secondFunction) {
    points = functionCircleIntersections(secondFunction.fn, firstCircle, viewport.xMin, viewport.xMax);
  } else if (firstFunction && secondLinear) {
    points = functionLinearIntersections(firstFunction.fn, secondLinear, viewport.xMin, viewport.xMax);
  } else if (firstLinear && secondFunction) {
    points = functionLinearIntersections(secondFunction.fn, firstLinear, viewport.xMin, viewport.xMax);
  } else if (firstFunction && secondImplicit) {
    points = functionImplicitIntersections(firstFunction.fn, secondImplicit.eval, viewport.xMin, viewport.xMax);
  } else if (firstImplicit && secondFunction) {
    points = functionImplicitIntersections(secondFunction.fn, firstImplicit.eval, viewport.xMin, viewport.xMax);
  } else if (firstLinear && secondImplicit) {
    points = linearImplicitIntersections(firstLinear, secondImplicit.eval, viewport);
  } else if (firstImplicit && secondLinear) {
    points = linearImplicitIntersections(secondLinear, firstImplicit.eval, viewport);
  } else {
    fail('Intersect supports functions, implicit curves, lines, segments, rays, vectors and circles.');
  }

  return dedupeAndSortPoints(points);
}

export function evaluateCommand(ctx: CommandContext): { value: GeoValue; description?: string } {
  const name = ctx.object.command?.name ?? '';
  const args = ctx.args;

  switch (name) {
    case 'Point': {
      return { value: pt(numberArg(ctx, args[0]), numberArg(ctx, args[1])) };
    }
    case 'Line': {
      const p1 = pointOf(ctx, args[0]);
      const p2 = pointOf(ctx, args[1]);
      const line = lineThrough(p1, p2);
      if (!line) fail('Two distinct points are needed to define a line.');
      return { value: line };
    }
    case 'Segment': {
      const p1 = pointOf(ctx, args[0]);
      const p2 = pointOf(ctx, args[1]);
      return { value: { type: 'segment', p1, p2 } };
    }
    case 'Ray': {
      const origin = pointOf(ctx, args[0]);
      const through = pointOf(ctx, args[1]);
      return { value: { type: 'ray', origin, through } };
    }
    case 'Vector': {
      const from = pointOf(ctx, args[0]);
      const to = pointOf(ctx, args[1]);
      return { value: { type: 'vector', from, to } };
    }
    case 'Circle': {
      const center = pointOf(ctx, args[0]);
      const second = valueOf(ctx, args[1]);
      let radius: number;
      if (typeof second === 'number') {
        radius = Math.abs(second);
      } else if (typeof second === 'object' && second.type === 'point') {
        radius = distance(center, second);
      } else {
        fail('A circle needs a point on the circle or a radius.');
      }
      if (!(radius > 0) || !Number.isFinite(radius)) fail('The circle radius must be positive.');
      return { value: { type: 'circle', center, radius } };
    }
    case 'Polygon': {
      const points = args.map((arg) => pointOf(ctx, arg));
      if (points.length < 3) fail('A polygon needs at least three points.');
      return { value: { type: 'polygon', points } };
    }
    case 'Midpoint': {
      if (args.length === 1) {
        const value = valueOf(ctx, args[0]);
        if (typeof value === 'object' && value.type === 'segment') {
          return {
            value: pt((value.p1.x + value.p2.x) / 2, (value.p1.y + value.p2.y) / 2),
          };
        }
        if (typeof value === 'object' && value.type === 'circle') return { value: value.center };
        fail('Midpoint expects two points, a segment, or a circle.');
      }
      const p1 = pointOf(ctx, args[0]);
      const p2 = pointOf(ctx, args[1]);
      return { value: pt((p1.x + p2.x) / 2, (p1.y + p2.y) / 2) };
    }
    case 'PerpendicularLine': {
      const values = args.map((arg) => valueOf(ctx, arg));
      const point = values.find((v): v is PointValue => typeof v === 'object' && v.type === 'point');
      const line = values.find((v): v is LineValue => typeof v === 'object' && v.type === 'line');
      if (!point || !line) fail('PerpendicularLine expects a point and a line.');
      return { value: perpendicularLine(point, line) };
    }
    case 'ParallelLine': {
      const values = args.map((arg) => valueOf(ctx, arg));
      const point = values.find((v): v is PointValue => typeof v === 'object' && v.type === 'point');
      const line = values.find((v): v is LineValue => typeof v === 'object' && v.type === 'line');
      if (!point || !line) fail('ParallelLine expects a point and a line.');
      return { value: parallelLine(point, line) };
    }
    case 'PerpendicularBisector': {
      if (args.length === 1) {
        const value = valueOf(ctx, args[0]);
        if (typeof value === 'object' && value.type === 'segment') {
          const line = perpendicularBisector(value.p1, value.p2);
          if (!line) fail('The segment is too short.');
          return { value: line };
        }
        fail('PerpendicularBisector expects two points or a segment.');
      }
      const p1 = pointOf(ctx, args[0]);
      const p2 = pointOf(ctx, args[1]);
      const line = perpendicularBisector(p1, p2);
      if (!line) fail('Two distinct points are needed.');
      return { value: line };
    }
    case 'Tangent':
    case 'Normal': {
      const fn = functionOf(ctx, args[0]);
      const second = valueOf(ctx, args[1]);
      const x0 = typeof second === 'number'
        ? second
        : typeof second === 'object' && second.type === 'point'
          ? second.x
          : NaN;
      if (!Number.isFinite(x0)) fail('Expected an x value or a point on the function.');
      const line = name === 'Tangent' ? tangentLine(fn.fn, x0) : normalLine(fn.fn, x0);
      if (!line) fail(`Could not build a ${name.toLowerCase()} at x = ${x0}.`);
      return { value: line };
    }
    case 'Distance': {
      if (args.length === 1) {
        const value = valueOf(ctx, args[0]);
        if (typeof value === 'object' && value.type === 'segment') {
          const d = distance(value.p1, value.p2);
          return {
            value: { type: 'distance', p1: value.p1, p2: value.p2, value: d },
          };
        }
        fail('Distance expects two points or a segment.');
      }
      const p1 = pointOf(ctx, args[0]);
      const p2 = pointOf(ctx, args[1]);
      return {
        value: { type: 'distance', p1, p2, value: distance(p1, p2) },
      };
    }
    case 'Angle': {
      const a = pointOf(ctx, args[0]);
      const vertex = pointOf(ctx, args[1]);
      const c = pointOf(ctx, args[2]);
      return {
        value: { type: 'angle', a, vertex, c, radians: angleAt(a, vertex, c) },
      };
    }
    case 'Area': {
      const value = valueOf(ctx, args[0]);
      if (typeof value === 'object' && value.type === 'polygon') {
        return {
          value: {
            type: 'area',
            value: polygonArea(value.points),
            centroid: polygonCentroid(value.points),
            points: value.points,
          },
        };
      }
      if (typeof value === 'object' && value.type === 'circle') {
        return {
          value: {
            type: 'area',
            value: Math.PI * value.radius * value.radius,
            centroid: value.center,
            circle: value,
          },
        };
      }
      fail('Area expects a polygon or a circle.');
    }
    case 'Intersect': {
      const first = valueOf(ctx, args[0]);
      const second = valueOf(ctx, args[1]);
      const index = args.length >= 3 ? numberArg(ctx, args[2]) : undefined;
      return {
        value: nth(intersectGeoValues(first, second, ctx.viewport), index, 'intersection'),
      };
    }
    case 'Root': {
      const fn = functionOf(ctx, args[0]);
      const index = args.length >= 2 ? numberArg(ctx, args[1]) : undefined;
      const roots = findRoots(fn.fn, ctx.viewport.xMin, ctx.viewport.xMax);
      const root = nth(roots, index, 'root');
      return { value: pt(root, 0) };
    }
    case 'Extremum': {
      const fn = functionOf(ctx, args[0]);
      const index = args.length >= 2 ? numberArg(ctx, args[1]) : undefined;
      const extrema = findExtrema(fn.fn, ctx.viewport.xMin, ctx.viewport.xMax);
      const ext = nth(extrema, index, 'extremum');
      return { value: pt(ext.x, ext.y) };
    }
    case 'Derivative': {
      const fn = functionOf(ctx, args[0]);
      const order = args.length >= 2 ? Math.max(1, Math.round(numberArg(ctx, args[1]))) : 1;
      let current = fn.fn;
      for (let i = 0; i < order; i += 1) {
        const prev = current;
        current = (x: number) => numericalDerivative(prev, x);
      }
      return {
        value: {
          type: 'function',
          fn: current,
          expr: `Derivative(${args[0]})`,
          param: 'x',
          latexExpr: `${args[0]}${order === 1 ? "'" : `^{(${order})}`}(x)`,
        },
        description: `Derivative of ${args[0]}`,
      };
    }
    case 'Integral': {
      const fn = functionOf(ctx, args[0]);
      if (args.length === 1) {
        return {
          value: {
            type: 'function',
            fn: (x: number) => simpson(fn.fn, 0, x),
            expr: `Integral(${args[0]})`,
            param: 'x',
            latexExpr: `\\int ${args[0]}(x)\\,dx`,
          },
          description: `Antiderivative of ${args[0]}`,
        };
      }
      const a = numberArg(ctx, args[1]);
      const b = numberArg(ctx, args[2]);
      const value = simpson(fn.fn, a, b);
      if (!Number.isFinite(value)) fail('The integral could not be evaluated.');
      return { value, description: `Integral from ${a} to ${b}` };
    }
    case 'FitLine': {
      const points = args.map((arg) => pointOf(ctx, arg));
      const line = fitLine(points);
      if (!line) fail('At least two points are needed for a line of best fit.');
      return { value: line };
    }
    case 'Text': {
      const text = unquote(args[0]);
      const anchor = ctx.object.anchor
        ? pt(ctx.object.anchor.x, ctx.object.anchor.y)
        : pt(
          (ctx.viewport.xMin + ctx.viewport.xMax) / 2,
          (ctx.viewport.yMin + ctx.viewport.yMax) / 2,
        );
      return { value: { type: 'text', text, anchor } };
    }
    case 'If': {
      const condition = ctx.evaluate(args[0]);
      return { value: condition ? ctx.evaluate(args[1]) : ctx.evaluate(args[2]) };
    }
    default:
      fail(`Unknown command “${name}”.`);
  }
}

export function commandMeasurement(
  value: GeoValue,
  settings: Settings,
): { output?: string; description?: string } {
  if (typeof value === 'object' && value.type === 'distance') {
    return { output: formatMeasure(value.value, settings), description: 'Distance' };
  }
  if (typeof value === 'object' && value.type === 'angle') {
    const degrees = (value.radians * 180) / Math.PI;
    return {
      output: settings.angleUnit === 'degrees'
        ? `${formatMeasure(degrees, settings)}°`
        : `${formatMeasure(value.radians, settings)} rad`,
      description: 'Angle',
    };
  }
  if (typeof value === 'object' && value.type === 'area') {
    return { output: formatMeasure(value.value, settings), description: 'Area' };
  }
  return {};
}

function formatMeasure(value: number, settings: Settings): string {
  const digits = Math.max(0, Math.min(6, settings.rounding));
  if (!Number.isFinite(value)) return 'undefined';
  return Number(value.toFixed(digits)).toString();
}
