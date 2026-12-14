import { parse } from 'mathjs';

/** Functions understood by mathjs / GraphCalc. Used for implicit multiplication. */
export const KNOWN_FUNCTIONS = new Set([
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc',
  'asin', 'acos', 'atan', 'atan2', 'acot', 'asec', 'acsc',
  'sinh', 'cosh', 'tanh', 'coth', 'sech', 'csch',
  'asinh', 'acosh', 'atanh',
  'sqrt', 'cbrt', 'nthRoot', 'abs', 'sign', 'exp', 'log', 'log10', 'log2', 'ln',
  'floor', 'ceil', 'round', 'fix', 'min', 'max', 'mod', 'gcd', 'lcm',
  'factorial', 'gamma', 'erf', 'random', 'randomInt', 'hypot',
  're', 'im', 'arg', 'conj', 'complex', 'pow', 'nthroot',
  'det', 'inv', 'transpose', 'cross', 'dot', 'norm',
  'mean', 'median', 'std', 'variance', 'sum', 'prod', 'cumsum',
  'combinations', 'permutations', 'binomial',
  'If', 'if', 'clamp', 'deg', 'rad', 'sinc',
]);

export const CONSTANT_NAMES = new Set([
  'pi', 'PI', 'e', 'E', 'tau', 'Infinity', 'infinity', 'NaN', 'i', 'true', 'false',
]);

/** Labels we never auto-assign. */
export const RESERVED_LABELS = new Set([
  'x', 'y', 'z', 'pi', 'e', 'i', 'tau', 'ans', 'Infinity',
  ...KNOWN_FUNCTIONS,
]);

const SUPERSCRIPTS: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  '⁻': '-', '⁺': '+',
};

const VULGAR_FRACTIONS: Record<string, string> = {
  '½': '(1/2)', '⅓': '(1/3)', '⅔': '(2/3)', '¼': '(1/4)', '¾': '(3/4)',
  '⅕': '(1/5)', '⅖': '(2/5)', '⅗': '(3/5)', '⅘': '(4/5)', '⅙': '(1/6)',
  '⅚': '(5/6)', '⅛': '(1/8)', '⅜': '(3/8)', '⅝': '(5/8)', '⅞': '(7/8)',
};

function convertSuperscripts(input: string): string {
  return input.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, (match) => {
    const chars = [...match].map((c) => SUPERSCRIPTS[c] ?? c).join('');
    return `^(${chars})`;
  });
}

function convertAbsoluteValues(input: string): string {
  const count = [...input].filter((c) => c === '|').length;
  if (count === 0 || count % 2 !== 0) return input;
  let out = '';
  let open = false;
  for (const ch of input) {
    if (ch === '|') {
      out += open ? ')' : 'abs(';
      open = !open;
    } else {
      out += ch;
    }
  }
  return out;
}

function convertRoots(input: string): string {
  let out = input;
  // √(...) including one level of nesting is handled by repeating.
  for (let i = 0; i < 3; i += 1) {
    const next = out
      .replace(/√\s*\(([^()]*)\)/g, 'sqrt($1)')
      .replace(/∛\s*\(([^()]*)\)/g, 'cbrt($1)');
    if (next === out) break;
    out = next;
  }
  out = out
    .replace(/√\s*([0-9]+(?:\.[0-9]+)?|[A-Za-z])/g, 'sqrt($1)')
    .replace(/∛\s*([0-9]+(?:\.[0-9]+)?|[A-Za-z])/g, 'cbrt($1)')
    .replace(/√/g, 'sqrt')
    .replace(/∛/g, 'cbrt');
  return out;
}

/**
 * Normalise the many ways a student can type maths into something mathjs
 * accepts. This intentionally stays conservative: display strings are kept
 * separately, so we can be lossy here.
 */
export function normalizeInput(raw: string): string {
  let s = raw.trim();
  if (!s) return '';

  s = s
    .replace(/[−–—]/g, '-')
    .replace(/[×·∙⋅]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[≤]/g, '<=')
    .replace(/[≥]/g, '>=')
    .replace(/[≠]/g, '!=')
    .replace(/[，]/g, ',')
    .replace(/[（]/g, '(')
    .replace(/[）]/g, ')')
    .replace(/[［]/g, '[')
    .replace(/[］]/g, ']')
    .replace(/[｛]/g, '{')
    .replace(/[｝]/g, '}')
    .replace(/π/g, 'pi')
    .replace(/τ/g, 'tau')
    .replace(/∞/g, 'Infinity')
    .replace(/⁻¹/g, '^(-1)')
    .replace(/\*\*/g, '^')
    .replace(/[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]/g, (m) => VULGAR_FRACTIONS[m] ?? m);

  s = convertRoots(s);
  s = convertSuperscripts(s);
  s = convertAbsoluteValues(s);

  // Degree symbol -> radians (mathjs works in radians).
  s = s.replace(/(\d+(?:\.\d+)?)\s*°/g, '($1*pi/180)');
  s = s.replace(/°/g, '*(pi/180)');

  // Percentages: 50% -> 50/100.
  s = s.replace(/(\d+(?:\.\d+)?)\s*%/g, '($1/100)');

  // Normalise whitespace but keep a single space between tokens.
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

interface Token {
  type: 'number' | 'ident' | 'op' | 'space';
  value: string;
}

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  const re = /\s+|(\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|([A-Za-z_][A-Za-z0-9_]*)|([()+\-*/^,!=<>%|{}\[\]])|(.)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(expr))) {
    if (match[0].trim() === '') {
      tokens.push({ type: 'space', value: match[0] });
    } else if (match[1] !== undefined) {
      tokens.push({ type: 'number', value: match[1] });
    } else if (match[2] !== undefined) {
      tokens.push({ type: 'ident', value: match[2] });
    } else {
      tokens.push({ type: 'op', value: match[0] });
    }
  }
  return tokens;
}

function isValueToken(t: Token): boolean {
  return t.type === 'number' || t.type === 'ident' || (t.type === 'op' && t.value === ')');
}

function isCallable(name: string, userFunctions: Set<string>): boolean {
  return KNOWN_FUNCTIONS.has(name) || userFunctions.has(name);
}

/**
 * Add explicit multiplication where mathjs would otherwise misparse (notably
 * `x(x+1)` and `xy`). mathjs already handles `2x`, `(x+1)(x-1)` and `2sin(x)`.
 */
export function insertImplicitMultiplication(
  expr: string,
  opts: { userFunctions?: Set<string>; labels?: Set<string> } = {},
): string {
  const userFunctions = opts.userFunctions ?? new Set<string>();
  const labels = opts.labels ?? new Set<string>();
  const tokens = tokenize(expr).filter((t) => t.type !== 'space');
  const out: string[] = [];

  // We track the previous *input* token explicitly; looking at output strings is
  // error-prone because one token can expand to several output strings.
  let prev: Token | undefined;

  const push = (s: string) => out.push(s);

  for (const token of tokens) {
    let value = token.value;

    // `xy` / `xx` -> x*y, unless the user has an object with that name.
    if (
      token.type === 'ident'
      && /^[xy]{2,}$/.test(value)
      && !labels.has(value)
      && !userFunctions.has(value)
    ) {
      value = [...value].join('*');
    }

    if (prev) {
      const prevIsValue = isValueToken(prev);
      const currStartsValue =
        token.type === 'number'
        || token.type === 'ident'
        || (token.type === 'op' && token.value === '(');

      const prevEndsValue =
        prev.type === 'number'
        || prev.type === 'ident'
        || (prev.type === 'op' && prev.value === ')');

      if (prevEndsValue && currStartsValue) {
        // `sin(` is a call, not a product.
        if (token.type === 'op' && token.value === '(' && prev.type === 'ident') {
          if (!isCallable(prev.value, userFunctions)) push('*');
        } else if (prev.type === 'op' && prev.value === ')') {
          push('*');
        } else if (prev.type === 'ident' && token.type === 'ident') {
          // `sin x` is ambiguous; leave it to mathjs (which multiplies).
          push('*');
        } else if (prev.type === 'number' && token.type === 'ident') {
          // mathjs handles this, but explicit is clearer.
          push('*');
        } else if (prev.type === 'number' && token.type === 'op' && token.value === '(') {
          push('*');
        } else if (prev.type === 'number' && token.type === 'number') {
          push('*');
        } else if (prev.type === 'ident' && token.type === 'number') {
          // `x2` tokenises as one ident, so this only happens for `x 2`.
          push('*');
        }
      } else if (prevIsValue && token.type === 'op' && token.value === '(') {
        push('*');
      }
    }

    push(value);
    prev = { ...token, value };
  }

  return out.join('').replace(/\s+/g, ' ').trim();
}

/** Find the first comparison operator at the top nesting level. */
export function findTopLevelComparison(
  s: string,
): { index: number; comparator: '<' | '>' | '<=' | '>=' | '=' } | null {
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (quote) {
      if (ch === quote && s[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') depth -= 1;
    if (depth !== 0) continue;

    if (ch === '<' && s[i + 1] === '=') return { index: i, comparator: '<=' };
    if (ch === '>' && s[i + 1] === '=') return { index: i, comparator: '>=' };
    if (ch === '<') return { index: i, comparator: '<' };
    if (ch === '>') return { index: i, comparator: '>' };
    if (ch === '=') {
      if (s[i + 1] === '=') continue;
      if (s[i - 1] === '<' || s[i - 1] === '>' || s[i - 1] === '!' || s[i - 1] === '=') continue;
      return { index: i, comparator: '=' };
    }
  }
  return null;
}

/** Split at top-level commas. */
export function splitTopLevel(s: string, separator = ','): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (quote) {
      if (ch === quote && s[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') depth -= 1;
    else if (ch === separator && depth === 0) {
      parts.push(s.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(s.slice(start).trim());
  return parts;
}

export function stripOuterParens(s: string): string {
  let out = s.trim();
  while (out.startsWith('(') && out.endsWith(')')) {
    let depth = 0;
    let wraps = true;
    for (let i = 0; i < out.length; i += 1) {
      if (out[i] === '(') depth += 1;
      else if (out[i] === ')') depth -= 1;
      if (depth === 0 && i < out.length - 1) {
        wraps = false;
        break;
      }
    }
    if (!wraps) break;
    out = out.slice(1, -1).trim();
  }
  return out;
}

/** True when the string is a single identifier (optionally with subscripts). */
export function isSimpleLabel(s: string): boolean {
  return /^[A-Za-z][A-Za-z0-9_]*$/.test(s.trim());
}

export function isQuotedString(s: string): boolean {
  const t = s.trim();
  return t.length >= 2 && ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'")));
}

export function unquote(s: string): string {
  const t = s.trim();
  return isQuotedString(t) ? t.slice(1, -1) : t;
}

/** Collect free symbols from a mathjs expression. */
export function collectSymbols(
  expr: string,
  exclude: Iterable<string> = [],
  opts: { userFunctions?: Set<string>; labels?: Set<string> } = {},
): string[] {
  const excluded = new Set(exclude);
  const userFunctions = opts.userFunctions ?? new Set<string>();
  const labels = opts.labels ?? new Set<string>();
  const prepared = insertImplicitMultiplication(expr, { userFunctions, labels });
  if (!prepared) return [];
  let node;
  try {
    node = parse(prepared);
  } catch {
    return [];
  }
  const symbols = new Set<string>();
  node.traverse((n: any) => {
    if (n.isSymbolNode) {
      const name = n.name as string;
      if (
        !excluded.has(name)
        && !CONSTANT_NAMES.has(name)
        && !KNOWN_FUNCTIONS.has(name)
        && name !== 'ans'
      ) {
        symbols.add(name);
      }
    } else if (n.isFunctionNode) {
      const name = n.fn?.name;
      if (name && !KNOWN_FUNCTIONS.has(name) && !excluded.has(name)) {
        symbols.add(name);
      }
    }
  });
  return [...symbols].sort();
}

export function expressionHasSymbol(expr: string, symbol: string): boolean {
  return collectSymbols(expr).includes(symbol);
}

export function friendlyMathError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const firstLine = raw.split('\n')[0].replace(/^Error:\s*/, '').trim();
  if (/Undefined symbol/i.test(firstLine)) {
    const m = firstLine.match(/Undefined symbol\s+([A-Za-z0-9_]+)/i);
    if (m) return `“${m[1]}” is not defined yet. Try creating a slider or object named ${m[1]}.`;
  }
  if (/Unexpected end of expression/i.test(firstLine)) return 'The expression is incomplete.';
  if (/Parenthesis\) expected/i.test(firstLine)) return 'A closing parenthesis is missing.';
  if (/Value expected/i.test(firstLine)) return 'A value is missing in the expression.';
  if (/Invalid left hand side/i.test(firstLine)) return 'Only simple assignments are supported on the left side.';
  return firstLine || 'Could not parse this expression.';
}

/** Validate a math expression without evaluating it. */
export function validateExpression(
  expr: string,
  opts: { userFunctions?: Set<string>; labels?: Set<string> } = {},
): string | null {
  try {
    const prepared = insertImplicitMultiplication(expr, opts);
    if (!prepared) return 'Expression is empty.';
    parse(prepared);
    return null;
  } catch (error) {
    return friendlyMathError(error);
  }
}

/** Balanced parentheses / brackets / braces (ignores quoted strings). */
export function hasBalancedBrackets(s: string): boolean {
  const stack: string[] = [];
  let quote: string | null = null;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (quote) {
      if (ch === quote && s[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') stack.push(ch);
    else if (ch === ')' || ch === ']' || ch === '}') {
      const expected = ch === ')' ? '(' : ch === ']' ? '[' : '{';
      if (stack.pop() !== expected) return false;
    }
  }
  return stack.length === 0 && quote === null;
}

/** Strip a leading label such as `l:` (but not `:=`). */
export function splitLabelPrefix(s: string): { label?: string; rest: string } {
  const match = s.match(/^([A-Za-z][A-Za-z0-9_]*)\s*:\s*([\s\S]+)$/);
  if (!match || s.includes(':=')) return { rest: s };
  return { label: match[1], rest: match[2].trim() };
}
