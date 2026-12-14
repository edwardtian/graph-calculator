import type { ObjectKind } from './types';

export interface CommandInfo {
  name: string;
  minArgs: number;
  maxArgs: number;
  returns: ObjectKind | ((argCount: number) => ObjectKind);
  category: 'Construct' | 'Measure' | 'Transform' | 'Analyze' | 'Utility';
  description: string;
  example: string;
}

const table: CommandInfo[] = [
  {
    name: 'Point',
    minArgs: 2,
    maxArgs: 2,
    returns: 'point',
    category: 'Construct',
    description: 'Point at the given x and y coordinates.',
    example: 'Point(1, 2)',
  },
  {
    name: 'Line',
    minArgs: 2,
    maxArgs: 2,
    returns: 'line',
    category: 'Construct',
    description: 'Infinite line through two points.',
    example: 'Line(A, B)',
  },
  {
    name: 'Segment',
    minArgs: 2,
    maxArgs: 2,
    returns: 'segment',
    category: 'Construct',
    description: 'Segment between two points.',
    example: 'Segment(A, B)',
  },
  {
    name: 'Ray',
    minArgs: 2,
    maxArgs: 2,
    returns: 'ray',
    category: 'Construct',
    description: 'Ray starting at the first point and passing through the second.',
    example: 'Ray(A, B)',
  },
  {
    name: 'Vector',
    minArgs: 2,
    maxArgs: 2,
    returns: 'vector',
    category: 'Construct',
    description: 'Vector from the first point to the second.',
    example: 'Vector(A, B)',
  },
  {
    name: 'Circle',
    minArgs: 2,
    maxArgs: 2,
    returns: 'circle',
    category: 'Construct',
    description: 'Circle with a centre and either a point on the circle or a radius.',
    example: 'Circle(A, B)',
  },
  {
    name: 'Polygon',
    minArgs: 3,
    maxArgs: 30,
    returns: 'polygon',
    category: 'Construct',
    description: 'Polygon through three or more points.',
    example: 'Polygon(A, B, C)',
  },
  {
    name: 'Midpoint',
    minArgs: 1,
    maxArgs: 2,
    returns: 'point',
    category: 'Construct',
    description: 'Midpoint of two points, a segment, or a circle.',
    example: 'Midpoint(A, B)',
  },
  {
    name: 'PerpendicularLine',
    minArgs: 2,
    maxArgs: 2,
    returns: 'line',
    category: 'Construct',
    description: 'Line through a point perpendicular to a line.',
    example: 'PerpendicularLine(A, l)',
  },
  {
    name: 'ParallelLine',
    minArgs: 2,
    maxArgs: 2,
    returns: 'line',
    category: 'Construct',
    description: 'Line through a point parallel to a line.',
    example: 'ParallelLine(A, l)',
  },
  {
    name: 'PerpendicularBisector',
    minArgs: 1,
    maxArgs: 2,
    returns: 'line',
    category: 'Construct',
    description: 'Perpendicular bisector of two points or a segment.',
    example: 'PerpendicularBisector(A, B)',
  },
  {
    name: 'Tangent',
    minArgs: 2,
    maxArgs: 2,
    returns: 'line',
    category: 'Construct',
    description: 'Tangent to a function at an x value or point.',
    example: 'Tangent(f, 1)',
  },
  {
    name: 'Normal',
    minArgs: 2,
    maxArgs: 2,
    returns: 'line',
    category: 'Construct',
    description: 'Normal to a function at an x value or point.',
    example: 'Normal(f, 1)',
  },
  {
    name: 'Distance',
    minArgs: 1,
    maxArgs: 2,
    returns: 'distance',
    category: 'Measure',
    description: 'Distance between two points or the length of a segment.',
    example: 'Distance(A, B)',
  },
  {
    name: 'Angle',
    minArgs: 3,
    maxArgs: 3,
    returns: 'angle',
    category: 'Measure',
    description: 'Angle at the second point, formed by the first and third.',
    example: 'Angle(A, B, C)',
  },
  {
    name: 'Area',
    minArgs: 1,
    maxArgs: 1,
    returns: 'area',
    category: 'Measure',
    description: 'Area of a polygon or circle.',
    example: 'Area(poly1)',
  },
  {
    name: 'Intersect',
    minArgs: 2,
    maxArgs: 3,
    returns: 'point',
    category: 'Construct',
    description: 'Intersection of functions, implicit curves, lines, segments, rays, vectors, or circles.',
    example: 'Intersect(s, f)',
  },
  {
    name: 'Root',
    minArgs: 1,
    maxArgs: 2,
    returns: 'point',
    category: 'Analyze',
    description: 'A root of a function, optionally the n-th root in the current view.',
    example: 'Root(f)',
  },
  {
    name: 'Extremum',
    minArgs: 1,
    maxArgs: 2,
    returns: 'point',
    category: 'Analyze',
    description: 'A local extremum of a function in the current view.',
    example: 'Extremum(f)',
  },
  {
    name: 'Derivative',
    minArgs: 1,
    maxArgs: 2,
    returns: 'function',
    category: 'Analyze',
    description: 'Derivative of a function (numerically evaluated).',
    example: 'Derivative(f)',
  },
  {
    name: 'Integral',
    minArgs: 1,
    maxArgs: 3,
    returns: (n) => (n >= 3 ? 'number' : 'function'),
    category: 'Analyze',
    description: 'Definite integral (with bounds) or an antiderivative function.',
    example: 'Integral(f, 0, 2)',
  },
  {
    name: 'FitLine',
    minArgs: 2,
    maxArgs: 30,
    returns: 'line',
    category: 'Analyze',
    description: 'Least-squares line through a list of points.',
    example: 'FitLine(A, B, C)',
  },
  {
    name: 'Text',
    minArgs: 1,
    maxArgs: 1,
    returns: 'text',
    category: 'Utility',
    description: 'Text annotation on the graphics view.',
    example: 'Text("Hello")',
  },
  {
    name: 'If',
    minArgs: 3,
    maxArgs: 3,
    returns: 'number',
    category: 'Utility',
    description: 'Conditional value: If(condition, then, else).',
    example: 'If(x > 0, 1, -1)',
  },
];

export const COMMAND_DEFS: Record<string, CommandInfo> = Object.fromEntries(
  table.map((cmd) => [cmd.name.toLowerCase(), cmd]),
);

export const COMMAND_NAMES = table.map((cmd) => cmd.name);

export function lookupCommand(name: string): CommandInfo | undefined {
  return COMMAND_DEFS[name.toLowerCase()];
}

export function commandReturnKind(name: string, argCount: number): ObjectKind {
  const info = lookupCommand(name);
  if (!info) return 'number';
  return typeof info.returns === 'function' ? info.returns(argCount) : info.returns;
}
