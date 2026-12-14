import { parse } from 'mathjs';
import type { GeoValue, MathObject, ResolvedObject, Settings } from './types';
import {
  findTopLevelComparison,
  insertImplicitMultiplication,
  isQuotedString,
  unquote,
} from './normalize';

export function escapeLatex(text: string): string {
  return text
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([{}_$%&#^~])/g, '\\$1');
}

export function latexFromExpression(expr: string): string {
  if (!expr.trim()) return '';
  try {
    const prepared = insertImplicitMultiplication(expr);
    const node = parse(prepared);
    return node.toTex({ parenthesis: 'auto', implicit: 'hide' });
  } catch {
    return `\\text{${escapeLatex(expr)}}`;
  }
}

function latexCommand(obj: MathObject): string {
  const command = obj.command;
  if (!command) return escapeLatex(obj.definition);
  const args = command.args.map((arg) => {
    const trimmed = arg.trim();
    if (/^[A-Za-z][A-Za-z0-9_]*$/.test(trimmed)) return `\\mathrm{${escapeLatex(trimmed)}}`;
    if (isQuotedString(trimmed)) return `\\text{${escapeLatex(unquote(trimmed))}}`;
    return latexFromExpression(trimmed);
  });
  return `\\operatorname{${command.name}}\\left(${args.join(',\\; ')}\\right)`;
}

/** Pretty definition used by the algebra panel and style bar. */
export function latexDefinition(obj: MathObject): string {
  const label = `\\mathrm{${escapeLatex(obj.label)}}`;
  if (obj.command && obj.kind !== 'function') {
    return `${label} = ${latexCommand(obj)}`;
  }
  if (obj.kind === 'function') {
    if (obj.command) return `${label}(x) = ${latexCommand(obj)}`;
    const param = obj.param ?? 'x';
    return `${label}(${escapeLatex(param)}) = ${latexFromExpression(obj.expression)}`;
  }
  if (obj.kind === 'number') {
    if (obj.slider && obj.free) {
      return `${label} = ${formatNumber(obj.slider.value, { rounding: 2 } as Settings)}`;
    }
    return `${label} = ${latexFromExpression(obj.expression)}`;
  }
  if (obj.kind === 'point') {
    if (obj.command) return `${label} = ${latexCommand(obj)}`;
    if (obj.pointExpr) {
      return `${label} = \\left(${latexFromExpression(obj.pointExpr.x)},\\; ${latexFromExpression(obj.pointExpr.y)}\\right)`;
    }
    return `${label} = \\left(x,\\; y\\right)`;
  }
  if (obj.kind === 'implicit' || obj.kind === 'inequality') {
    const definition = obj.definition.replace(
      new RegExp(`^\\s*${obj.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:\\s*`),
      '',
    );
    const cmp = findTopLevelComparison(definition);
    if (cmp) {
      const left = definition.slice(0, cmp.index).trim();
      const right = definition
        .slice(cmp.index + (cmp.comparator === '<=' || cmp.comparator === '>=' ? 2 : 1))
        .trim();
      const op = cmp.comparator === '<=' ? '\\le'
        : cmp.comparator === '>=' ? '\\ge'
          : cmp.comparator;
      return `${label}:\\; ${latexFromExpression(left)} ${op} ${latexFromExpression(right)}`;
    }
    return `${label}:\\; ${latexFromExpression(definition)} = 0`;
  }
  if (obj.kind === 'text') {
    if (obj.command) return `${label} = ${latexCommand(obj)}`;
    return `${label} = \\text{${escapeLatex(unquote(obj.expression))}}`;
  }
  if (obj.kind === 'list') {
    return `${label} = \\left\\{${latexFromExpression(obj.expression)}\\right\\}`;
  }
  return `${label} = ${latexCommand(obj)}`;
}

export function formatNumber(value: number, settings: Pick<Settings, 'rounding'>): string {
  if (!Number.isFinite(value)) return Number.isNaN(value) ? 'undefined' : (value > 0 ? '∞' : '−∞');
  if (Math.abs(value) < 1e-12) return '0';
  const decimals = Math.max(0, Math.min(6, settings.rounding));
  const abs = Math.abs(value);
  if (abs >= 1e7 || abs < 1e-5) {
    return value.toExponential(Math.min(4, Math.max(2, decimals))).replace('e+', 'e');
  }
  const fixed = value.toFixed(decimals);
  const trimmed = fixed.includes('.')
    ? fixed.replace(/0+$/, '').replace(/\.$/, '')
    : fixed;
  return trimmed === '-0' ? '0' : trimmed;
}

export function formatPoint(p: { x: number; y: number }, settings: Pick<Settings, 'rounding'>): string {
  return `(${formatNumber(p.x, settings)}, ${formatNumber(p.y, settings)})`;
}

export function formatLine(value: GeoValue, settings: Pick<Settings, 'rounding'>): string {
  if (typeof value !== 'object' || value.type !== 'line') return '';
  const { a, b, c } = value;
  if (Math.abs(b) < 1e-9) return `x = ${formatNumber(-c / a, settings)}`;
  const slope = -a / b;
  const intercept = -c / b;
  if (Math.abs(slope) < 1e-9) return `y = ${formatNumber(intercept, settings)}`;
  return `y = ${formatNumber(slope, settings)}x ${intercept >= 0 ? '+' : '−'} ${formatNumber(Math.abs(intercept), settings)}`;
}

export function formatValue(value: GeoValue | undefined, settings: Pick<Settings, 'rounding'>): string {
  if (value === undefined) return '';
  if (typeof value === 'number') return formatNumber(value, settings);
  switch (value.type) {
    case 'point':
      return formatPoint(value, settings);
    case 'line':
      return formatLine(value, settings);
    case 'segment':
      return `length ${formatNumber(Math.hypot(value.p2.x - value.p1.x, value.p2.y - value.p1.y), settings)}`;
    case 'ray':
      return `ray from ${formatPoint(value.origin, settings)}`;
    case 'vector':
      return `(${formatNumber(value.to.x - value.from.x, settings)}, ${formatNumber(value.to.y - value.from.y, settings)})`;
    case 'circle':
      return `radius ${formatNumber(value.radius, settings)}`;
    case 'polygon':
      return `${value.points.length} vertices`;
    case 'angle': {
      const degrees = (value.radians * 180) / Math.PI;
      return `${formatNumber(degrees, settings)}°`;
    }
    case 'distance':
      return formatNumber(value.value, settings);
    case 'area':
      return formatNumber(value.value, settings);
    case 'function':
      return 'function';
    case 'implicit':
      return 'implicit curve';
    case 'inequality':
      return 'region';
    case 'text':
      return value.text;
    case 'list':
      return `{${value.items.map((n) => formatNumber(n, settings)).join(', ')}}`;
    default:
      return '';
  }
}

export function resolvedOutput(
  obj: MathObject,
  resolved: ResolvedObject,
  settings: Pick<Settings, 'rounding'>,
): string | undefined {
  if (!resolved.value) return undefined;
  if (obj.kind === 'function' || obj.kind === 'implicit' || obj.kind === 'inequality') {
    return undefined;
  }
  if (obj.kind === 'number') return formatNumber(resolved.value as number, settings);
  return formatValue(resolved.value, settings);
}

export function commandLatexForTool(name: string, args: string[]): string {
  return `${name}(${args.join(', ')})`;
}
