import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  LocateFixed,
  Maximize2,
  PanelLeftClose,
  PanelLeftOpen,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { hitTest, objectAnchor } from '../render/hitTest';
import { drawScene, type PreviewState } from '../render/draw';
import { screenToWorld, zoomPercent } from '../render/viewport';
import { sliderRect, sliderValueFromPointer } from '../render/slider';
import { niceStep } from '../core/sampling';
import { findExtrema, findRoots } from '../core/geometry';
import { intersectGeoValues } from '../core/commands';
import { formatNumber } from '../core/format';
import { TOOL_BY_ID } from '../core/tools';
import type { ObjectKind, Vec2 } from '../core/types';
import StyleBar from './StyleBar';
import ToolIcon from './ToolIcon';

type Pending =
  | { kind: 'point'; label: string; world: Vec2 }
  | { kind: 'object'; label: string; objectKind: ObjectKind };

type DragState =
  | { type: 'pan'; lastX: number; lastY: number; moved: boolean }
  | { type: 'point'; id: string; label: string }
  | { type: 'slider'; id: string; label: string }
  | { type: 'select'; startX: number; startY: number; x: number; y: number };

function snapNumber(value: number): number {
  return Number(value.toFixed(6));
}

export default function GraphicsView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const objects = useAppStore((s) => s.objects);
  const resolved = useAppStore((s) => s.resolved);
  const viewport = useAppStore((s) => s.viewport);
  const settings = useAppStore((s) => s.settings);
  const resolvedTheme = useAppStore((s) => s.resolvedTheme);
  const selected = useAppStore((s) => s.selected);
  const activeTool = useAppStore((s) => s.activeTool);
  const panelOpen = useAppStore((s) => s.panelOpen);
  const addInput = useAppStore((s) => s.addInput);
  const updateObject = useAppStore((s) => s.updateObject);
  const removeObject = useAppStore((s) => s.removeObject);
  const setActiveTool = useAppStore((s) => s.setActiveTool);
  const setActivePanel = useAppStore((s) => s.setActivePanel);
  const setPanelOpen = useAppStore((s) => s.setPanelOpen);
  const select = useAppStore((s) => s.select);
  const setSelected = useAppStore((s) => s.setSelected);
  const clearSelection = useAppStore((s) => s.clearSelection);
  const removeSelected = useAppStore((s) => s.removeSelected);
  const setCanvasExport = useAppStore((s) => s.setCanvasExport);
  const syncViewportToCanvas = useAppStore((s) => s.syncViewportToCanvas);
  const zoomAt = useAppStore((s) => s.zoomAt);
  const zoomIn = useAppStore((s) => s.zoomIn);
  const zoomOut = useAppStore((s) => s.zoomOut);
  const resetView = useAppStore((s) => s.resetView);
  const setSliderValue = useAppStore((s) => s.setSliderValue);
  const movePoint = useAppStore((s) => s.movePoint);
  const showToast = useAppStore((s) => s.showToast);

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [pointer, setPointer] = useState<Vec2 | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [cursorWorld, setCursorWorld] = useState<Vec2 | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [selectionRect, setSelectionRect] = useState<PreviewState['selectionRect']>(null);
  const [textDraft, setTextDraft] = useState<{ x: number; y: number; world: Vec2; value: string } | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; label: string } | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ distance: number; midX: number; midY: number } | null>(null);

  const tool = TOOL_BY_ID[activeTool];

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return undefined;
    const update = () => {
      const rect = element.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
      syncViewportToCanvas(width, height);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [syncViewportToCanvas]);

  useEffect(() => {
    setCanvasExport(() => {
      const canvas = canvasRef.current;
      return canvas ? canvas.toDataURL('image/png') : null;
    });
    return () => setCanvasExport(null);
  }, [setCanvasExport]);

  useEffect(() => {
    setPending([]);
    setCursorWorld(null);
  }, [activeTool]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width === 0 || size.height === 0) return undefined;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(size.width * dpr);
    const pixelHeight = Math.round(size.height * dpr);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const preview: PreviewState = {
      points: pending.filter((item): item is Extract<Pending, { kind: 'point' }> => item.kind === 'point').map((item) => item.world),
      cursor: cursorWorld,
      tool: activeTool,
      selectionRect,
    };
    let frame = 0;
    frame = requestAnimationFrame(() => {
      drawScene({
        ctx,
        width: size.width,
        height: size.height,
        objects,
        resolved,
        viewport,
        settings,
        theme: resolvedTheme,
        selected,
        hovered,
        preview,
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [
    size, objects, resolved, viewport, settings, resolvedTheme, selected, hovered,
    activeTool, pending, cursorWorld, selectionRect,
  ]);

  useEffect(() => {
    if (objects.length === 0) return;
    if (pending.length > 0) return;
    if (activeTool === 'move') return;
    // Keep the tool active; the hint bar explains what to do next.
  }, [objects.length, pending.length, activeTool]);

  const eventPoint = (event: React.PointerEvent | React.MouseEvent | React.WheelEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const toWorld = (x: number, y: number) => screenToWorld(x, y, viewport, size.width, size.height);

  const snap = useCallback((world: Vec2): Vec2 => {
    if (settings.pointCapturing !== 'grid') return world;
    const step = niceStep((viewport.xMax - viewport.xMin) / Math.max(1, size.width), 28);
    return {
      x: Math.round(world.x / step) * step,
      y: Math.round(world.y / step) * step,
    };
  }, [settings.pointCapturing, viewport, size.width]);

  const hitAt = useCallback((world: Vec2) => hitTest({
    objects,
    resolved,
    point: world,
    viewport,
    width: size.width,
    height: size.height,
  }), [objects, resolved, viewport, size.width, size.height]);

  const valueType = (label: string | null): string | null => {
    if (!label) return null;
    const value = resolved[label]?.value;
    return value && typeof value === 'object' ? value.type : typeof value;
  };

  const createPointAt = useCallback((world: Vec2): string | null => {
    const p = snap(world);
    const result = addInput(`(${snapNumber(p.x)}, ${snapNumber(p.y)})`);
    if (!result.ok || !result.object) {
      showToast(result.error ?? 'Could not create a point.', 'error');
      return null;
    }
    return result.object.label;
  }, [addInput, showToast, snap]);

  const getOrCreatePoint = useCallback((hit: string | null, world: Vec2): { label: string; world: Vec2 } | null => {
    if (hit) {
      const value = resolved[hit]?.value;
      if (value && typeof value === 'object' && value.type === 'point') {
        return { label: hit, world: { x: value.x, y: value.y } };
      }
    }
    const label = createPointAt(world);
    if (!label) return null;
    const value = resolved[label]?.value;
    if (value && typeof value === 'object' && value.type === 'point') {
      return { label, world: { x: value.x, y: value.y } };
    }
    return { label, world };
  }, [resolved, createPointAt]);

  const addCommand = useCallback((command: string, selectLabel = true) => {
    const result = addInput(command);
    if (!result.ok) {
      showToast(result.error ?? 'Could not create this object.', 'error');
      return null;
    }
    if (selectLabel && result.object) select(result.object.label);
    return result.object ?? null;
  }, [addInput, select, showToast]);

  const finishPolygon = useCallback(() => {
    const points = pending.filter((item): item is Extract<Pending, { kind: 'point' }> => item.kind === 'point');
    if (points.length < 3) {
      showToast('A polygon needs at least three points.', 'error');
      return;
    }
    addCommand(`Polygon(${points.map((p) => p.label).join(', ')})`);
    setPending([]);
  }, [pending, addCommand, showToast]);

  const finishBestFit = useCallback(() => {
    const points = pending.filter((item): item is Extract<Pending, { kind: 'point' }> => item.kind === 'point');
    if (points.length < 2) {
      showToast('Pick at least two points for a line of best fit.', 'error');
      return;
    }
    addCommand(`FitLine(${points.map((p) => p.label).join(', ')})`);
    setPending([]);
  }, [pending, addCommand, showToast]);

  const handleConstructionClick = useCallback((hit: string | null, world: Vec2) => {
    const pushPoint = (point: { label: string; world: Vec2 }) => {
      const next = [...pending, { kind: 'point' as const, ...point }];
      setPending(next);
      return next;
    };

    switch (activeTool) {
      case 'point': {
        const label = createPointAt(world);
        if (label) select(label);
        return;
      }
      case 'slider': {
        const result = addInput('1');
        if (!result.ok || !result.object) {
          showToast(result.error ?? 'Could not create a slider.', 'error');
          return;
        }
        const obj = result.object;
        updateObject(obj.id, {
          anchor: world,
          slider: {
            ...(obj.slider ?? { min: -5, max: 5, step: 0.1, value: 1, showInGraphics: true }),
            anchor: world,
            showInGraphics: true,
          },
        });
        select(obj.label);
        showToast(`Slider ${obj.label} created. Drag it to explore.`, 'success');
        return;
      }
      case 'segment':
      case 'line':
      case 'ray':
      case 'vector':
      case 'circle':
      case 'midpoint':
      case 'perpendicularBisector': {
        const point = getOrCreatePoint(hit, world);
        if (!point) return;
        const next = pushPoint(point);
        if (next.length < 2) return;
        const a = next[0] as Extract<Pending, { kind: 'point' }>;
        const b = next[1] as Extract<Pending, { kind: 'point' }>;
        const command = activeTool === 'segment' ? `Segment(${a.label}, ${b.label})`
          : activeTool === 'line' ? `Line(${a.label}, ${b.label})`
            : activeTool === 'ray' ? `Ray(${a.label}, ${b.label})`
              : activeTool === 'vector' ? `Vector(${a.label}, ${b.label})`
                : activeTool === 'circle' ? `Circle(${a.label}, ${b.label})`
                  : activeTool === 'midpoint' ? `Midpoint(${a.label}, ${b.label})`
                    : `PerpendicularBisector(${a.label}, ${b.label})`;
        addCommand(command);
        setPending([]);
        return;
      }
      case 'angle': {
        const point = getOrCreatePoint(hit, world);
        if (!point) return;
        const next = pushPoint(point);
        if (next.length < 3) return;
        const a = next[0] as Extract<Pending, { kind: 'point' }>;
        const b = next[1] as Extract<Pending, { kind: 'point' }>;
        const c = next[2] as Extract<Pending, { kind: 'point' }>;
        addCommand(`Angle(${a.label}, ${b.label}, ${c.label})`);
        setPending([]);
        return;
      }
      case 'distance': {
        const point = getOrCreatePoint(hit, world);
        if (!point) return;
        const next = pushPoint(point);
        if (next.length < 2) return;
        const a = next[0] as Extract<Pending, { kind: 'point' }>;
        const b = next[1] as Extract<Pending, { kind: 'point' }>;
        addCommand(`Distance(${a.label}, ${b.label})`);
        setPending([]);
        return;
      }
      case 'polygon': {
        const first = pending[0];
        if (pending.length >= 3 && hit && first?.kind === 'point' && hit === first.label) {
          finishPolygon();
          return;
        }
        const point = getOrCreatePoint(hit, world);
        if (point) pushPoint(point);
        return;
      }
      case 'bestFit': {
        const point = getOrCreatePoint(hit, world);
        if (point) pushPoint(point);
        return;
      }
      case 'perpendicular':
      case 'parallel': {
        if (pending.length === 0) {
          const type = valueType(hit);
          if (type === 'line') {
            setPending([{ kind: 'object', label: hit!, objectKind: 'line' }]);
            return;
          }
          const point = getOrCreatePoint(hit, world);
          if (point) setPending([{ kind: 'point', ...point }]);
          return;
        }
        const first = pending[0];
        if (first.kind === 'point') {
          if (valueType(hit) !== 'line') {
            showToast('Now click a line.', 'info');
            return;
          }
          const command = activeTool === 'perpendicular'
            ? `PerpendicularLine(${first.label}, ${hit})`
            : `ParallelLine(${first.label}, ${hit})`;
          addCommand(command);
          setPending([]);
        } else {
          const point = getOrCreatePoint(hit, world);
          if (!point) return;
          const command = activeTool === 'perpendicular'
            ? `PerpendicularLine(${point.label}, ${first.label})`
            : `ParallelLine(${point.label}, ${first.label})`;
          addCommand(command);
          setPending([]);
        }
        return;
      }
      case 'intersect': {
        if (!hit) {
          showToast('Click a function, curve, line, circle, ray, vector, or segment.', 'info');
          return;
        }
        if (pending.length === 0) {
          setPending([{ kind: 'object', label: hit, objectKind: (resolved[hit]?.kind ?? 'line') }]);
          return;
        }
        const first = pending[0];
        if (first.label === hit) {
          showToast('Pick a different object.', 'info');
          return;
        }
        const firstValue = resolved[first.label]?.value;
        const secondValue = resolved[hit]?.value;
        if (firstValue === undefined || secondValue === undefined) {
          showToast(
            resolved[first.label]?.error
              ?? resolved[hit]?.error
              ?? 'Both objects need a value before they can be intersected.',
            'error',
          );
          setPending([]);
          return;
        }
        try {
          const points = intersectGeoValues(firstValue, secondValue, viewport);
          if (points.length === 0) {
            showToast('No intersection found in the current view.', 'info');
            setPending([]);
            return;
          }
          // Add one dynamic Intersect command per point so every intersection
          // stays linked to the two parent objects.
          const labels: string[] = [];
          points.forEach((_, index) => {
            const suffix = points.length > 1 ? `, ${index + 1}` : '';
            const result = addInput(`Intersect(${first.label}, ${hit}${suffix})`);
            if (result.ok && result.object) labels.push(result.object.label);
          });
          if (labels.length > 0) setSelected(labels);
          showToast(
            `${labels.length} intersection point${labels.length === 1 ? '' : 's'} added.`,
            'success',
          );
        } catch (error) {
          showToast(
            error instanceof Error ? error.message : 'Could not intersect these objects.',
            'error',
          );
        }
        setPending([]);
        return;
      }
      case 'roots': {
        if (!hit) {
          showToast('Click a function to find its roots.', 'info');
          return;
        }
        const value = resolved[hit]?.value;
        if (!value || typeof value !== 'object' || value.type !== 'function') {
          showToast('Roots work on functions.', 'info');
          return;
        }
        const roots = findRoots(value.fn, viewport.xMin, viewport.xMax);
        if (roots.length === 0) {
          showToast('No roots in the current view.', 'info');
          return;
        }
        roots.slice(0, 10).forEach((_, index) => addInput(`Root(${hit}, ${index + 1})`));
        showToast(`${Math.min(10, roots.length)} root point(s) added.`, 'success');
        return;
      }
      case 'extremum': {
        if (!hit) {
          showToast('Click a function to find its extrema.', 'info');
          return;
        }
        const value = resolved[hit]?.value;
        if (!value || typeof value !== 'object' || value.type !== 'function') {
          showToast('Extrema work on functions.', 'info');
          return;
        }
        const extrema = findExtrema(value.fn, viewport.xMin, viewport.xMax);
        if (extrema.length === 0) {
          showToast('No local extrema in the current view.', 'info');
          return;
        }
        extrema.slice(0, 10).forEach((_, index) => addInput(`Extremum(${hit}, ${index + 1})`));
        showToast(`${Math.min(10, extrema.length)} extremum point(s) added.`, 'success');
        return;
      }
      case 'tangent': {
        if (!hit) {
          showToast('Click a function where the tangent should touch it.', 'info');
          return;
        }
        const value = resolved[hit]?.value;
        if (!value || typeof value !== 'object' || value.type !== 'function') {
          showToast('Tangents work on functions.', 'info');
          return;
        }
        addCommand(`Tangent(${hit}, ${snapNumber(world.x)})`);
        return;
      }
      case 'area': {
        if (!hit) {
          showToast('Click a polygon or circle.', 'info');
          return;
        }
        const type = valueType(hit);
        if (type !== 'polygon' && type !== 'circle') {
          showToast('Area works on polygons and circles.', 'info');
          return;
        }
        addCommand(`Area(${hit})`);
        return;
      }
      case 'delete': {
        if (hit) removeObject(objects.find((obj) => obj.label === hit)?.id ?? '');
        return;
      }
      case 'showLabel': {
        if (hit) {
          const obj = objects.find((item) => item.label === hit);
          if (obj) updateObject(obj.id, { labelVisible: !obj.labelVisible });
        }
        return;
      }
      case 'showObject': {
        if (hit) {
          const obj = objects.find((item) => item.label === hit);
          if (obj) updateObject(obj.id, { visible: !obj.visible });
        }
        return;
      }
      case 'text': {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return;
        const screenX = ((world.x - viewport.xMin) / (viewport.xMax - viewport.xMin)) * size.width;
        const screenY = ((viewport.yMax - world.y) / (viewport.yMax - viewport.yMin)) * size.height;
        setTextDraft({ x: screenX, y: screenY, world, value: '' });
        return;
      }
      default:
        return;
    }
  }, [
    activeTool, pending, resolved, viewport, size, objects, addInput, addCommand, createPointAt,
    finishPolygon, getOrCreatePoint, select, showToast, updateObject, removeObject,
  ]);

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button === 2) return;
    const { x, y } = eventPoint(event);
    const world = toWorld(x, y);
    setContextMenu(null);
    if (textDraft) setTextDraft(null);
    pointersRef.current.set(event.pointerId, { x, y });
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);

    if (pointersRef.current.size === 2) {
      const points = [...pointersRef.current.values()];
      pinchRef.current = {
        distance: Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y),
        midX: (points[0].x + points[1].x) / 2,
        midY: (points[0].y + points[1].y) / 2,
      };
      return;
    }

    if (event.button === 1 || activeTool === 'pan') {
      setDrag({ type: 'pan', lastX: x, lastY: y, moved: false });
      return;
    }

    if (activeTool === 'select') {
      setDrag({ type: 'select', startX: x, startY: y, x, y });
      setSelectionRect({ x, y, w: 0, h: 0 });
      return;
    }

    const hit = hitAt(world);

    if (activeTool === 'move') {
      if (hit) {
        select(hit, event.shiftKey);
        const obj = objects.find((item) => item.label === hit);
        if (obj?.kind === 'point' && obj.free && !obj.command) {
          setDrag({ type: 'point', id: obj.id, label: obj.label });
        } else if (obj?.kind === 'number' && obj.slider?.showInGraphics) {
          setDrag({ type: 'slider', id: obj.id, label: obj.label });
        }
      } else {
        clearSelection();
        setDrag({ type: 'pan', lastX: x, lastY: y, moved: false });
      }
      return;
    }

    handleConstructionClick(hit, snap(world));
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = eventPoint(event);
    const world = toWorld(x, y);
    setPointer(world);
    setCursorWorld(world);
    if (pointersRef.current.has(event.pointerId)) pointersRef.current.set(event.pointerId, { x, y });

    if (pointersRef.current.size === 2 && pinchRef.current) {
      const points = [...pointersRef.current.values()];
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      if (pinchRef.current.distance > 0) {
        const factor = distance / pinchRef.current.distance;
        if (Math.abs(factor - 1) > 0.01) {
          zoomAt(factor, (points[0].x + points[1].x) / 2, (points[0].y + points[1].y) / 2);
        }
      }
      pinchRef.current = { distance, midX: 0, midY: 0 };
      return;
    }

    if (!drag) {
      const hit = hitAt(world);
      if (hit !== hovered) setHovered(hit);
      return;
    }

    if (drag.type === 'pan') {
      const dx = x - drag.lastX;
      const dy = y - drag.lastY;
      if (Math.abs(dx) + Math.abs(dy) > 0) {
        useAppStore.getState().panBy(dx, dy);
        setDrag({ ...drag, lastX: x, lastY: y, moved: true });
      }
      return;
    }

    if (drag.type === 'point') {
      movePoint(drag.id, snap(world).x, snap(world).y);
      return;
    }

    if (drag.type === 'slider') {
      const obj = objects.find((item) => item.id === drag.id);
      if (!obj) return;
      const rect = sliderRect(obj, viewport, size.width, size.height);
      if (!rect) return;
      setSliderValue(obj.id, sliderValueFromPointer(obj, x, rect));
      return;
    }

    if (drag.type === 'select') {
      setDrag({ ...drag, x, y });
      setSelectionRect({
        x: Math.min(drag.startX, x),
        y: Math.min(drag.startY, y),
        w: Math.abs(x - drag.startX),
        h: Math.abs(y - drag.startY),
      });
    }
  };

  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;

    if (drag?.type === 'select') {
      const rect = {
        x: Math.min(drag.startX, drag.x),
        y: Math.min(drag.startY, drag.y),
        w: Math.abs(drag.x - drag.startX),
        h: Math.abs(drag.y - drag.startY),
      };
      if (rect.w > 4 || rect.h > 4) {
        const labels = objects
          .filter((obj) => obj.visible)
          .filter((obj) => {
            const anchor = objectAnchor(obj, resolved);
            if (!anchor) return false;
            const screen = {
              x: ((anchor.x - viewport.xMin) / (viewport.xMax - viewport.xMin)) * size.width,
              y: ((viewport.yMax - anchor.y) / (viewport.yMax - viewport.yMin)) * size.height,
            };
            return screen.x >= rect.x && screen.x <= rect.x + rect.w
              && screen.y >= rect.y && screen.y <= rect.y + rect.h;
          })
          .map((obj) => obj.label);
        setSelected(labels);
      }
      setSelectionRect(null);
    }
    setDrag(null);
  };

  const onWheel = (event: React.WheelEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    const { x, y } = eventPoint(event);
    const factor = Math.exp(-event.deltaY * 0.0015);
    zoomAt(factor, x, y);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest('input, textarea, select, [contenteditable=true]')) return;
      if (event.key === 'Escape') {
        setPending([]);
        setSelectionRect(null);
        setTextDraft(null);
        setContextMenu(null);
        if (activeTool !== 'move') setActiveTool('move');
        else clearSelection();
      } else if (event.key === 'Enter') {
        if (activeTool === 'polygon') finishPolygon();
        else if (activeTool === 'bestFit') finishBestFit();
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        if (selected.length > 0) {
          event.preventDefault();
          removeSelected();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTool, finishPolygon, finishBestFit, selected.length, removeSelected, setActiveTool, clearSelection]);

  const submitText = () => {
    if (!textDraft) return;
    const trimmed = textDraft.value.trim();
    if (!trimmed) {
      setTextDraft(null);
      return;
    }
    const result = addInput(`Text(${JSON.stringify(trimmed)})`);
    if (!result.ok || !result.object) {
      showToast(result.error ?? 'Could not add text.', 'error');
      return;
    }
    updateObject(result.object.id, { anchor: textDraft.world });
    select(result.object.label);
    setTextDraft(null);
  };

  return (
    <div className={`graphics-view ${panelOpen ? 'with-panel' : ''}`} ref={containerRef}>
      <canvas
        ref={canvasRef}
        className={`graphics-canvas tool-${activeTool} ${drag ? 'is-dragging' : ''}`}
        style={{ width: size.width || '100%', height: size.height || '100%' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => {
          setPointer(null);
          setCursorWorld(null);
          setHovered(null);
        }}
        onWheel={onWheel}
        onContextMenu={(event) => {
          event.preventDefault();
          const { x, y } = eventPoint(event);
          const world = toWorld(x, y);
          const hit = hitAt(world);
          if (hit) {
            select(hit);
            setContextMenu({ x, y, label: hit });
          } else {
            setContextMenu(null);
          }
        }}
        onDoubleClick={() => {
          if (activeTool === 'polygon') finishPolygon();
          else if (activeTool === 'bestFit') finishBestFit();
        }}
        aria-label="Graphics view"
      />

      {activeTool !== 'move' && (
        <div className="tool-hint-bar">
          <span className="tool-hint-icon"><ToolIcon tool={activeTool} size={16} /></span>
          <span>{tool.hint}</span>
          <span className="tool-hint-esc"><kbd>Esc</kbd> to cancel</span>
        </div>
      )}

      <StyleBar />

      <div className="graphics-top-right">
        <button
          type="button"
          className="icon-btn glass"
          onClick={() => setPanelOpen(!panelOpen)}
          title={panelOpen ? 'Hide panel' : 'Show panel'}
          aria-label={panelOpen ? 'Hide panel' : 'Show panel'}
        >
          {panelOpen ? <PanelLeftClose size={17} /> : <PanelLeftOpen size={17} />}
        </button>
      </div>

      <div className="zoom-controls">
        <button type="button" className="zoom-btn" onClick={zoomIn} aria-label="Zoom in" title="Zoom in">
          <ZoomIn size={18} />
        </button>
        <button type="button" className="zoom-btn" onClick={zoomOut} aria-label="Zoom out" title="Zoom out">
          <ZoomOut size={18} />
        </button>
        <button type="button" className="zoom-btn" onClick={resetView} aria-label="Reset view" title="Reset view">
          <LocateFixed size={18} />
        </button>
        <button
          type="button"
          className="zoom-btn"
          onClick={() => {
            const element = containerRef.current;
            if (!element) return;
            if (document.fullscreenElement) void document.exitFullscreen();
            else void element.requestFullscreen?.();
          }}
          aria-label="Toggle fullscreen"
          title="Fullscreen"
        >
          <Maximize2 size={17} />
        </button>
      </div>

      <div className="graphics-status">
        <span className="status-coords">
          {pointer
            ? `x = ${formatNumber(pointer.x, settings)}   y = ${formatNumber(pointer.y, settings)}`
            : 'Move the pointer over the graph'}
        </span>
        <span className="status-divider" />
        <span>{zoomPercent(viewport)}%</span>
        <span className="status-divider" />
        <span>{objects.length} object{objects.length === 1 ? '' : 's'}</span>
        <span className="status-saved">Saved locally</span>
      </div>

      {objects.length === 0 && !textDraft && (
        <div className="graphics-empty-hint">
          <div className="graphics-empty-icon"><Crosshair size={22} /></div>
          <div>
            <strong>Your canvas is ready.</strong>
            <span> Type an expression in the Algebra panel or pick an example there.</span>
          </div>
        </div>
      )}

      {textDraft && (
        <div
          className="text-draft-popover"
          style={{ left: Math.min(size.width - 230, Math.max(8, textDraft.x)), top: Math.min(size.height - 60, Math.max(8, textDraft.y)) }}
        >
          <input
            autoFocus
            value={textDraft.value}
            onChange={(event) => setTextDraft({ ...textDraft, value: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submitText();
              else if (event.key === 'Escape') setTextDraft(null);
            }}
            placeholder="Text annotation…"
            aria-label="Text annotation"
          />
          <button type="button" className="btn btn-primary btn-small" onClick={submitText}>Add</button>
        </div>
      )}

      {contextMenu && (
        <div
          className="context-menu"
          style={{ left: Math.min(size.width - 190, contextMenu.x), top: Math.min(size.height - 170, contextMenu.y) }}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <div className="context-title">{contextMenu.label}</div>
          <button type="button" className="menu-item" onClick={() => { setActivePanel('algebra'); setPanelOpen(true); setContextMenu(null); }}>
            Edit in Algebra
          </button>
          <button type="button" className="menu-item" onClick={() => {
            const obj = objects.find((item) => item.label === contextMenu.label);
            if (obj) updateObject(obj.id, { visible: false });
            setContextMenu(null);
          }}>
            Hide object
          </button>
          <button type="button" className="menu-item" onClick={() => {
            const obj = objects.find((item) => item.label === contextMenu.label);
            if (obj) updateObject(obj.id, { labelVisible: !obj.labelVisible });
            setContextMenu(null);
          }}>
            Toggle label
          </button>
          <div className="menu-separator" />
          <button type="button" className="menu-item menu-item-danger" onClick={() => {
            const obj = objects.find((item) => item.label === contextMenu.label);
            if (obj) removeObject(obj.id);
            setContextMenu(null);
          }}>
            Delete
          </button>
        </div>
      )}

    </div>
  );
}
