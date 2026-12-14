import { compile } from 'mathjs';
import type {
  FunctionValue,
  GeoValue,
  MathObject,
  PointValue,
  ResolvedObject,
  Settings,
  Viewport,
} from './types';
import { evaluateCommand, commandMeasurement } from './commands';
import {
  formatNumber,
  formatPoint,
  formatValue,
  latexDefinition,
  resolvedOutput,
} from './format';
import { friendlyMathError } from './normalize';

export interface ResolveOptions {
  viewport: Viewport;
  settings: Settings;
  lastAnswer: number;
}

interface Compiled {
  evaluate: (scope?: Record<string, unknown>) => unknown;
}
const compiledCache = new Map<string, Compiled>();

export function getCompiled(expr: string): Compiled {
  const cached = compiledCache.get(expr);
  if (cached) return cached;
  const compiled = compile(expr) as unknown as Compiled;
  compiledCache.set(expr, compiled);
  return compiled;
}

export function clearCompileCache(): void {
  compiledCache.clear();
}

function toNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value && typeof value === 'object') {
    const v = value as { re?: number; im?: number; valueOf?: () => unknown };
    if (typeof v.re === 'number' && typeof v.im === 'number') {
      return Math.abs(v.im) < 1e-9 ? v.re : NaN;
    }
    if (typeof v.valueOf === 'function') {
      const raw = v.valueOf();
      if (typeof raw === 'number') return raw;
    }
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

function scopeValue(value: GeoValue | undefined): unknown {
  if (value === undefined) return undefined;
  if (typeof value === 'number') return value;
  if (typeof value === 'object') {
    switch (value.type) {
      case 'point':
        return [value.x, value.y];
      case 'function':
        return (x: number) => value.fn(x);
      case 'text':
        return value.text;
      case 'list':
        return value.items;
      default:
        return undefined;
    }
  }
  return undefined;
}

function makeScope(lastAnswer: number): Record<string, unknown> {
  return {
    pi: Math.PI,
    e: Math.E,
    tau: Math.PI * 2,
    Infinity,
    ans: lastAnswer,
    If: (condition: unknown, thenValue: unknown, elseValue: unknown) =>
      (toNumber(condition) ? thenValue : elseValue),
    deg: (x: number) => (x * Math.PI) / 180,
    rad: (x: number) => x,
  };
}

function errorResolved(obj: MathObject, message: string): ResolvedObject {
  return {
    label: obj.label,
    kind: obj.kind,
    value: undefined,
    error: message,
    latex: latexDefinition(obj),
    deps: obj.deps,
  };
}

/**
 * Resolve every object in a construction. Objects are resolved lazily so that
 * dependencies can be declared in any order; cycles are reported instead of
 * hanging the renderer.
 */
export function resolveConstruction(
  objects: MathObject[],
  opts: ResolveOptions,
): Record<string, ResolvedObject> {
  const byLabel = new Map(objects.map((obj) => [obj.label, obj]));
  const resolved: Record<string, ResolvedObject> = {};
  const resolving = new Set<string>();
  const scope = makeScope(opts.lastAnswer);

  const evaluateScalar = (expr: string): number => {
    try {
      const compiled = getCompiled(expr);
      const raw = compiled.evaluate(scope);
      const n = toNumber(raw);
      if (!Number.isFinite(n)) throw new Error('The result is not a real number.');
      return n;
    } catch (error) {
      throw new Error(friendlyMathError(error));
    }
  };

  const build = (obj: MathObject): ResolvedObject => {
    const latex = latexDefinition(obj);

    if (obj.kind === 'number') {
      if (obj.command) {
        const result = evaluateCommand({
          object: obj,
          args: obj.command.args,
          resolveObject: (label) => resolved[label],
          evaluate: evaluateScalar,
          viewport: opts.viewport,
          settings: opts.settings,
        });
        if (typeof result.value !== 'number') {
          throw new Error(`“${obj.command.name}” did not produce a number.`);
        }
        return {
          label: obj.label,
          kind: obj.kind,
          value: result.value,
          latex,
          output: formatNumber(result.value, opts.settings),
          deps: obj.deps,
          description: result.description,
        };
      }
      let value: number;
      if (obj.slider && obj.free) {
        value = obj.slider.value;
      } else {
        value = evaluateScalar(obj.expression);
      }
      const out = formatNumber(value, opts.settings);
      return {
        label: obj.label,
        kind: obj.kind,
        value,
        latex,
        output: out,
        deps: obj.deps,
      };
    }

    if (obj.kind === 'function') {
      if (obj.command) {
        const result = evaluateCommand({
          object: obj,
          args: obj.command.args,
          resolveObject: (label) => resolved[label],
          evaluate: evaluateScalar,
          viewport: opts.viewport,
          settings: opts.settings,
        });
        if (typeof result.value !== 'object' || result.value.type !== 'function') {
          throw new Error(`“${obj.command.name}” did not produce a function.`);
        }
        return {
          label: obj.label,
          kind: obj.kind,
          value: result.value,
          latex,
          output: result.value.latexExpr,
          deps: obj.deps,
          description: result.description,
        };
      }

      const compiled = getCompiled(obj.expression);
      const param = obj.param ?? 'x';
      const local: Record<string, unknown> = { ...scope };
      local[param] = 0;
      const fn = (x: number): number => {
        local[param] = x;
        try {
          return toNumber(compiled.evaluate(local));
        } catch {
          return NaN;
        }
      };
      const value: FunctionValue = {
        type: 'function',
        fn,
        expr: obj.expression,
        param,
      };
      return {
        label: obj.label,
        kind: obj.kind,
        value,
        latex,
        deps: obj.deps,
      };
    }

    if (obj.kind === 'implicit') {
      const compiled = getCompiled(obj.expression);
      const local: Record<string, unknown> = { ...scope };
      local.x = 0;
      local.y = 0;
      const evalXY = (x: number, y: number): number => {
        local.x = x;
        local.y = y;
        try {
          return toNumber(compiled.evaluate(local));
        } catch {
          return NaN;
        }
      };
      return {
        label: obj.label,
        kind: obj.kind,
        value: { type: 'implicit', eval: evalXY, expr: obj.expression },
        latex,
        deps: obj.deps,
      };
    }

    if (obj.kind === 'inequality') {
      const comparator = obj.comparator && obj.comparator !== '=' ? obj.comparator : '>';
      if (obj.sides && obj.sides.left.trim() === 'y') {
        const compiled = getCompiled(obj.expression);
        const local: Record<string, unknown> = { ...scope };
        local.x = 0;
        const fn = (x: number): number => {
          local.x = x;
          try {
            return toNumber(compiled.evaluate(local));
          } catch {
            return NaN;
          }
        };
        const above = comparator === '>' || comparator === '>=';
        const evalXY = (x: number, y: number): number => {
          const f = fn(x);
          return Number.isFinite(f) ? (above ? y - f : f - y) : NaN;
        };
        return {
          label: obj.label,
          kind: obj.kind,
          value: { type: 'inequality', eval: evalXY, comparator, expr: obj.expression, fn },
          latex,
          deps: obj.deps,
        };
      }
      const compiled = getCompiled(obj.expression);
      const local: Record<string, unknown> = { ...scope };
      local.x = 0;
      local.y = 0;
      const evalXY = (x: number, y: number): number => {
        local.x = x;
        local.y = y;
        try {
          const raw = toNumber(compiled.evaluate(local));
          // Normalise so that "inside the region" is always >= 0.
          return comparator === '<' || comparator === '<=' ? -raw : raw;
        } catch {
          return NaN;
        }
      };
      return {
        label: obj.label,
        kind: obj.kind,
        value: { type: 'inequality', eval: evalXY, comparator, expr: obj.expression },
        latex,
        deps: obj.deps,
      };
    }

    if (obj.kind === 'point') {
      if (obj.command) {
        const result = evaluateCommand({
          object: obj,
          args: obj.command.args,
          resolveObject: (label) => resolved[label],
          evaluate: evaluateScalar,
          viewport: opts.viewport,
          settings: opts.settings,
        });
        if (typeof result.value !== 'object' || result.value.type !== 'point') {
          throw new Error(`“${obj.command.name}” did not produce a point.`);
        }
        return {
          label: obj.label,
          kind: obj.kind,
          value: result.value,
          latex,
          output: formatPoint(result.value, opts.settings),
          deps: obj.deps,
          description: result.description,
        };
      }
      if (!obj.pointExpr) throw new Error('Point coordinates are missing.');
      const x = evaluateScalar(obj.pointExpr.x);
      const y = evaluateScalar(obj.pointExpr.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Point coordinates must be real numbers.');
      const value: PointValue = { type: 'point', x, y };
      return {
        label: obj.label,
        kind: obj.kind,
        value,
        latex,
        output: formatPoint(value, opts.settings),
        deps: obj.deps,
      };
    }

    if (obj.kind === 'text') {
      if (obj.command) {
        const result = evaluateCommand({
          object: obj,
          args: obj.command.args,
          resolveObject: (label) => resolved[label],
          evaluate: evaluateScalar,
          viewport: opts.viewport,
          settings: opts.settings,
        });
        if (typeof result.value !== 'object' || result.value.type !== 'text') {
          throw new Error(`“${obj.command.name}” did not produce text.`);
        }
        return {
          label: obj.label,
          kind: obj.kind,
          value: result.value,
          latex,
          output: result.value.text,
          deps: obj.deps,
        };
      }
      const text = obj.expression.replace(/^['"]|['"]$/g, '');
      const anchor = obj.anchor ?? {
        x: (opts.viewport.xMin + opts.viewport.xMax) / 2,
        y: (opts.viewport.yMin + opts.viewport.yMax) / 2,
      };
      return {
        label: obj.label,
        kind: obj.kind,
        value: { type: 'text', text, anchor: { type: 'point', ...anchor } },
        latex,
        output: text,
        deps: obj.deps,
      };
    }

    if (obj.kind === 'list') {
      const items = obj.expression
        .replace(/^\{|\}$/g, '')
        .split(',')
        .map((part) => evaluateScalar(part.trim()))
        .filter((n) => Number.isFinite(n));
      return {
        label: obj.label,
        kind: obj.kind,
        value: { type: 'list', items },
        latex,
        output: `{${items.map((n) => formatNumber(n, opts.settings)).join(', ')}}`,
        deps: obj.deps,
      };
    }

    if (!obj.command) {
      throw new Error(`No construction recipe for this ${obj.kind}.`);
    }

    const result = evaluateCommand({
      object: obj,
      args: obj.command.args,
      resolveObject: (label) => resolved[label],
      evaluate: evaluateScalar,
      viewport: opts.viewport,
      settings: opts.settings,
    });
    const measurement = commandMeasurement(result.value, opts.settings);
    const output = measurement.output ?? resolvedOutput(
      obj,
      { label: obj.label, kind: obj.kind, value: result.value, latex, deps: obj.deps },
      opts.settings,
    ) ?? formatValue(result.value, opts.settings);
    return {
      label: obj.label,
      kind: obj.kind,
      value: result.value,
      latex,
      output,
      deps: obj.deps,
      description: result.description ?? measurement.description,
    };
  };

  const resolveLabel = (label: string): ResolvedObject => {
    if (resolved[label]) return resolved[label];
    const obj = byLabel.get(label);
    if (!obj) {
      throw new Error(`“${label}” is not defined.`);
    }
    if (resolving.has(label)) {
      throw new Error(`Circular dependency involving “${label}”.`);
    }
    resolving.add(label);
    try {
      for (const dep of obj.deps) {
        if (byLabel.has(dep)) {
          const depResolved = resolveLabel(dep);
          if (depResolved.error) {
            throw new Error(`Depends on ${dep}: ${depResolved.error}`);
          }
        }
      }
      const result = build(obj);
      resolved[label] = result;
      if (!result.error) {
        const scopeVal = scopeValue(result.value);
        if (scopeVal !== undefined) scope[label] = scopeVal;
      }
      return result;
    } catch (error) {
      const result = errorResolved(obj, friendlyMathError(error));
      resolved[label] = result;
      return result;
    } finally {
      resolving.delete(label);
    }
  };

  for (const obj of objects) {
    resolveLabel(obj.label);
  }

  return resolved;
}

/** Find a function value by label (helper for UI panels). */
export function functionValueOf(
  resolved: Record<string, ResolvedObject>,
  label: string,
): FunctionValue | undefined {
  const value = resolved[label]?.value;
  if (value && typeof value === 'object' && value.type === 'function') return value;
  return undefined;
}
