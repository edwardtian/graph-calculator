/**
 * Core domain types for GraphCalc.
 *
 * The store keeps only *definitions* (serialisable). Resolved geometry and
 * compiled evaluators live in `ResolvedObject`s produced by the engine.
 */

export type Comparator = '<' | '>' | '<=' | '>=' | '=';

export type ObjectKind =
  | 'function'
  | 'implicit'
  | 'inequality'
  | 'number'
  | 'point'
  | 'line'
  | 'segment'
  | 'ray'
  | 'vector'
  | 'circle'
  | 'polygon'
  | 'angle'
  | 'distance'
  | 'area'
  | 'text'
  | 'list';

export interface Vec2 {
  x: number;
  y: number;
}

export interface PointValue extends Vec2 {
  type: 'point';
}

/** ax + by + c = 0 */
export interface LineValue {
  type: 'line';
  a: number;
  b: number;
  c: number;
}

export interface SegmentValue {
  type: 'segment';
  p1: PointValue;
  p2: PointValue;
}

export interface RayValue {
  type: 'ray';
  origin: PointValue;
  through: PointValue;
}

export interface VectorValue {
  type: 'vector';
  from: PointValue;
  to: PointValue;
}

export interface CircleValue {
  type: 'circle';
  center: PointValue;
  radius: number;
}

export interface PolygonValue {
  type: 'polygon';
  points: PointValue[];
}

export interface FunctionValue {
  type: 'function';
  fn: (x: number) => number;
  expr: string;
  param: string;
  /** Optional pretty expression, e.g. a derivative. */
  latexExpr?: string;
}

export interface ImplicitValue {
  type: 'implicit';
  eval: (x: number, y: number) => number;
  expr: string;
}

export interface InequalityValue {
  type: 'inequality';
  eval: (x: number, y: number) => number;
  comparator: Exclude<Comparator, '='>;
  expr: string;
  /** Present when the inequality is y < f(x) / y > f(x). */
  fn?: (x: number) => number;
}

export interface AngleValue {
  type: 'angle';
  a: PointValue;
  vertex: PointValue;
  c: PointValue;
  radians: number;
}

export interface DistanceValue {
  type: 'distance';
  p1: PointValue;
  p2: PointValue;
  value: number;
}

export interface AreaValue {
  type: 'area';
  value: number;
  centroid: PointValue;
  points?: PointValue[];
  circle?: CircleValue;
}

export interface TextValue {
  type: 'text';
  text: string;
  anchor: PointValue;
}

export interface ListValue {
  type: 'list';
  items: number[];
}

export type GeoValue =
  | number
  | PointValue
  | LineValue
  | SegmentValue
  | RayValue
  | VectorValue
  | CircleValue
  | PolygonValue
  | FunctionValue
  | ImplicitValue
  | InequalityValue
  | AngleValue
  | DistanceValue
  | AreaValue
  | TextValue
  | ListValue;

export interface SliderConfig {
  min: number;
  max: number;
  step: number;
  value: number;
  /** Draw an interactive slider on the graphics canvas. */
  showInGraphics: boolean;
  /** Anchor for the on-canvas slider (world coordinates). */
  anchor?: Vec2;
}

export interface ObjectStyle {
  lineWidth: number;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  pointSize: number;
  fillOpacity: number;
}

export interface CommandSpec {
  name: string;
  args: string[];
}

export interface MathObject {
  id: string;
  label: string;
  kind: ObjectKind;
  /** Canonical, human-facing definition, e.g. `f(x) = a x^2`. */
  definition: string;
  /** Normalised expression used by the engine (RHS or full implicit expr). */
  expression: string;
  param?: string;
  comparator?: Comparator;
  command?: CommandSpec;
  /** Original left/right sides for implicit relations and inequalities. */
  sides?: { left: string; right: string; comparator: Comparator };
  /** Parsed coordinate expressions for points. */
  pointExpr?: { x: string; y: string };
  color: string;
  visible: boolean;
  labelVisible: boolean;
  auxiliary?: boolean;
  style: ObjectStyle;
  slider?: SliderConfig;
  anchor?: Vec2;
  createdAt: number;
  deps: string[];
  free: boolean;
}

export interface ResolvedObject {
  label: string;
  kind: ObjectKind;
  value: GeoValue | undefined;
  error?: string;
  /** Pretty definition, rendered with KaTeX. */
  latex: string;
  /** Pretty evaluated value (if any). */
  output?: string;
  deps: string[];
  /** For measurements / commands: a short human description. */
  description?: string;
}

export type ThemeMode = 'light' | 'dark' | 'system';
export type AngleUnit = 'radians' | 'degrees';
export type AlgebraStyle = 'both' | 'definition' | 'value';
export type SortMode = 'type' | 'construction' | 'dependency';
export type PointCapturing = 'none' | 'grid';

export interface Settings {
  theme: ThemeMode;
  angleUnit: AngleUnit;
  rounding: number;
  grid: boolean;
  minorGrid: boolean;
  axes: boolean;
  axisLabels: boolean;
  showCoordinates: boolean;
  showKeyboard: boolean;
  algebraStyle: AlgebraStyle;
  sortMode: SortMode;
  showAuxiliary: boolean;
  pointCapturing: PointCapturing;
  showSliderInGraphics: boolean;
  animations: boolean;
}

export interface Viewport {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface ParseSuccess {
  ok: true;
  draft: ObjectDraft;
}

export interface ParseFailure {
  ok: false;
  error: string;
}

export type ParseResult = ParseSuccess | ParseFailure;

export interface ObjectDraft {
  kind: ObjectKind;
  /** Explicit label from the input, if any. */
  label?: string;
  definition: string;
  expression: string;
  param?: string;
  comparator?: Comparator;
  command?: CommandSpec;
  deps: string[];
  free: boolean;
  /** Slider config for free numbers. */
  slider?: Partial<SliderConfig>;
  anchor?: Vec2;
  /** Optional parsed coordinate expressions for points. */
  pointExpr?: { x: string; y: string };
  /** For implicit / inequality: left and right expression strings. */
  sides?: { left: string; right: string; comparator: Comparator };
}

export type ToolId =
  | 'move'
  | 'point'
  | 'slider'
  | 'line'
  | 'segment'
  | 'ray'
  | 'vector'
  | 'circle'
  | 'polygon'
  | 'midpoint'
  | 'perpendicular'
  | 'parallel'
  | 'perpendicularBisector'
  | 'intersect'
  | 'roots'
  | 'extremum'
  | 'tangent'
  | 'distance'
  | 'angle'
  | 'area'
  | 'bestFit'
  | 'text'
  | 'select'
  | 'pan'
  | 'delete'
  | 'showLabel'
  | 'showObject';

export interface ToolDefinition {
  id: ToolId;
  label: string;
  category: string;
  hint: string;
  icon: string;
  /** Number of clicks the tool needs, or null for free-form tools. */
  clicks?: number;
}

export interface HistorySnapshot {
  objects: MathObject[];
  selected: string[];
  label: string;
}

export interface ToastMessage {
  id: number;
  message: string;
  kind: 'info' | 'success' | 'error';
}
