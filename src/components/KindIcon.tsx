import type { LucideIcon } from 'lucide-react';
import {
  ArrowRight,
  ArrowUpRight,
  Circle,
  CircleDot,
  FunctionSquare,
  List,
  Minus,
  MoveUpRight,
  Pentagon,
  Ruler,
  SlidersHorizontal,
  Square,
  Triangle,
  Type,
  Waves,
} from 'lucide-react';
import type { ObjectKind } from '../core/types';

const ICONS: Record<ObjectKind, LucideIcon> = {
  function: FunctionSquare,
  implicit: Waves,
  inequality: Waves,
  number: SlidersHorizontal,
  point: CircleDot,
  line: MoveUpRight,
  segment: Minus,
  ray: ArrowUpRight,
  vector: ArrowRight,
  circle: Circle,
  polygon: Pentagon,
  angle: Triangle,
  distance: Ruler,
  area: Square,
  text: Type,
  list: List,
};

export default function KindIcon({
  kind,
  size = 14,
  className,
}: {
  kind: ObjectKind;
  size?: number;
  className?: string;
}) {
  const Icon = ICONS[kind] ?? Circle;
  return <Icon size={size} className={className} aria-hidden="true" />;
}
