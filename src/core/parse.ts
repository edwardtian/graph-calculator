import type { Comparator, MathObject, ObjectDraft, ObjectKind, ParseResult } from './types';
import {
  collectSymbols,
  findTopLevelComparison,
  hasBalancedBrackets,
  insertImplicitMultiplication,
  isQuotedString,
  isSimpleLabel,
  normalizeInput,
  splitLabelPrefix,
  splitTopLevel,
  stripOuterParens,
  unquote,
  validateExpression,
} from './normalize';
import { commandReturnKind, lookupCommand } from './commandSpecs';

const FUNCTION_LABELS = ['f', 'g', 'h', 'k', 'w', 'z'];
const NUMBER_LABELS = ['a', 'b', 'c', 'd', 'm', 'n', 'p', 'q', 'r', 's', 't', 'u', 'v'];
const POINT_LABELS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

function uniqueLabel(base: string, existing: Set<string>): string {
  if (!existing.has(base)) return base;
  let i = 1;
  while (existing.has(`${base}${i}`)) i += 1;
  return `${base}${i}`;
}

export function nextLabel(kind: ObjectKind, existing: Set<string>, preferred?: string): string {
  if (preferred && !existing.has(preferred)) return preferred;
  const pick = (candidates: string[], fallback: string) => {
    for (const candidate of candidates) {
      if (!existing.has(candidate)) return candidate;
    }
    return uniqueLabel(fallback, existing);
  };
  switch (kind) {
    case 'function':
      return pick(FUNCTION_LABELS, 'f');
    case 'point':
      return pick(POINT_LABELS, 'A');
    case 'number':
      return pick(NUMBER_LABELS, 'a');
    case 'line':
      return pick(['l', 'm', 'n', 'p', 'q'], 'l');
    case 'segment':
      return uniqueLabel('s', existing);
    case 'ray':
      return uniqueLabel('r', existing);
    case 'vector':
      return uniqueLabel('v', existing);
    case 'circle':
      return uniqueLabel('c', existing);
    case 'polygon':
      return uniqueLabel('poly', existing);
    case 'implicit':
      return uniqueLabel('eq', existing);
    case 'inequality':
      return uniqueLabel('ineq', existing);
    case 'text':
      return uniqueLabel('text', existing);
    case 'angle':
    case 'distance':
    case 'area':
      return uniqueLabel('m', existing);
    case 'list':
      return uniqueLabel('L', existing);
    default:
      return uniqueLabel('obj', existing);
  }
}

interface CommandParse {
  name: string;
  args: string[];
  canonical: string;
  raw: string;
}

function parseTopLevelCommand(expr: string): CommandParse | null {
  const match = expr.match(/^([A-Za-z][A-Za-z0-9_]*)\s*\(/);
  if (!match) return null;
  const name = match[1];
  const info = lookupCommand(name);
  if (!info) return null;

  // Find the matching close paren; the command must span the whole input.
  let depth = 0;
  let quote: string | null = null;
  let end = -1;
  for (let i = match[0].length - 1; i < expr.length; i += 1) {
    const ch = expr[i];
    if (quote) {
      if (ch === quote && expr[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end !== expr.length - 1) return null;

  const argsRaw = expr.slice(match[0].length, end).trim();
  const args = argsRaw ? splitTopLevel(argsRaw) : [];
  if (args.length < info.minArgs || args.length > info.maxArgs) return null;
  return {
    name: info.name,
    args,
    canonical: `${info.name}(${args.join(', ')})`,
    raw: expr,
  };
}

function commandDeps(args: string[], labels: Set<string>, userFunctions: Set<string>): string[] {
  const deps = new Set<string>();
  for (const arg of args) {
    const trimmed = arg.trim();
    if (isSimpleLabel(trimmed) && labels.has(trimmed)) {
      deps.add(trimmed);
      continue;
    }
    for (const symbol of collectSymbols(trimmed, ['x', 'y'], { labels, userFunctions })) {
      deps.add(symbol);
    }
  }
  return [...deps];
}

function isPointPair(expr: string): { x: string; y: string } | null {
  const inner = stripOuterParens(expr);
  if (inner === expr.trim()) return null;
  const parts = splitTopLevel(inner);
  if (parts.length !== 2) return null;
  if (!parts[0] || !parts[1]) return null;
  // Don't mistake `(x+1)(x-1)` for a point; stripOuterParens only removes
  // wrapping parens, so this check is mostly for safety.
  const errX = validateExpression(parts[0]);
  const errY = validateExpression(parts[1]);
  if (errX || errY) return null;
  return { x: parts[0], y: parts[1] };
}

function makeFunctionDraft(
  label: string,
  param: string,
  rhs: string,
  userFunctions: Set<string>,
  labels: Set<string>,
  explicitLabel: boolean,
): ParseResult {
  const expression = insertImplicitMultiplication(rhs, { userFunctions, labels });
  const error = validateExpression(expression, { userFunctions, labels });
  if (error) return { ok: false, error };
  const deps = collectSymbols(expression, [param, label], { userFunctions, labels });
  const definition = `${label}(${param}) = ${rhs}`;
  return {
    ok: true,
    draft: {
      kind: 'function',
      label: explicitLabel ? label : undefined,
      definition,
      expression,
      param,
      deps,
      free: false,
    },
  };
}

function makeNumberDraft(
  label: string | undefined,
  rhs: string,
  userFunctions: Set<string>,
  labels: Set<string>,
  explicitLabel: boolean,
): ParseResult {
  const expression = insertImplicitMultiplication(rhs, { userFunctions, labels });
  const error = validateExpression(expression, { userFunctions, labels });
  if (error) return { ok: false, error };
  const deps = collectSymbols(expression, [], { userFunctions, labels });
  const numeric = Number(expression);
  const free = deps.length === 0 && Number.isFinite(numeric);
  return {
    ok: true,
    draft: {
      kind: 'number',
      label: explicitLabel ? label : undefined,
      definition: label ? `${label} = ${rhs}` : rhs,
      expression,
      deps,
      free,
      slider: free
        ? {
          value: numeric,
          min: numeric < -5 ? Math.floor(numeric) - 5 : -5,
          max: numeric > 5 ? Math.ceil(numeric) + 5 : 5,
          step: 0.1,
          showInGraphics: false,
        }
        : undefined,
    },
  };
}

function makePointDraft(
  label: string | undefined,
  x: string,
  y: string,
  userFunctions: Set<string>,
  labels: Set<string>,
  explicitLabel: boolean,
): ParseResult {
  const ex = insertImplicitMultiplication(x, { userFunctions, labels });
  const ey = insertImplicitMultiplication(y, { userFunctions, labels });
  const error = validateExpression(ex, { userFunctions, labels }) ?? validateExpression(ey, { userFunctions, labels });
  if (error) return { ok: false, error };
  const deps = [...new Set([
    ...collectSymbols(ex, [], { userFunctions, labels }),
    ...collectSymbols(ey, [], { userFunctions, labels }),
  ])].sort();
  return {
    ok: true,
    draft: {
      kind: 'point',
      label: explicitLabel ? label : undefined,
      definition: label ? `${label} = (${x}, ${y})` : `(${x}, ${y})`,
      expression: `(${x}, ${y})`,
      pointExpr: { x: ex, y: ey },
      deps,
      free: deps.length === 0,
    },
  };
}

function makeCommandDraft(
  cmd: CommandParse,
  label: string | undefined,
  explicitLabel: boolean,
  labels: Set<string>,
  userFunctions: Set<string>,
): ParseResult {
  const kind = commandReturnKind(cmd.name, cmd.args.length);
  const deps = commandDeps(cmd.args, labels, userFunctions);
  return {
    ok: true,
    draft: {
      kind,
      label: explicitLabel ? label : undefined,
      definition: explicitLabel && label ? `${label} = ${cmd.canonical}` : cmd.canonical,
      expression: cmd.canonical,
      command: { name: cmd.name, args: cmd.args },
      deps,
      free: false,
    },
  };
}

function makeImplicitDraft(
  left: string,
  right: string,
  comparator: Comparator,
  label: string | undefined,
  explicitLabel: boolean,
  userFunctions: Set<string>,
  labels: Set<string>,
  inequality: boolean,
): ParseResult {
  const leftExpr = insertImplicitMultiplication(left, { userFunctions, labels });
  const rightExpr = insertImplicitMultiplication(right, { userFunctions, labels });
  const error = validateExpression(leftExpr, { userFunctions, labels })
    ?? validateExpression(rightExpr, { userFunctions, labels });
  if (error) return { ok: false, error };

  const deps = [...new Set([
    ...collectSymbols(leftExpr, ['x', 'y'], { userFunctions, labels }),
    ...collectSymbols(rightExpr, ['x', 'y'], { userFunctions, labels }),
  ])].sort();

  const expression = inequality
    ? `${leftExpr} - (${rightExpr})`
    : `(${leftExpr}) - (${rightExpr})`;
  const definition = `${explicitLabel && label ? `${label}: ` : ''}${left} ${comparator} ${right}`;

  if (inequality) {
    // Special-case y < f(x) so the renderer can shade efficiently.
    const leftTrim = left.trim();
    const rightSymbols = collectSymbols(rightExpr, ['x', 'y'], { userFunctions, labels });
    if (leftTrim === 'y' && !rightSymbols.includes('y')) {
      return {
        ok: true,
        draft: {
          kind: 'inequality',
          label: explicitLabel ? label : undefined,
          definition,
          expression: rightExpr,
          comparator,
          deps,
          free: false,
          sides: { left: 'y', right: rightExpr, comparator },
        },
      };
    }
    return {
      ok: true,
      draft: {
        kind: 'inequality',
        label: explicitLabel ? label : undefined,
        definition,
        expression,
        comparator,
        deps,
        free: false,
        sides: { left: leftExpr, right: rightExpr, comparator },
      },
    };
  }

  // y = f(x) becomes a function when the right side has no y.
  const rightHasY = collectSymbols(rightExpr, ['x'], { userFunctions, labels }).includes('y');
  if (left.trim() === 'y' && !rightHasY) {
    return makeFunctionDraft(
      label ?? 'f',
      'x',
      right,
      userFunctions,
      labels,
      explicitLabel,
    );
  }

  return {
    ok: true,
    draft: {
      kind: 'implicit',
      label: explicitLabel ? label : undefined,
      definition,
      expression,
      comparator: '=',
      deps,
      free: false,
    },
  };
}

function classifyRhs(
  rhs: string,
  explicitLabel: string | undefined,
  userFunctions: Set<string>,
  labels: Set<string>,
): ParseResult {
  const expr = rhs.trim();
  if (!expr) return { ok: false, error: 'The right side is empty.' };

  const cmd = parseTopLevelCommand(expr);
  if (cmd) return makeCommandDraft(cmd, explicitLabel, Boolean(explicitLabel), labels, userFunctions);

  if (isQuotedString(expr)) {
    return {
      ok: true,
      draft: {
        kind: 'text',
        label: explicitLabel,
        definition: explicitLabel ? `${explicitLabel} = ${expr}` : expr,
        expression: expr,
        deps: [],
        free: true,
      },
    };
  }

  const point = isPointPair(expr);
  if (point) {
    return makePointDraft(explicitLabel, point.x, point.y, userFunctions, labels, Boolean(explicitLabel));
  }

  // A labelled equation, e.g. `l: y = 2x + 1` or `c: x^2 + y^2 = 4`.
  const cmp = findTopLevelComparison(expr);
  if (cmp) {
    const left = expr.slice(0, cmp.index).trim();
    const right = expr.slice(cmp.index + (cmp.comparator === '<=' || cmp.comparator === '>=' ? 2 : 1)).trim();
    return makeImplicitDraft(left, right, cmp.comparator, explicitLabel, Boolean(explicitLabel), userFunctions, labels, cmp.comparator !== '=');
  }

  const symbols = collectSymbols(expr, [], { userFunctions, labels });
  if (symbols.includes('y')) {
    return makeImplicitDraft(expr, '0', '=', explicitLabel, Boolean(explicitLabel), userFunctions, labels, false);
  }
  if (symbols.includes('x')) {
    return makeFunctionDraft(explicitLabel ?? 'f', 'x', expr, userFunctions, labels, Boolean(explicitLabel));
  }
  return makeNumberDraft(explicitLabel, expr, userFunctions, labels, Boolean(explicitLabel));
}

function classifyBare(expr: string, userFunctions: Set<string>, labels: Set<string>): ParseResult {
  const cmd = parseTopLevelCommand(expr);
  if (cmd) return makeCommandDraft(cmd, undefined, false, labels, userFunctions);

  if (isQuotedString(expr)) {
    return {
      ok: true,
      draft: {
        kind: 'text',
        definition: expr,
        expression: expr,
        deps: [],
        free: true,
      },
    };
  }

  const point = isPointPair(expr);
  if (point) return makePointDraft(undefined, point.x, point.y, userFunctions, labels, false);

  const cmp = findTopLevelComparison(expr);
  if (cmp) {
    const left = expr.slice(0, cmp.index).trim();
    const right = expr.slice(cmp.index + (cmp.comparator === '<=' || cmp.comparator === '>=' ? 2 : 1)).trim();
    return makeImplicitDraft(left, right, cmp.comparator, undefined, false, userFunctions, labels, cmp.comparator !== '=');
  }

  const symbols = collectSymbols(expr, [], { userFunctions, labels });
  if (symbols.includes('x') || symbols.includes('y')) {
    if (symbols.includes('y')) {
      return makeImplicitDraft(expr, '0', '=', undefined, false, userFunctions, labels, false);
    }
    return makeFunctionDraft('f', 'x', expr, userFunctions, labels, false);
  }
  return makeNumberDraft(undefined, expr, userFunctions, labels, false);
}

/**
 * Parse a user input line into an object draft.
 *
 * Supports:
 *  - functions `f(x) = ...`, bare `x^2`, `sin(x)`
 *  - points `A = (1, 2)`, `(1, 2)`
 *  - numbers/sliders `a = 2`, `2 + 3`
 *  - implicit equations `x^2 + y^2 = 4`, `c: ...`
 *  - inequalities `y > x^2`, `x^2 + y^2 <= 4`
 *  - commands `Segment(A, B)`, `Root(f)`, ...
 */
export function parseDefinition(input: string, existing: MathObject[] = []): ParseResult {
  const raw = input.trim();
  if (!raw) return { ok: false, error: 'Enter an expression to plot.' };
  if (!hasBalancedBrackets(raw)) return { ok: false, error: 'Brackets are not balanced.' };

  const labels = new Set(existing.map((o) => o.label));
  const userFunctions = new Set(
    existing.filter((o) => o.kind === 'function' || o.command?.name === 'Derivative').map((o) => o.label),
  );

  const prefixed = splitLabelPrefix(raw);
  let explicitLabel = prefixed.label;
  let body = prefixed.rest;
  const normalized = normalizeInput(body);

  // Explicit label prefix followed by a command.
  const cmd = parseTopLevelCommand(normalized);
  if (cmd) {
    return makeCommandDraft(cmd, explicitLabel, Boolean(explicitLabel), labels, userFunctions);
  }

  const cmp = findTopLevelComparison(normalized);
  if (cmp) {
    const left = normalized.slice(0, cmp.index).trim();
    const right = normalized.slice(cmp.index + (cmp.comparator === '<=' || cmp.comparator === '>=' ? 2 : 1)).trim();
    if (!left || !right) return { ok: false, error: 'Both sides of the relation are required.' };

    // Function definition: f(x) = ...
    const fnMatch = left.match(/^([A-Za-z][A-Za-z0-9_]*)\s*\(([A-Za-z][A-Za-z0-9_]*)\)$/);
    if (fnMatch && cmp.comparator === '=') {
      return makeFunctionDraft(fnMatch[1], fnMatch[2], right, userFunctions, labels, true);
    }

    // Simple labelled assignment: a = 2, A = (1, 2), s = Segment(A, B)
    if (isSimpleLabel(left) && left !== 'x' && left !== 'y' && cmp.comparator === '=') {
      explicitLabel = left;
      return classifyRhs(right, explicitLabel, userFunctions, labels);
    }

    return makeImplicitDraft(
      left,
      right,
      cmp.comparator,
      explicitLabel,
      Boolean(explicitLabel),
      userFunctions,
      labels,
      cmp.comparator !== '=',
    );
  }

  // Label prefix with a bare expression, e.g. `c: x^2 + y^2 - 4`.
  if (explicitLabel) {
    return classifyRhs(normalized, explicitLabel, userFunctions, labels);
  }

  return classifyBare(normalized, userFunctions, labels);
}

/** Build the canonical label for a draft. */
export function draftLabel(draft: ObjectDraft, existing: Set<string>): string {
  return nextLabel(draft.kind, existing, draft.label);
}
