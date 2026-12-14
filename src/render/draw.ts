import type {
  MathObject,
  ResolvedObject,
  Settings,
  ToolId,
  Vec2,
  Viewport,
} from '../core/types';
import { clamp, niceStep, sampleFunction, sampleImplicit } from '../core/sampling';
import {
  clipLineToViewport,
  distance,
  polygonCentroid,
} from '../core/geometry';
import { formatNumber } from '../core/format';
import { canvasTheme, type CanvasTheme } from './theme';
import { formatTick, unitsPerPixelX, worldToScreen } from './viewport';
import {
  SLIDER_TRACK_INSET,
  SLIDER_TRACK_Y,
  sliderKnobX,
  sliderRect,
} from './slider';

export interface PreviewState {
  points: Vec2[];
  cursor: Vec2 | null;
  tool: ToolId;
  /** Optional drag rectangle in screen coordinates. */
  selectionRect?: { x: number; y: number; w: number; h: number } | null;
}

export interface DrawArgs {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  objects: MathObject[];
  resolved: Record<string, ResolvedObject>;
  viewport: Viewport;
  settings: Settings;
  theme: 'light' | 'dark';
  selected: string[];
  hovered: string | null;
  preview: PreviewState;
}

const FONT = '12.5px "Inter Variable", Inter, system-ui, sans-serif';
const MATH_FONT = '500 12.5px "Inter Variable", Inter, system-ui, sans-serif';

function rgba(color: string, alpha: number): string {
  if (color.startsWith('#')) {
    const hex = color.slice(1);
    const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (color.startsWith('rgb(')) {
    return color.replace('rgb(', 'rgba(').replace(')', `, ${alpha})`);
  }
  return color;
}

function isSelected(args: DrawArgs, label: string): boolean {
  return args.selected.includes(label);
}

function isHovered(args: DrawArgs, label: string): boolean {
  return args.hovered === label;
}

function drawGrid(ctx: CanvasRenderingContext2D, args: DrawArgs, t: CanvasTheme): void {
  const { viewport: vp, width, height } = args;
  const major = niceStep(unitsPerPixelX(vp, width), 46);
  let minor = major / 5;
  if (minor / unitsPerPixelX(vp, width) < 6) minor = major;
  const xCount = Math.ceil((vp.xMax - vp.xMin) / minor) + 2;
  const yCount = Math.ceil((vp.yMax - vp.yMin) / minor) + 2;
  if (xCount > 900 || yCount > 900) return;

  ctx.save();
  ctx.lineWidth = 1;
  const drawLines = (step: number, color: string, skipMajor: boolean) => {
    ctx.strokeStyle = color;
    ctx.beginPath();
    const startX = Math.ceil(vp.xMin / step) * step;
    for (let x = startX; x <= vp.xMax + 1e-9; x += step) {
      if (skipMajor && Math.abs(x / major - Math.round(x / major)) < 1e-6) continue;
      const sx = Math.round(((x - vp.xMin) / (vp.xMax - vp.xMin)) * width) + 0.5;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, height);
    }
    const startY = Math.ceil(vp.yMin / step) * step;
    for (let y = startY; y <= vp.yMax + 1e-9; y += step) {
      if (skipMajor && Math.abs(y / major - Math.round(y / major)) < 1e-6) continue;
      const sy = Math.round(((vp.yMax - y) / (vp.yMax - vp.yMin)) * height) + 0.5;
      ctx.moveTo(0, sy);
      ctx.lineTo(width, sy);
    }
    ctx.stroke();
  };

  if (args.settings.minorGrid && minor < major) drawLines(minor, t.minorGrid, true);
  drawLines(major, t.majorGrid, false);
  ctx.restore();
}

function drawArrowhead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  color: string,
  size = 7,
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - size * Math.cos(angle - Math.PI / 7), y - size * Math.sin(angle - Math.PI / 7));
  ctx.lineTo(x - size * Math.cos(angle + Math.PI / 7), y - size * Math.sin(angle + Math.PI / 7));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawAxes(ctx: CanvasRenderingContext2D, args: DrawArgs, t: CanvasTheme): void {
  const { viewport: vp, width, height, settings } = args;
  if (!settings.axes) return;
  const major = niceStep(unitsPerPixelX(vp, width), 46);
  const x0 = ((0 - vp.xMin) / (vp.xMax - vp.xMin)) * width;
  const y0 = ((vp.yMax - 0) / (vp.yMax - vp.yMin)) * height;
  const xVisible = x0 >= 0 && x0 <= width;
  const yVisible = y0 >= 0 && y0 <= height;

  ctx.save();
  ctx.strokeStyle = t.axis;
  ctx.lineWidth = 1.35;

  if (yVisible) {
    ctx.beginPath();
    ctx.moveTo(0, Math.round(y0) + 0.5);
    ctx.lineTo(width - 2, Math.round(y0) + 0.5);
    ctx.stroke();
    drawArrowhead(ctx, width - 2, y0, 0, t.axis, 8);
  }
  if (xVisible) {
    ctx.beginPath();
    ctx.moveTo(Math.round(x0) + 0.5, height);
    ctx.lineTo(Math.round(x0) + 0.5, 2);
    ctx.stroke();
    drawArrowhead(ctx, x0, 2, -Math.PI / 2, t.axis, 8);
  }

  if (settings.axisLabels) {
    ctx.font = FONT;
    ctx.fillStyle = t.axisText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const decimals = Math.max(0, Math.ceil(-Math.log10(major)) + (major < 0.1 ? 1 : 0));
    const startX = Math.ceil(vp.xMin / major) * major;
    for (let x = startX; x <= vp.xMax + 1e-9; x += major) {
      if (Math.abs(x) < major * 1e-6) continue;
      const sx = ((x - vp.xMin) / (vp.xMax - vp.xMin)) * width;
      if (sx < 18 || sx > width - 18) continue;
      if (yVisible) {
        const ly = clamp(y0 + 17, 4, height - 16);
        ctx.fillText(formatTick(x, major), sx, ly);
      }
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const startY = Math.ceil(vp.yMin / major) * major;
    for (let y = startY; y <= vp.yMax + 1e-9; y += major) {
      if (Math.abs(y) < major * 1e-6) continue;
      const sy = ((vp.yMax - y) / (vp.yMax - vp.yMin)) * height;
      if (sy < 14 || sy > height - 14) continue;
      if (xVisible) {
        const lx = clamp(x0 - 8, 22, width - 4);
        ctx.fillText(formatTick(y, major), lx, sy);
      }
    }
    if (xVisible && yVisible) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = t.axisMuted;
      ctx.fillText('0', clamp(x0 + 5, 4, width - 12), clamp(y0 + 5, 4, height - 16));
    }
  }
  ctx.restore();
}

function drawLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  t: CanvasTheme,
  color?: string,
  align: CanvasTextAlign = 'left',
): void {
  if (!text) return;
  ctx.save();
  ctx.font = MATH_FONT;
  const paddingX = 4;
  const paddingY = 2;
  const metrics = ctx.measureText(text);
  const w = metrics.width + paddingX * 2;
  const h = 17;
  let left = x;
  if (align === 'center') left = x - w / 2;
  else if (align === 'right') left = x - w;
  const top = y - h / 2;
  ctx.fillStyle = t.labelBg;
  const radius = 4;
  ctx.beginPath();
  ctx.roundRect(left, top, w, h, radius);
  ctx.fill();
  ctx.fillStyle = color ?? t.labelText;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + paddingX, y + 0.5);
  ctx.restore();
}

function drawFunction(
  ctx: CanvasRenderingContext2D,
  obj: MathObject,
  value: { fn: (x: number) => number },
  args: DrawArgs,
  t: CanvasTheme,
): void {
  const paths = sampleFunction(value.fn, args.viewport, args.width, args.height);
  if (paths.length === 0) return;
  const selected = isSelected(args, obj.label);
  const hovered = isHovered(args, obj.label);
  ctx.save();
  ctx.strokeStyle = obj.color;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (selected || hovered) {
    ctx.globalAlpha = 0.18;
    ctx.lineWidth = obj.style.lineWidth + 7;
    for (const path of paths) {
      ctx.beginPath();
      path.points.forEach((p, i) => {
        const s = worldToScreen(p, args.viewport, args.width, args.height);
        if (i === 0) ctx.moveTo(s.x, s.y);
        else ctx.lineTo(s.x, s.y);
      });
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  ctx.lineWidth = obj.style.lineWidth + (selected ? 0.7 : 0);
  if (obj.style.lineStyle === 'dashed') ctx.setLineDash([7, 5]);
  else if (obj.style.lineStyle === 'dotted') ctx.setLineDash([2, 4]);
  for (const path of paths) {
    ctx.beginPath();
    path.points.forEach((p, i) => {
      const s = worldToScreen(p, args.viewport, args.width, args.height);
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    });
    ctx.stroke();
  }
  ctx.restore();

  if (obj.labelVisible) {
    const vp = args.viewport;
    let labelX = 0;
    if (labelX < vp.xMin || labelX > vp.xMax) labelX = vp.xMin + (vp.xMax - vp.xMin) * 0.12;
    let labelY = value.fn(labelX);
    if (!Number.isFinite(labelY) || labelY < vp.yMin || labelY > vp.yMax) {
      for (let i = 1; i <= 20; i += 1) {
        const x = vp.xMin + ((vp.xMax - vp.xMin) * i) / 21;
        const y = value.fn(x);
        if (Number.isFinite(y) && y >= vp.yMin && y <= vp.yMax) {
          labelX = x;
          labelY = y;
          break;
        }
      }
    }
    if (Number.isFinite(labelY) && labelY >= vp.yMin && labelY <= vp.yMax) {
      const s = worldToScreen({ x: labelX, y: labelY }, vp, args.width, args.height);
      if (s.x > 8 && s.x < args.width - 20 && s.y > 10 && s.y < args.height - 10) {
        drawLabel(ctx, obj.label, s.x + 6, s.y - 10, t);
      }
    }
  }
}

function drawImplicit(
  ctx: CanvasRenderingContext2D,
  obj: MathObject,
  value: { eval: (x: number, y: number) => number },
  args: DrawArgs,
  t: CanvasTheme,
): void {
  const samples = sampleImplicit(value.eval, args.viewport, args.width, args.height);
  if (samples.segments.length === 0) return;
  const selected = isSelected(args, obj.label);
  const hovered = isHovered(args, obj.label);
  ctx.save();
  ctx.strokeStyle = obj.color;
  ctx.lineWidth = obj.style.lineWidth + (selected ? 0.8 : 0);
  ctx.lineCap = 'round';
  if (selected || hovered) {
    ctx.globalAlpha = 0.18;
    ctx.lineWidth = obj.style.lineWidth + 7;
    ctx.beginPath();
    for (const [a, b] of samples.segments) {
      const sa = worldToScreen(a, args.viewport, args.width, args.height);
      const sb = worldToScreen(b, args.viewport, args.width, args.height);
      ctx.moveTo(sa.x, sa.y);
      ctx.lineTo(sb.x, sb.y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = obj.style.lineWidth + (selected ? 0.8 : 0);
  }
  ctx.beginPath();
  for (const [a, b] of samples.segments) {
    const sa = worldToScreen(a, args.viewport, args.width, args.height);
    const sb = worldToScreen(b, args.viewport, args.width, args.height);
    ctx.moveTo(sa.x, sa.y);
    ctx.lineTo(sb.x, sb.y);
  }
  ctx.stroke();
  ctx.restore();

  if (obj.labelVisible) {
    const mid = samples.segments[Math.floor(samples.segments.length / 2)];
    if (mid) {
      const s = worldToScreen(mid[0], args.viewport, args.width, args.height);
      if (s.x > 10 && s.x < args.width - 20 && s.y > 10 && s.y < args.height - 10) {
        drawLabel(ctx, obj.label, s.x + 8, s.y - 10, t);
      }
    }
  }
}

function drawInequality(
  ctx: CanvasRenderingContext2D,
  obj: MathObject,
  value: { eval: (x: number, y: number) => number },
  args: DrawArgs,
): void {
  const samples = sampleImplicit(value.eval, args.viewport, args.width, args.height, { shade: true });
  ctx.save();
  ctx.fillStyle = rgba(obj.color, 0.11);
  for (const cell of samples.cells) {
    const topLeft = worldToScreen(
      { x: cell.x, y: cell.y + cell.h },
      args.viewport,
      args.width,
      args.height,
    );
    const bottomRight = worldToScreen(
      { x: cell.x + cell.w, y: cell.y },
      args.viewport,
      args.width,
      args.height,
    );
    ctx.fillRect(topLeft.x, topLeft.y, bottomRight.x - topLeft.x + 0.6, bottomRight.y - topLeft.y + 0.6);
  }
  ctx.strokeStyle = rgba(obj.color, 0.72);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (const [a, b] of samples.segments) {
    const sa = worldToScreen(a, args.viewport, args.width, args.height);
    const sb = worldToScreen(b, args.viewport, args.width, args.height);
    ctx.moveTo(sa.x, sa.y);
    ctx.lineTo(sb.x, sb.y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawPoint(
  ctx: CanvasRenderingContext2D,
  obj: MathObject,
  value: { x: number; y: number },
  args: DrawArgs,
  t: CanvasTheme,
): void {
  const s = worldToScreen(value, args.viewport, args.width, args.height);
  if (s.x < -20 || s.x > args.width + 20 || s.y < -20 || s.y > args.height + 20) return;
  const selected = isSelected(args, obj.label);
  const hovered = isHovered(args, obj.label);
  const radius = Math.max(3, obj.style.pointSize);
  ctx.save();
  if (selected || hovered) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, radius + 7, 0, Math.PI * 2);
    ctx.fillStyle = t.selectionSoft;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(s.x, s.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = obj.color;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = args.theme === 'dark' ? '#0f1117' : '#ffffff';
  ctx.stroke();
  if (selected) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, radius + 3.5, 0, Math.PI * 2);
    ctx.strokeStyle = t.selection;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();
  if (obj.labelVisible) {
    drawLabel(ctx, obj.label, s.x + radius + 6, s.y - radius - 6, t);
  }
}

function strokeLine(
  ctx: CanvasRenderingContext2D,
  from: Vec2,
  to: Vec2,
  args: DrawArgs,
  obj: MathObject,
  t: CanvasTheme,
): void {
  const a = worldToScreen(from, args.viewport, args.width, args.height);
  const b = worldToScreen(to, args.viewport, args.width, args.height);
  const selected = isSelected(args, obj.label);
  const hovered = isHovered(args, obj.label);
  ctx.save();
  ctx.lineCap = 'round';
  if (selected || hovered) {
    ctx.strokeStyle = t.selectionSoft;
    ctx.lineWidth = obj.style.lineWidth + 7;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.strokeStyle = obj.color;
  ctx.lineWidth = obj.style.lineWidth;
  if (obj.style.lineStyle === 'dashed') ctx.setLineDash([7, 5]);
  else if (obj.style.lineStyle === 'dotted') ctx.setLineDash([2, 4]);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.restore();
}

function drawLine(
  ctx: CanvasRenderingContext2D,
  obj: MathObject,
  value: { type: 'line'; a: number; b: number; c: number },
  args: DrawArgs,
  t: CanvasTheme,
): void {
  const clipped = clipLineToViewport(value, args.viewport);
  if (!clipped) return;
  strokeLine(ctx, clipped[0], clipped[1], args, obj, t);
  if (obj.labelVisible) {
    const mid = { x: (clipped[0].x + clipped[1].x) / 2, y: (clipped[0].y + clipped[1].y) / 2 };
    const s = worldToScreen(mid, args.viewport, args.width, args.height);
    if (s.x > 10 && s.x < args.width - 20 && s.y > 10 && s.y < args.height - 10) {
      drawLabel(ctx, obj.label, s.x + 6, s.y - 12, t);
    }
  }
}

function drawSegment(
  ctx: CanvasRenderingContext2D,
  obj: MathObject,
  value: { p1: Vec2; p2: Vec2 },
  args: DrawArgs,
  t: CanvasTheme,
): void {
  strokeLine(ctx, value.p1, value.p2, args, obj, t);
  for (const p of [value.p1, value.p2]) {
    const s = worldToScreen(p, args.viewport, args.width, args.height);
    ctx.beginPath();
    ctx.arc(s.x, s.y, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = obj.color;
    ctx.fill();
  }
  if (obj.labelVisible) {
    const mid = { x: (value.p1.x + value.p2.x) / 2, y: (value.p1.y + value.p2.y) / 2 };
    const s = worldToScreen(mid, args.viewport, args.width, args.height);
    if (s.x > 10 && s.x < args.width - 20 && s.y > 10 && s.y < args.height - 10) {
      drawLabel(ctx, obj.label, s.x + 6, s.y - 12, t);
    }
  }
}

function drawRay(
  ctx: CanvasRenderingContext2D,
  obj: MathObject,
  value: { origin: Vec2; through: Vec2 },
  args: DrawArgs,
  t: CanvasTheme,
): void {
  const line = (() => {
    const a = value.origin.y - value.through.y;
    const b = value.through.x - value.origin.x;
    const c = value.origin.x * value.through.y - value.through.x * value.origin.y;
    return { type: 'line' as const, a, b, c };
  })();
  const clipped = clipLineToViewport(line, args.viewport);
  if (!clipped) return;
  const originScreen = worldToScreen(value.origin, args.viewport, args.width, args.height);
  const throughScreen = worldToScreen(value.through, args.viewport, args.width, args.height);
  const candidates = clipped.map((p) => worldToScreen(p, args.viewport, args.width, args.height));
  const dir = { x: throughScreen.x - originScreen.x, y: throughScreen.y - originScreen.y };
  const far = candidates
    .filter((p) => (p.x - originScreen.x) * dir.x + (p.y - originScreen.y) * dir.y >= 0)
    .sort((a, b) => Math.hypot(b.x - originScreen.x, b.y - originScreen.y) - Math.hypot(a.x - originScreen.x, a.y - originScreen.y))[0];
  if (!far) return;
  const a = worldToScreen(value.origin, args.viewport, args.width, args.height);
  ctx.save();
  if (isSelected(args, obj.label) || isHovered(args, obj.label)) {
    ctx.strokeStyle = t.selectionSoft;
    ctx.lineWidth = obj.style.lineWidth + 7;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(far.x, far.y);
    ctx.stroke();
  }
  ctx.strokeStyle = obj.color;
  ctx.lineWidth = obj.style.lineWidth;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(far.x, far.y);
  ctx.stroke();
  const angle = Math.atan2(far.y - a.y, far.x - a.x);
  drawArrowhead(ctx, far.x, far.y, angle, obj.color, 8);
  ctx.restore();
  if (obj.labelVisible) {
    drawLabel(ctx, obj.label, (a.x + far.x) / 2 + 6, (a.y + far.y) / 2 - 12, t);
  }
}

function drawVector(
  ctx: CanvasRenderingContext2D,
  obj: MathObject,
  value: { from: Vec2; to: Vec2 },
  args: DrawArgs,
  t: CanvasTheme,
): void {
  strokeLine(ctx, value.from, value.to, args, obj, t);
  const a = worldToScreen(value.from, args.viewport, args.width, args.height);
  const b = worldToScreen(value.to, args.viewport, args.width, args.height);
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  drawArrowhead(ctx, b.x, b.y, angle, obj.color, 9);
  if (obj.labelVisible) {
    drawLabel(ctx, obj.label, (a.x + b.x) / 2 + 6, (a.y + b.y) / 2 - 12, t);
  }
}

function drawCircle(
  ctx: CanvasRenderingContext2D,
  obj: MathObject,
  value: { center: Vec2; radius: number },
  args: DrawArgs,
  t: CanvasTheme,
): void {
  const center = worldToScreen(value.center, args.viewport, args.width, args.height);
  const edge = worldToScreen(
    { x: value.center.x + value.radius, y: value.center.y },
    args.viewport,
    args.width,
    args.height,
  );
  const r = Math.abs(edge.x - center.x);
  if (r < 0.5) return;
  const selected = isSelected(args, obj.label);
  const hovered = isHovered(args, obj.label);
  ctx.save();
  if (selected || hovered) {
    ctx.beginPath();
    ctx.arc(center.x, center.y, r, 0, Math.PI * 2);
    ctx.strokeStyle = t.selectionSoft;
    ctx.lineWidth = obj.style.lineWidth + 7;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(center.x, center.y, r, 0, Math.PI * 2);
  ctx.strokeStyle = obj.color;
  ctx.lineWidth = obj.style.lineWidth;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(center.x, center.y, 2.6, 0, Math.PI * 2);
  ctx.fillStyle = obj.color;
  ctx.fill();
  ctx.restore();
  if (obj.labelVisible) {
    drawLabel(ctx, obj.label, center.x, center.y - r - 10, t, undefined, 'center');
  }
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  obj: MathObject,
  value: { points: Vec2[] },
  args: DrawArgs,
  t: CanvasTheme,
): void {
  if (value.points.length < 2) return;
  const screens = value.points.map((p) => worldToScreen(p, args.viewport, args.width, args.height));
  const selected = isSelected(args, obj.label);
  ctx.save();
  ctx.beginPath();
  screens.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.fillStyle = rgba(obj.color, obj.style.fillOpacity);
  ctx.fill();
  if (selected) {
    ctx.strokeStyle = t.selectionSoft;
    ctx.lineWidth = obj.style.lineWidth + 7;
    ctx.stroke();
  }
  ctx.strokeStyle = obj.color;
  ctx.lineWidth = obj.style.lineWidth;
  ctx.stroke();
  for (const p of screens) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = obj.color;
    ctx.fill();
  }
  ctx.restore();
  if (obj.labelVisible) {
    const c = polygonCentroid(value.points);
    const s = worldToScreen(c, args.viewport, args.width, args.height);
    drawLabel(ctx, obj.label, s.x, s.y, t, undefined, 'center');
  }
}

function drawAngle(
  ctx: CanvasRenderingContext2D,
  obj: MathObject,
  value: { a: Vec2; vertex: Vec2; c: Vec2; radians: number },
  args: DrawArgs,
  t: CanvasTheme,
): void {
  const vertex = worldToScreen(value.vertex, args.viewport, args.width, args.height);
  const a = worldToScreen(value.a, args.viewport, args.width, args.height);
  const c = worldToScreen(value.c, args.viewport, args.width, args.height);
  const angleA = Math.atan2(a.y - vertex.y, a.x - vertex.x);
  const angleC = Math.atan2(c.y - vertex.y, c.x - vertex.x);
  const radius = Math.min(38, Math.max(18, Math.min(distance(a, vertex), distance(c, vertex)) * 0.4));
  ctx.save();
  ctx.strokeStyle = obj.color;
  ctx.lineWidth = obj.style.lineWidth;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(vertex.x, vertex.y);
  ctx.lineTo(c.x, c.y);
  ctx.stroke();
  ctx.beginPath();
  const delta = ((angleC - angleA + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  ctx.arc(vertex.x, vertex.y, radius, angleA, angleA + delta, delta < 0);
  ctx.stroke();
  ctx.restore();
  const midAngle = angleA + delta / 2;
  const labelX = vertex.x + Math.cos(midAngle) * (radius + 16);
  const labelY = vertex.y + Math.sin(midAngle) * (radius + 16);
  drawLabel(
    ctx,
    `${formatNumber((value.radians * 180) / Math.PI, args.settings)}°`,
    labelX,
    labelY,
    t,
    obj.color,
    'center',
  );
}

function drawDistance(
  ctx: CanvasRenderingContext2D,
  obj: MathObject,
  value: { p1: Vec2; p2: Vec2; value: number },
  args: DrawArgs,
  t: CanvasTheme,
): void {
  const a = worldToScreen(value.p1, args.viewport, args.width, args.height);
  const b = worldToScreen(value.p2, args.viewport, args.width, args.height);
  ctx.save();
  ctx.strokeStyle = rgba(obj.color, 0.8);
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.restore();
  drawLabel(
    ctx,
    formatNumber(value.value, args.settings),
    (a.x + b.x) / 2 + 6,
    (a.y + b.y) / 2 - 12,
    t,
    obj.color,
  );
}

function drawArea(
  ctx: CanvasRenderingContext2D,
  obj: MathObject,
  value: { centroid: Vec2; value: number },
  args: DrawArgs,
  t: CanvasTheme,
): void {
  const s = worldToScreen(value.centroid, args.viewport, args.width, args.height);
  drawLabel(ctx, formatNumber(value.value, args.settings), s.x, s.y, t, obj.color, 'center');
}

function drawText(
  ctx: CanvasRenderingContext2D,
  obj: MathObject,
  value: { text: string; anchor: Vec2 },
  args: DrawArgs,
  t: CanvasTheme,
): void {
  const s = worldToScreen(value.anchor, args.viewport, args.width, args.height);
  ctx.save();
  ctx.font = '500 14px "Inter Variable", Inter, system-ui, sans-serif';
  ctx.fillStyle = obj.color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const lines = value.text.split('\n');
  lines.forEach((line, i) => {
    ctx.fillText(line, s.x, s.y + i * 20);
  });
  ctx.restore();
}

function drawSlider(
  ctx: CanvasRenderingContext2D,
  obj: MathObject,
  args: DrawArgs,
  t: CanvasTheme,
): void {
  const rect = sliderRect(obj, args.viewport, args.width, args.height);
  if (!rect || !obj.slider) return;
  const selected = isSelected(args, obj.label);
  ctx.save();
  ctx.fillStyle = args.theme === 'dark' ? 'rgba(30, 34, 44, 0.92)' : 'rgba(255, 255, 255, 0.94)';
  ctx.strokeStyle = selected ? t.selection : args.theme === 'dark' ? 'rgba(255,255,255,0.14)' : 'rgba(28,28,31,0.12)';
  ctx.lineWidth = selected ? 1.6 : 1;
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 10);
  ctx.fill();
  ctx.stroke();

  ctx.font = MATH_FONT;
  ctx.fillStyle = t.labelText;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`${obj.label} = ${formatNumber(obj.slider.value, args.settings)}`, rect.x + 10, rect.y + 7);

  const trackStart = rect.x + SLIDER_TRACK_INSET;
  const trackEnd = rect.x + rect.w - SLIDER_TRACK_INSET;
  const y = rect.y + SLIDER_TRACK_Y;
  ctx.strokeStyle = args.theme === 'dark' ? 'rgba(255,255,255,0.16)' : 'rgba(28,28,31,0.14)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(trackStart, y);
  ctx.lineTo(trackEnd, y);
  ctx.stroke();
  const knob = sliderKnobX(obj, rect);
  ctx.strokeStyle = obj.color;
  ctx.beginPath();
  ctx.moveTo(trackStart, y);
  ctx.lineTo(knob, y);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(knob, y, 7, 0, Math.PI * 2);
  ctx.fillStyle = obj.color;
  ctx.fill();
  ctx.strokeStyle = args.theme === 'dark' ? '#0f1117' : '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawPreview(ctx: CanvasRenderingContext2D, args: DrawArgs, t: CanvasTheme): void {
  const { preview } = args;
  const { points, cursor, tool } = preview;
  if (preview.selectionRect) {
    const r = preview.selectionRect;
    ctx.save();
    ctx.fillStyle = t.selectionSoft;
    ctx.strokeStyle = t.selection;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.restore();
  }
  if (cursor && (tool === 'point' || tool === 'slider')) {
    const s = worldToScreen(cursor, args.viewport, args.width, args.height);
    ctx.save();
    ctx.strokeStyle = t.toolPreview;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(s.x - 8, s.y);
    ctx.lineTo(s.x + 8, s.y);
    ctx.moveTo(s.x, s.y - 8);
    ctx.lineTo(s.x, s.y + 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(s.x, s.y, 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (points.length === 0) return;
  ctx.save();
  ctx.strokeStyle = t.toolPreview;
  ctx.fillStyle = t.toolPreview;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  for (const p of points) {
    const s = worldToScreen(p, args.viewport, args.width, args.height);
    ctx.beginPath();
    ctx.arc(s.x, s.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = t.labelBg;
    ctx.fill();
    ctx.strokeStyle = t.toolPreview;
    ctx.stroke();
  }
  if (cursor) {
    const s = worldToScreen(cursor, args.viewport, args.width, args.height);
    const last = points[points.length - 1];
    const lastScreen = worldToScreen(last, args.viewport, args.width, args.height);
    if (tool === 'circle') {
      const center = worldToScreen(points[0], args.viewport, args.width, args.height);
      const r = Math.hypot(s.x - center.x, s.y - center.y);
      ctx.beginPath();
      ctx.arc(center.x, center.y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (tool === 'polygon') {
      ctx.beginPath();
      points.forEach((p, i) => {
        const sp = worldToScreen(p, args.viewport, args.width, args.height);
        if (i === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      });
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(lastScreen.x, lastScreen.y);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawScene(args: DrawArgs): void {
  const { ctx, width, height, objects, resolved, settings } = args;
  const t = canvasTheme(args.theme);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = t.background;
  ctx.fillRect(0, 0, width, height);

  drawGrid(ctx, args, t);
  drawAxes(ctx, args, t);

  const visible = objects.filter((obj) => obj.visible && resolved[obj.label] && !resolved[obj.label].error);
  const byKind = (kind: string) => visible.filter((obj) => obj.kind === kind);

  for (const obj of byKind('inequality')) {
    const value = resolved[obj.label].value;
    if (value && typeof value === 'object' && value.type === 'inequality') {
      drawInequality(ctx, obj, value, args);
    }
  }
  for (const obj of byKind('implicit')) {
    const value = resolved[obj.label].value;
    if (value && typeof value === 'object' && value.type === 'implicit') {
      drawImplicit(ctx, obj, value, args, t);
    }
  }
  for (const obj of byKind('polygon')) {
    const value = resolved[obj.label].value;
    if (value && typeof value === 'object' && value.type === 'polygon') {
      drawPolygon(ctx, obj, value, args, t);
    }
  }
  for (const obj of byKind('circle')) {
    const value = resolved[obj.label].value;
    if (value && typeof value === 'object' && value.type === 'circle') {
      drawCircle(ctx, obj, value, args, t);
    }
  }
  for (const obj of byKind('function')) {
    const value = resolved[obj.label].value;
    if (value && typeof value === 'object' && value.type === 'function') {
      drawFunction(ctx, obj, value, args, t);
    }
  }
  for (const obj of byKind('line')) {
    const value = resolved[obj.label].value;
    if (value && typeof value === 'object' && value.type === 'line') {
      drawLine(ctx, obj, value, args, t);
    }
  }
  for (const obj of byKind('segment')) {
    const value = resolved[obj.label].value;
    if (value && typeof value === 'object' && value.type === 'segment') {
      drawSegment(ctx, obj, value, args, t);
    }
  }
  for (const obj of byKind('ray')) {
    const value = resolved[obj.label].value;
    if (value && typeof value === 'object' && value.type === 'ray') {
      drawRay(ctx, obj, value, args, t);
    }
  }
  for (const obj of byKind('vector')) {
    const value = resolved[obj.label].value;
    if (value && typeof value === 'object' && value.type === 'vector') {
      drawVector(ctx, obj, value, args, t);
    }
  }
  for (const obj of byKind('angle')) {
    const value = resolved[obj.label].value;
    if (value && typeof value === 'object' && value.type === 'angle') {
      drawAngle(ctx, obj, value, args, t);
    }
  }
  for (const obj of byKind('distance')) {
    const value = resolved[obj.label].value;
    if (value && typeof value === 'object' && value.type === 'distance') {
      drawDistance(ctx, obj, value, args, t);
    }
  }
  for (const obj of byKind('area')) {
    const value = resolved[obj.label].value;
    if (value && typeof value === 'object' && value.type === 'area') {
      drawArea(ctx, obj, value, args, t);
    }
  }
  for (const obj of byKind('point')) {
    const value = resolved[obj.label].value;
    if (value && typeof value === 'object' && value.type === 'point') {
      drawPoint(ctx, obj, value, args, t);
    }
  }
  for (const obj of byKind('text')) {
    const value = resolved[obj.label].value;
    if (value && typeof value === 'object' && value.type === 'text') {
      drawText(ctx, obj, value, args, t);
    }
  }
  for (const obj of visible.filter((o) => o.kind === 'number' && o.slider?.showInGraphics)) {
    drawSlider(ctx, obj, args, t);
  }

  drawPreview(ctx, args, t);

  if (settings.showCoordinates) {
    // Coordinate readout is drawn by the React overlay, not the canvas.
  }
}
