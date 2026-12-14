import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  AlignJustify,
  ArrowRight,
  ArrowUpRight,
  BoxSelect,
  ChartScatter,
  Circle,
  CircleDot,
  Compass,
  CornerDownRight,
  Crosshair,
  Dot,
  EyeOff,
  Hand,
  Minus,
  MousePointer2,
  MoveUpRight,
  Pentagon,
  Ruler,
  SlidersHorizontal,
  Spline,
  SplitSquareHorizontal,
  Square,
  Tag,
  Tangent,
  Trash2,
  TrendingUp,
  Triangle,
  Type,
} from 'lucide-react';
import type { ToolId } from '../core/types';

const TOOL_ICONS: Record<ToolId, LucideIcon> = {
  move: MousePointer2,
  point: CircleDot,
  slider: SlidersHorizontal,
  line: MoveUpRight,
  segment: Minus,
  ray: ArrowUpRight,
  vector: ArrowRight,
  circle: Circle,
  polygon: Pentagon,
  midpoint: Dot,
  perpendicular: CornerDownRight,
  parallel: AlignJustify,
  perpendicularBisector: SplitSquareHorizontal,
  intersect: Crosshair,
  roots: Spline,
  extremum: TrendingUp,
  tangent: Tangent,
  distance: Ruler,
  angle: Triangle,
  area: Square,
  bestFit: ChartScatter,
  text: Type,
  select: BoxSelect,
  pan: Hand,
  delete: Trash2,
  showLabel: Tag,
  showObject: EyeOff,
};

export default function ToolIcon({
  tool,
  size = 18,
  strokeWidth = 1.8,
}: {
  tool: ToolId;
  size?: number;
  strokeWidth?: number;
}) {
  const Icon = TOOL_ICONS[tool] ?? Compass;
  return <Icon size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
}

export { Activity };
