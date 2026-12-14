import { describe, expect, it } from 'vitest';
import { normalizeInput, insertImplicitMultiplication } from '../core/normalize';
import { parseDefinition } from '../core/parse';
import { resolveConstruction } from '../core/engine';
import { nextLabel } from '../core/parse';
import { intersectGeoValues } from '../core/commands';
import { formatNumber } from '../core/format';
import { formatTick } from '../render/viewport';
import { findExtrema } from '../core/geometry';
import { analyzeFunction } from '../core/analysis';
import { decodeShareState, encodeShareState } from '../store/persistence';
import type { MathObject, Settings, Viewport } from '../core/types';

const settings: Settings = {
  theme: 'light', angleUnit: 'radians', rounding: 3, grid: true, minorGrid: true,
  axes: true, axisLabels: true, showCoordinates: true, showKeyboard: false,
  algebraStyle: 'both', sortMode: 'type', showAuxiliary: false,
  pointCapturing: 'none', showSliderInGraphics: false, animations: true,
};
const viewport: Viewport = { xMin: -10, xMax: 10, yMin: -6, yMax: 6 };

function make(input: string, existing: MathObject[] = []) {
  const parsed = parseDefinition(input, existing);
  if (!parsed.ok) throw new Error(parsed.error);
  const d = parsed.draft;
  const obj: MathObject = {
    id: d.label ?? 'obj', label: d.label ?? 'f', kind: d.kind,
    definition: d.definition, expression: d.expression, param: d.param,
    comparator: d.comparator, command: d.command, color: '#000',
    visible: true, labelVisible: true, style: { lineWidth: 2, lineStyle: 'solid', pointSize: 5, fillOpacity: 0.15 },
    createdAt: 0, deps: d.deps, free: d.free, slider: d.slider as any, anchor: d.anchor,
    sides: d.sides, pointExpr: d.pointExpr,
  };
  return { obj, draft: d };
}

describe('normalize', () => {
  it('handles implicit multiplication', () => {
    expect(insertImplicitMultiplication('2x')).toBe('2*x');
    expect(insertImplicitMultiplication('x(x+1)')).toBe('x*(x+1)');
    expect(insertImplicitMultiplication('2sin(x)')).toBe('2*sin(x)');
    expect(insertImplicitMultiplication('(x+1)(x-1)')).toBe('(x+1)*(x-1)');
    expect(insertImplicitMultiplication('sin(x)cos(x)')).toBe('sin(x)*cos(x)');
  });
  it('normalizes unicode', () => {
    expect(normalizeInput('x² + π')).toContain('pi');
    expect(normalizeInput('√x')).toBe('sqrt(x)');
    expect(normalizeInput('|x|')).toBe('abs(x)');
  });
});

describe('parser', () => {
  it('parses a function', () => {
    const { draft } = make('f(x) = a x^2');
    expect(draft.kind).toBe('function');
    expect(draft.label).toBe('f');
    expect(draft.deps).toContain('a');
  });
  it('parses a point', () => {
    const { draft } = make('A = (1, 2)');
    expect(draft.kind).toBe('point');
    expect(draft.pointExpr).toEqual({ x: '1', y: '2' });
  });
  it('parses an implicit circle', () => {
    const { draft } = make('x^2 + y^2 = 4');
    expect(draft.kind).toBe('implicit');
  });
  it('parses an inequality', () => {
    const { draft } = make('y > x^2');
    expect(draft.kind).toBe('inequality');
    expect(draft.comparator).toBe('>');
  });
  it('parses a command', () => {
    const { draft } = make('Segment(A, B)');
    expect(draft.kind).toBe('segment');
    expect(draft.command?.name).toBe('Segment');
  });
});

describe('engine', () => {
  it('evaluates a function', () => {
    const { obj } = make('f(x) = x^2');
    const resolved = resolveConstruction([obj], { viewport, settings, lastAnswer: 0 });
    const value = resolved.f.value as any;
    expect(value.fn(3)).toBe(9);
  });
  it('resolves dependencies and points', () => {
    const a = make('a = 2').obj;
    const f = make('f(x) = a x^2', [a]).obj;
    const resolved = resolveConstruction([a, f], { viewport, settings, lastAnswer: 0 });
    expect((resolved.f.value as any).fn(2)).toBe(8);
  });
  it('resolves a segment command', () => {
    const A = make('A = (0, 0)').obj;
    const B = make('B = (2, 0)').obj;
    const s = make('s = Segment(A, B)', [A, B]).obj;
    const resolved = resolveConstruction([A, B, s], { viewport, settings, lastAnswer: 0 });
    expect(resolved.s.value).toMatchObject({ type: 'segment' });
  });
});

describe('formatting', () => {
  it('keeps trailing zeros for integers', () => {
    const s = { rounding: 3 };
    expect(formatNumber(10, s)).toBe('10');
    expect(formatNumber(100, s)).toBe('100');
    expect(formatNumber(0.5, s)).toBe('0.5');
    expect(formatNumber(2.500, s)).toBe('2.5');
  });
  it('formats ticks at integer and decimal steps', () => {
    expect(formatTick(10, 5)).toBe('10');
    expect(formatTick(0.2, 0.2)).toBe('0.2');
    expect(formatTick(-10, 1)).toBe('-10');
  });
});

describe('analysis', () => {
  it('finds the vertex of a parabola', () => {
    const extrema = findExtrema((x) => x * x, -10, 10);
    expect(extrema.length).toBeGreaterThan(0);
    expect(Math.abs(extrema[0].x)).toBeLessThan(1e-4);
    expect(extrema[0].kind).toBe('min');
  });
  it('reports the full range of a parabola without outliers', () => {
    const a = analyzeFunction((x) => x * x, { xMin: -10, xMax: 10, yMin: -10, yMax: 100 });
    expect(a.range?.min).toBeCloseTo(0, 5);
    expect(a.range?.max).toBeCloseTo(100, 5);
    expect(a.roots).toHaveLength(1);
  });
});

describe('commands', () => {
  function resolveAllInputs(inputs: string[]) {
    const objects: MathObject[] = [];
    for (const input of inputs) {
      const parsed = parseDefinition(input, objects);
      if (!parsed.ok) throw new Error(parsed.error);
      const d = parsed.draft;
      const existing = d.label ? objects.find((o) => o.label === d.label) : undefined;
      const obj: MathObject = {
        id: existing?.id ?? `${d.label ?? objects.length}-${objects.length}`,
        label: d.label ?? nextLabel(d.kind, new Set(objects.map((o) => o.label))),
        kind: d.kind,
        definition: d.definition,
        expression: d.expression,
        param: d.param,
        comparator: d.comparator,
        command: d.command,
        sides: d.sides,
        pointExpr: d.pointExpr,
        color: '#000',
        visible: true,
        labelVisible: true,
        style: { lineWidth: 2, lineStyle: 'solid', pointSize: 5, fillOpacity: 0.15 },
        createdAt: objects.length,
        deps: d.deps,
        free: d.free,
        slider: d.slider as any,
        anchor: d.anchor,
      };
      if (existing) objects[objects.findIndex((o) => o.id === existing.id)] = obj;
      else objects.push(obj);
    }
    return resolveConstruction(objects, { viewport, settings, lastAnswer: 0 });
  }

  it('evaluates root, extremum, derivative and integral commands', () => {
    const r = resolveAllInputs([
      'f(x)=x^2-2',
      'Root(f,1)',
      'Extremum(f,1)',
      'Derivative(f)',
      'Integral(f,0,2)',
      'Tangent(f,1)',
    ]);
    const labels = Object.keys(r);
    expect(labels.length).toBe(6);
    expect(r[labels[1]].value).toMatchObject({ type: 'point' });
    expect((r[labels[2]].value as any).y).toBeCloseTo(-2, 4);
    expect((r[labels[3]].value as any).fn(3)).toBeCloseTo(6, 3);
    expect(r[labels[4]].value as number).toBeCloseTo(-4 / 3, 3);
    expect(r[labels[5]].value).toMatchObject({ type: 'line' });
  });

  it('evaluates geometric commands', () => {
    const r = resolveAllInputs([
      'A=(0,0)',
      'B=(4,0)',
      's=Segment(A,B)',
      'm=Midpoint(s)',
      'c=Circle(A,B)',
      'Distance(A,B)',
      'Area(c)',
      'PerpendicularBisector(A,B)',
    ]);
    const values = Object.values(r);
    expect(values[2].value).toMatchObject({ type: 'segment' });
    expect(values[3].value).toMatchObject({ type: 'point', x: 2, y: 0 });
    expect(values[4].value).toMatchObject({ type: 'circle', radius: 4 });
    expect(values[5].value).toMatchObject({ type: 'distance', value: 4 });
    expect((values[6].value as any).value).toBeCloseTo(Math.PI * 16, 4);
    expect(values[7].value).toMatchObject({ type: 'line' });
  });
});


describe('share state', () => {
  it('round-trips a construction through the URL codec', () => {
    const { obj } = make('f(x)=x^2');
    const encoded = encodeShareState({
      version: 1,
      objects: [obj],
      settings: { rounding: 4 },
      viewport,
    });
    const decoded = decodeShareState(encoded);
    expect(decoded?.objects).toHaveLength(1);
    expect(decoded?.objects[0].label).toBe('f');
    expect(decoded?.settings.rounding).toBe(4);
  });
});

describe('intersections with segments and bounded linear objects', () => {
  function resolveScene(inputs: string[]) {
    const parsedObjects: MathObject[] = [];
    for (const input of inputs) {
      const parsed = parseDefinition(input, parsedObjects);
      if (!parsed.ok) throw new Error(parsed.error);
      const d = parsed.draft;
      const existing = d.label ? parsedObjects.find((o) => o.label === d.label) : undefined;
      const obj: MathObject = {
        id: existing?.id ?? `${d.label ?? 'obj'}-${parsedObjects.length}`,
        label: d.label ?? nextLabel(d.kind, new Set(parsedObjects.map((o) => o.label))),
        kind: d.kind,
        definition: d.definition,
        expression: d.expression,
        param: d.param,
        comparator: d.comparator,
        command: d.command,
        sides: d.sides,
        pointExpr: d.pointExpr,
        color: '#000',
        visible: true,
        labelVisible: true,
        style: { lineWidth: 2, lineStyle: 'solid', pointSize: 5, fillOpacity: 0.15 },
        createdAt: parsedObjects.length,
        deps: d.deps,
        free: d.free,
        slider: d.slider as any,
        anchor: d.anchor,
      };
      if (existing) parsedObjects[parsedObjects.findIndex((o) => o.id === existing.id)] = obj;
      else parsedObjects.push(obj);
    }
    return { objects: parsedObjects, resolved: resolveConstruction(parsedObjects, { viewport, settings, lastAnswer: 0 }) };
  }

  it('intersects two segments', () => {
    const { resolved } = resolveScene([
      'A=(0,0)', 'B=(2,2)', 'C=(0,2)', 'D=(2,0)',
      's=Segment(A,B)', 't=Segment(C,D)',
      'P=Intersect(s,t)',
    ]);
    expect(resolved.P.value).toMatchObject({ type: 'point', x: 1, y: 1 });
  });

  it('intersects a segment with a line inside the segment', () => {
    const { resolved } = resolveScene([
      's=Segment((-2,0),(2,0))',
      'l=Line((0,-1),(0,1))',
      'P=Intersect(s,l)',
    ]);
    expect(resolved.P.value).toMatchObject({ type: 'point', x: 0, y: 0 });
  });

  it('does not report a line intersection outside the segment', () => {
    const { resolved } = resolveScene([
      's=Segment((0,0),(1,1))',
      'l=Line((0,2),(2,2))',
      'P=Intersect(s,l)',
    ]);
    expect(resolved.P.error).toMatch(/No intersection/i);
  });

  it('intersects a segment with a circle, respecting the segment bounds', () => {
    const { resolved } = resolveScene([
      's=Segment((-2,0),(2,0))',
      'c=Circle((0,0),1)',
      'P=Intersect(s,c)',
      'Q=Intersect(s,c,2)',
    ]);
    expect(resolved.P.value).toMatchObject({ type: 'point', x: -1, y: 0 });
    expect(resolved.Q.value).toMatchObject({ type: 'point', x: 1, y: 0 });
  });

  it('intersects a segment with a function', () => {
    const { resolved } = resolveScene([
      's=Segment((0,0),(2,4))',
      'f(x)=x^2',
      'P=Intersect(s,f)',
      'Q=Intersect(s,f,2)',
    ]);
    expect(resolved.P.value).toMatchObject({ type: 'point', x: 0, y: 0 });
    expect(resolved.Q.value).toMatchObject({ type: 'point', x: 2, y: 4 });
  });

  it('intersects a vertical segment with a function', () => {
    const { resolved } = resolveScene([
      's=Segment((1,0),(1,2))',
      'f(x)=x',
      'P=Intersect(s,f)',
    ]);
    expect(resolved.P.value).toMatchObject({ type: 'point', x: 1, y: 1 });
  });

  it('intersects a ray with a segment', () => {
    const { resolved } = resolveScene([
      'r=Ray((0,0),(1,0))',
      's=Segment((1,-1),(1,1))',
      'P=Intersect(r,s)',
    ]);
    expect(resolved.P.value).toMatchObject({ type: 'point', x: 1, y: 0 });
  });

  it('intersects a segment with an implicit circle', () => {
    const { resolved } = resolveScene([
      's=Segment((-2,0),(2,0))',
      'cim: x^2+y^2=1',
      'P=Intersect(s,cim)',
      'Q=Intersect(s,cim,2)',
    ]);
    expect(resolved.P.value).toMatchObject({ type: 'point', x: -1, y: 0 });
    expect(resolved.Q.value).toMatchObject({ type: 'point', x: 1, y: 0 });
  });
});

describe('function/circle intersections', () => {
  function scene(inputs: string[]) {
    const objects: MathObject[] = [];
    for (const input of inputs) {
      const parsed = parseDefinition(input, objects);
      if (!parsed.ok) throw new Error(parsed.error);
      const d = parsed.draft;
      const obj: MathObject = {
        id: `${d.label ?? 'o'}-${objects.length}`,
        label: d.label ?? nextLabel(d.kind, new Set(objects.map((o) => o.label))),
        kind: d.kind,
        definition: d.definition,
        expression: d.expression,
        param: d.param,
        comparator: d.comparator,
        command: d.command,
        sides: d.sides,
        pointExpr: d.pointExpr,
        color: '#000',
        visible: true,
        labelVisible: true,
        style: { lineWidth: 2, lineStyle: 'solid', pointSize: 5, fillOpacity: 0.15 },
        createdAt: objects.length,
        deps: d.deps,
        free: d.free,
        slider: d.slider as any,
        anchor: d.anchor,
      };
      objects.push(obj);
    }
    return resolveConstruction(objects, { viewport, settings, lastAnswer: 0 });
  }

  it('intersects a function with a circle', () => {
    const r = scene(['f(x)=x', 'c=Circle((0,0),2)', 'P=Intersect(f,c)', 'Q=Intersect(c,f,2)']);
    const values = Object.keys(r).filter((k) => k === 'P' || k === 'Q').map((k) => r[k].value);
    expect(values[0]).toMatchObject({ type: 'point' });
    expect(values[1]).toMatchObject({ type: 'point' });
    const pts = values as any[];
    expect(pts[0].x).toBeCloseTo(-Math.SQRT2, 4);
    expect(pts[1].x).toBeCloseTo(Math.SQRT2, 4);
  });
});


describe('all intersection points', () => {
  function resolveScene(inputs: string[]) {
    const objects: MathObject[] = [];
    for (const input of inputs) {
      const parsed = parseDefinition(input, objects);
      if (!parsed.ok) throw new Error(parsed.error);
      const d = parsed.draft;
      const obj: MathObject = {
        id: `${d.label ?? 'o'}-${objects.length}`,
        label: d.label ?? nextLabel(d.kind, new Set(objects.map((o) => o.label))),
        kind: d.kind,
        definition: d.definition,
        expression: d.expression,
        param: d.param,
        comparator: d.comparator,
        command: d.command,
        sides: d.sides,
        pointExpr: d.pointExpr,
        color: '#000',
        visible: true,
        labelVisible: true,
        style: { lineWidth: 2, lineStyle: 'solid', pointSize: 5, fillOpacity: 0.15 },
        createdAt: objects.length,
        deps: d.deps,
        free: d.free,
        slider: d.slider as any,
        anchor: d.anchor,
      };
      objects.push(obj);
    }
    return resolveConstruction(objects, { viewport, settings, lastAnswer: 0 });
  }

  it('finds both intersections of two circles', () => {
    const r = resolveScene([
      'c1=Circle((0,0),5)',
      'c2=Circle((6,0),5)',
      'P=Intersect(c1,c2)',
      'Q=Intersect(c1,c2,2)',
    ]);
    const p = r.P.value as any;
    const q = r.Q.value as any;
    expect(p.type).toBe('point');
    expect(q.type).toBe('point');
    expect(p.x).toBeCloseTo(3, 5);
    expect(q.x).toBeCloseTo(3, 5);
    expect([p.y, q.y].sort((a, b) => a - b)).toEqual([-4, 4]);
    // The shared helper (used by the Intersect tool) returns both points.
    const points = intersectGeoValues(r.c1.value!, r.c2.value!, viewport);
    expect(points).toHaveLength(2);
  });

  it('finds both intersections of a circle and a line', () => {
    const r = resolveScene([
      'c=Circle((0,0),5)',
      'l=Line((-6,0),(6,0))',
      'P=Intersect(c,l)',
      'Q=Intersect(c,l,2)',
    ]);
    expect(r.P.value).toMatchObject({ type: 'point', x: -5, y: 0 });
    expect(r.Q.value).toMatchObject({ type: 'point', x: 5, y: 0 });
    const points = intersectGeoValues(r.c.value!, r.l.value!, viewport);
    expect(points).toHaveLength(2);
  });

  it('finds both intersections of a circle and a segment', () => {
    const r = resolveScene([
      'c=Circle((0,0),5)',
      's=Segment((-6,0),(6,0))',
    ]);
    const points = intersectGeoValues(r.c.value!, r.s.value!, viewport);
    expect(points).toHaveLength(2);
    expect(points.map((p) => p.x)).toEqual([-5, 5]);
  });
});
