import type { ObjectKind } from './types';

export const KIND_LABEL: Record<ObjectKind, string> = {
  function: 'Function',
  implicit: 'Implicit curve',
  inequality: 'Inequality',
  number: 'Number',
  point: 'Point',
  line: 'Line',
  segment: 'Segment',
  ray: 'Ray',
  vector: 'Vector',
  circle: 'Circle',
  polygon: 'Polygon',
  angle: 'Angle',
  distance: 'Distance',
  area: 'Area',
  text: 'Text',
  list: 'List',
};

export const GROUP_ORDER = [
  'Functions',
  'Points',
  'Lines & Segments',
  'Circles & Conics',
  'Polygons',
  'Numbers & Sliders',
  'Measurements',
  'Text',
  'Other',
] as const;

export type ObjectGroup = (typeof GROUP_ORDER)[number];

export function groupForKind(kind: ObjectKind): ObjectGroup {
  switch (kind) {
    case 'function':
      return 'Functions';
    case 'point':
      return 'Points';
    case 'line':
    case 'segment':
    case 'ray':
    case 'vector':
      return 'Lines & Segments';
    case 'circle':
    case 'implicit':
    case 'inequality':
      return 'Circles & Conics';
    case 'polygon':
      return 'Polygons';
    case 'number':
      return 'Numbers & Sliders';
    case 'angle':
    case 'distance':
    case 'area':
      return 'Measurements';
    case 'text':
      return 'Text';
    default:
      return 'Other';
  }
}

export function describeDraftKind(kind: ObjectKind): string {
  switch (kind) {
    case 'function':
      return 'plots as a function';
    case 'implicit':
      return 'plots as an implicit curve';
    case 'inequality':
      return 'shades an inequality region';
    case 'number':
      return 'creates a number or slider';
    case 'point':
      return 'creates a point';
    case 'line':
      return 'creates a line';
    case 'segment':
      return 'creates a segment';
    case 'ray':
      return 'creates a ray';
    case 'vector':
      return 'creates a vector';
    case 'circle':
      return 'creates a circle';
    case 'polygon':
      return 'creates a polygon';
    case 'angle':
      return 'measures an angle';
    case 'distance':
      return 'measures a distance';
    case 'area':
      return 'measures an area';
    case 'text':
      return 'adds text';
    default:
      return `creates a ${KIND_LABEL[kind].toLowerCase()}`;
  }
}
