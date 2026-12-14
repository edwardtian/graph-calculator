import { create } from 'zustand';
import type {
  HistorySnapshot,
  MathObject,
  ObjectDraft,
  ResolvedObject,
  Settings,
  ToastMessage,
  ToolId,
  Viewport,
} from '../core/types';
import { parseDefinition, nextLabel } from '../core/parse';
import { resolveConstruction } from '../core/engine';
import { nextColor } from '../core/palette';
import { findTopLevelComparison, RESERVED_LABELS } from '../core/normalize';
import {
  DEFAULT_PANEL_WIDTH,
  DEFAULT_SETTINGS,
  DEFAULT_VIEWPORT,
  createId,
  defaultStyle,
  resolveTheme,
} from './defaults';
import {
  loadInitialSnapshot,
  normalizeSnapshot,
  type Snapshot,
} from './persistence';

export type PanelId = 'algebra' | 'tools' | 'table' | 'analyze';
export type SettingsTab = 'general' | 'algebra' | 'graphics';

export interface AddResult {
  ok: boolean;
  error?: string;
  object?: MathObject;
}

interface CommitOptions {
  selected?: string[];
  coalesce?: string;
  lastAnswerFrom?: string;
}

export interface AppState {
  objects: MathObject[];
  resolved: Record<string, ResolvedObject>;
  selected: string[];
  hovered: string | null;
  viewport: Viewport;
  canvasSize: { width: number; height: number };
  settings: Settings;
  resolvedTheme: 'light' | 'dark';
  activePanel: PanelId;
  panelOpen: boolean;
  activeTool: ToolId;
  keyboardOpen: boolean;
  settingsOpen: boolean;
  settingsTab: SettingsTab;
  helpOpen: boolean;
  paletteOpen: boolean;
  panelWidth: number;
  lastAnswer: number;
  past: HistorySnapshot[];
  future: HistorySnapshot[];
  lastCommitKey: string | null;
  lastCommitAt: number;
  toast: ToastMessage | null;
  savedAt: number | null;
  canvasExport: (() => string | null) | null;

  addInput: (input: string) => AddResult;
  redefineObject: (id: string, input: string) => AddResult;
  updateObject: (id: string, patch: Partial<MathObject>) => void;
  setSliderValue: (id: string, value: number) => void;
  removeObject: (id: string) => void;
  removeSelected: () => void;
  select: (label: string, additive?: boolean) => void;
  setSelected: (labels: string[]) => void;
  clearSelection: () => void;
  setHovered: (label: string | null) => void;

  setViewport: (viewport: Viewport) => void;
  panBy: (dxPx: number, dyPx: number) => void;
  zoomAt: (factor: number, screenX: number, screenY: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetView: () => void;
  syncViewportToCanvas: (width: number, height: number) => void;

  setSettings: (patch: Partial<Settings>) => void;
  resetSettings: () => void;
  toggleTheme: () => void;
  setResolvedTheme: (theme: 'light' | 'dark') => void;

  setActivePanel: (panel: PanelId) => void;
  setPanelOpen: (open: boolean) => void;
  togglePanel: () => void;
  setActiveTool: (tool: ToolId) => void;
  setKeyboardOpen: (open: boolean) => void;
  toggleKeyboard: () => void;
  openSettings: (tab?: SettingsTab) => void;
  closeSettings: () => void;
  openHelp: () => void;
  closeHelp: () => void;
  openPalette: () => void;
  closePalette: () => void;
  closeOverlays: () => void;
  setPanelWidth: (width: number) => void;

  undo: () => void;
  redo: () => void;
  movePoint: (id: string, x: number, y: number) => void;
  duplicateObject: (id: string) => void;
  newConstruction: () => void;
  showToast: (message: string, kind?: ToastMessage['kind']) => void;
  dismissToast: () => void;
  setCanvasExport: (fn: (() => string | null) | null) => void;
  loadSnapshot: (snapshot: Snapshot) => void;
  markSaved: () => void;
}

const initialSnapshot = loadInitialSnapshot();
const initialObjects = initialSnapshot?.objects ?? [];
const initialSettings: Settings = { ...DEFAULT_SETTINGS, ...(initialSnapshot?.settings ?? {}) };
const initialViewport = initialSnapshot?.viewport ?? DEFAULT_VIEWPORT;
const initialResolved = resolveConstruction(initialObjects, {
  viewport: initialViewport,
  settings: initialSettings,
  lastAnswer: 0,
});

let toastId = 1;

function cloneObjects(objects: MathObject[]): MathObject[] {
  return objects.map((obj) => ({
    ...obj,
    style: { ...obj.style },
    slider: obj.slider ? { ...obj.slider, anchor: obj.slider.anchor ? { ...obj.slider.anchor } : undefined } : undefined,
    command: obj.command ? { ...obj.command, args: [...obj.command.args] } : undefined,
    sides: obj.sides ? { ...obj.sides } : undefined,
    pointExpr: obj.pointExpr ? { ...obj.pointExpr } : undefined,
    deps: [...obj.deps],
    anchor: obj.anchor ? { ...obj.anchor } : undefined,
  }));
}

function canonicalDefinition(draft: ObjectDraft, label: string): string {
  const command = draft.command;
  if (command) {
    const call = `${command.name}(${command.args.join(', ')})`;
    return draft.kind === 'function' ? `${label}(x) = ${call}` : `${label} = ${call}`;
  }
  if (draft.kind === 'function') {
    const param = draft.param ?? 'x';
    let rhs = draft.expression;
    const cmp = findTopLevelComparison(draft.definition);
    if (cmp) rhs = draft.definition.slice(cmp.index + 1).trim();
    return `${label}(${param}) = ${rhs}`;
  }
  if (draft.kind === 'number') {
    const cmp = findTopLevelComparison(draft.definition);
    const rhs = cmp ? draft.definition.slice(cmp.index + 1).trim() : draft.definition;
    return `${label} = ${rhs}`;
  }
  if (draft.kind === 'point') {
    const x = draft.pointExpr?.x ?? '0';
    const y = draft.pointExpr?.y ?? '0';
    return `${label} = (${x}, ${y})`;
  }
  if (draft.kind === 'implicit' || draft.kind === 'inequality') {
    const stripLabel = draft.definition.replace(
      new RegExp(`^\\s*${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:\\s*`),
      '',
    );
    if (draft.sides) {
      return `${label}: ${draft.sides.left} ${draft.sides.comparator} ${draft.sides.right}`;
    }
    return `${label}: ${stripLabel}`;
  }
  if (draft.kind === 'text') {
    return `${label} = ${draft.expression}`;
  }
  return `${label} = ${draft.definition}`;
}

function buildObject(
  draft: ObjectDraft,
  label: string,
  existing: MathObject | undefined,
  settings: Settings,
  colorIndex: number,
): MathObject {
  const slider = draft.kind === 'number' && draft.slider
    ? {
      min: draft.slider.min ?? existing?.slider?.min ?? -5,
      max: draft.slider.max ?? existing?.slider?.max ?? 5,
      step: draft.slider.step ?? existing?.slider?.step ?? 0.1,
      value: draft.slider.value ?? existing?.slider?.value ?? 1,
      showInGraphics: existing?.slider?.showInGraphics ?? draft.slider.showInGraphics ?? settings.showSliderInGraphics,
      anchor: draft.slider.anchor ?? existing?.slider?.anchor,
    }
    : undefined;

  return {
    id: existing?.id ?? createId(),
    label,
    kind: draft.kind,
    definition: canonicalDefinition(draft, label),
    expression: draft.expression,
    param: draft.param,
    comparator: draft.comparator,
    command: draft.command,
    sides: draft.sides,
    pointExpr: draft.pointExpr,
    color: existing?.color ?? nextColor(colorIndex),
    visible: existing?.visible ?? true,
    labelVisible: existing?.labelVisible ?? true,
    auxiliary: existing?.auxiliary,
    style: existing && existing.kind === draft.kind ? existing.style : defaultStyle(draft.kind),
    slider,
    anchor: draft.anchor ?? existing?.anchor,
    createdAt: existing?.createdAt ?? Date.now(),
    deps: draft.deps,
    free: draft.free,
  };
}

function autoSliders(draft: ObjectDraft, objects: MathObject[], settings: Settings): MathObject[] {
  const labels = new Set(objects.map((obj) => obj.label));
  const auto: MathObject[] = [];
  for (const dep of draft.deps) {
    if (labels.has(dep) || auto.some((obj) => obj.label === dep)) continue;
    if (!/^[a-z]$/.test(dep) || RESERVED_LABELS.has(dep)) continue;
    // If it is used as a function call, don't turn it into a slider.
    if (new RegExp(`(^|[^A-Za-z0-9_])${dep}\\s*\\(`).test(draft.expression)) continue;
    auto.push({
      id: createId(),
      label: dep,
      kind: 'number',
      definition: `${dep} = 1`,
      expression: '1',
      color: nextColor(objects.length + auto.length),
      visible: true,
      labelVisible: true,
      style: defaultStyle('number'),
      slider: {
        min: -5,
        max: 5,
        step: 0.1,
        value: 1,
        showInGraphics: settings.showSliderInGraphics,
      },
      createdAt: Date.now(),
      deps: [],
      free: true,
    });
  }
  return auto;
}

function resolveAll(
  objects: MathObject[],
  settings: Settings,
  viewport: Viewport,
  lastAnswer: number,
): Record<string, ResolvedObject> {
  return resolveConstruction(objects, { settings, viewport, lastAnswer });
}

function clampPanel(width: number): number {
  return Math.max(268, Math.min(560, width));
}

export const useAppStore = create<AppState>()((set, get) => {
  const commitObjects = (nextObjects: MathObject[], label: string, options: CommitOptions = {}) => {
    const state = get();
    const now = Date.now();
    const coalesce = options.coalesce;
    const shouldPush = !coalesce
      || state.lastCommitKey !== coalesce
      || now - state.lastCommitAt > 700;
    const past = shouldPush
      ? [...state.past, {
        objects: cloneObjects(state.objects),
        selected: [...state.selected],
        label,
      }].slice(-80)
      : state.past;

    const resolved = resolveAll(nextObjects, state.settings, state.viewport, state.lastAnswer);
    let lastAnswer = state.lastAnswer;
    const fromLabel = options.lastAnswerFrom;
    if (fromLabel) {
      const value = resolved[fromLabel]?.value;
      if (typeof value === 'number' && Number.isFinite(value)) lastAnswer = value;
    }

    set({
      objects: nextObjects,
      resolved,
      selected: options.selected ?? state.selected,
      past,
      future: [],
      lastCommitKey: coalesce ?? label,
      lastCommitAt: now,
      lastAnswer,
    });
  };

  const applyViewport = (viewport: Viewport) => {
    const state = get();
    if (
      ![viewport.xMin, viewport.xMax, viewport.yMin, viewport.yMax].every(Number.isFinite)
      || viewport.xMax - viewport.xMin < 1e-6
      || viewport.yMax - viewport.yMin < 1e-6
      || viewport.xMax - viewport.xMin > 1e9
      || viewport.yMax - viewport.yMin > 1e9
    ) {
      return;
    }
    set({
      viewport,
      resolved: resolveAll(state.objects, state.settings, viewport, state.lastAnswer),
    });
  };

  return {
    objects: initialObjects,
    resolved: initialResolved,
    selected: [],
    hovered: null,
    viewport: initialViewport,
    canvasSize: { width: 0, height: 0 },
    settings: initialSettings,
    resolvedTheme: resolveTheme(initialSettings.theme),
    activePanel: 'algebra',
    panelOpen: typeof window === 'undefined' ? true : window.innerWidth > 900,
    activeTool: 'move',
    keyboardOpen: initialSnapshot?.keyboardOpen ?? (
      initialSettings.showKeyboard
      && (typeof window === 'undefined' || window.innerWidth >= 700)
    ),
    settingsOpen: false,
    settingsTab: 'general',
    helpOpen: false,
    paletteOpen: false,
    panelWidth: clampPanel(initialSnapshot?.panelWidth ?? DEFAULT_PANEL_WIDTH),
    lastAnswer: 0,
    past: [],
    future: [],
    lastCommitKey: null,
    lastCommitAt: 0,
    toast: null,
    savedAt: initialSnapshot?.savedAt ?? null,
    canvasExport: null,

    addInput: (input: string): AddResult => {
      const state = get();
      const parsed = parseDefinition(input, state.objects);
      if (!parsed.ok) return { ok: false, error: parsed.error };
      const draft = parsed.draft;

      const auto = autoSliders(draft, state.objects, state.settings);
      const combined = [...state.objects, ...auto];
      const labels = new Set(combined.map((obj) => obj.label));
      const existing = draft.label ? combined.find((obj) => obj.label === draft.label) : undefined;
      const label = draft.label ?? nextLabel(draft.kind, labels);
      if (!label) return { ok: false, error: 'Could not assign a label.' };

      const obj = buildObject(draft, label, existing, state.settings, combined.length);
      let next = combined;
      if (existing) {
        next = combined.map((item) => (item.id === existing.id ? obj : item));
      } else {
        next = [...combined, obj];
      }
      commitObjects(next, `Add ${label}`, {
        selected: [label],
        lastAnswerFrom: obj.kind === 'number' ? label : undefined,
      });
      return { ok: true, object: obj };
    },

    redefineObject: (id: string, input: string): AddResult => {
      const state = get();
      const existing = state.objects.find((obj) => obj.id === id);
      if (!existing) return { ok: false, error: 'Object not found.' };
      const parsed = parseDefinition(input, state.objects.filter((obj) => obj.id !== id));
      if (!parsed.ok) return { ok: false, error: parsed.error };
      const draft = parsed.draft;
      const obj = buildObject(draft, existing.label, existing, state.settings, state.objects.length);
      const next = state.objects.map((item) => (item.id === id ? obj : item));
      commitObjects(next, `Edit ${existing.label}`, { selected: [existing.label] });
      return { ok: true, object: obj };
    },

    updateObject: (id: string, patch: Partial<MathObject>) => {
      const state = get();
      const existing = state.objects.find((obj) => obj.id === id);
      if (!existing) return;
      const updated: MathObject = {
        ...existing,
        ...patch,
        style: patch.style ? { ...existing.style, ...patch.style } : existing.style,
        slider: patch.slider
          ? { ...(existing.slider ?? { min: -5, max: 5, step: 0.1, value: 1, showInGraphics: false }), ...patch.slider }
          : existing.slider,
      };
      const next = state.objects.map((obj) => (obj.id === id ? updated : obj));
      commitObjects(next, `Change ${existing.label}`, {
        coalesce: patch.slider ? `slider-${id}` : undefined,
        selected: [existing.label],
      });
    },

    setSliderValue: (id: string, value: number) => {
      const state = get();
      const existing = state.objects.find((obj) => obj.id === id);
      if (!existing?.slider) return;
      const { min, max, step } = existing.slider;
      const snapped = min + Math.round((value - min) / (step || 0.01)) * (step || 0.01);
      const clamped = Math.max(min, Math.min(max, snapped));
      get().updateObject(id, { slider: { ...existing.slider, value: clamped } });
    },

    removeObject: (id: string) => {
      const state = get();
      const target = state.objects.find((obj) => obj.id === id);
      if (!target) return;
      const removeLabels = new Set([target.label]);
      let changed = true;
      while (changed) {
        changed = false;
        for (const obj of state.objects) {
          if (!removeLabels.has(obj.label) && obj.deps.some((dep) => removeLabels.has(dep))) {
            removeLabels.add(obj.label);
            changed = true;
          }
        }
      }
      const next = state.objects.filter((obj) => !removeLabels.has(obj.label));
      commitObjects(next, `Delete ${target.label}`, {
        selected: state.selected.filter((label) => !removeLabels.has(label)),
      });
    },

    removeSelected: () => {
      const { selected } = get();
      if (selected.length === 0) return;
      const labels = new Set(selected);
      const state = get();
      let changed = true;
      while (changed) {
        changed = false;
        for (const obj of state.objects) {
          if (!labels.has(obj.label) && obj.deps.some((dep) => labels.has(dep))) {
            labels.add(obj.label);
            changed = true;
          }
        }
      }
      const next = state.objects.filter((obj) => !labels.has(obj.label));
      commitObjects(next, 'Delete selection', { selected: [] });
    },

    select: (label: string, additive = false) => {
      const state = get();
      if (!additive) {
        set({ selected: [label] });
        return;
      }
      set({
        selected: state.selected.includes(label)
          ? state.selected.filter((item) => item !== label)
          : [...state.selected, label],
      });
    },
    setSelected: (labels) => set({ selected: labels }),
    clearSelection: () => set({ selected: [], hovered: null }),
    setHovered: (label) => set({ hovered: label }),

    setViewport: (viewport) => applyViewport(viewport),

    panBy: (dxPx, dyPx) => {
      const { viewport, canvasSize } = get();
      if (canvasSize.width <= 0 || canvasSize.height <= 0) return;
      const ux = (viewport.xMax - viewport.xMin) / canvasSize.width;
      const uy = (viewport.yMax - viewport.yMin) / canvasSize.height;
      applyViewport({
        xMin: viewport.xMin - dxPx * ux,
        xMax: viewport.xMax - dxPx * ux,
        yMin: viewport.yMin + dyPx * uy,
        yMax: viewport.yMax + dyPx * uy,
      });
    },

    zoomAt: (factor, screenX, screenY) => {
      const { viewport, canvasSize } = get();
      if (canvasSize.width <= 0 || canvasSize.height <= 0 || !(factor > 0)) return;
      const clamped = Math.max(0.05, Math.min(20, factor));
      const ux = (viewport.xMax - viewport.xMin) / canvasSize.width;
      const uy = (viewport.yMax - viewport.yMin) / canvasSize.height;
      const worldX = viewport.xMin + screenX * ux;
      const worldY = viewport.yMax - screenY * uy;
      const spanX = (viewport.xMax - viewport.xMin) / clamped;
      const spanY = (viewport.yMax - viewport.yMin) / clamped;
      if (spanX < 1e-6 || spanY < 1e-6) return;
      const ratioX = (worldX - viewport.xMin) / (viewport.xMax - viewport.xMin);
      const ratioY = (viewport.yMax - worldY) / (viewport.yMax - viewport.yMin);
      applyViewport({
        xMin: worldX - spanX * ratioX,
        xMax: worldX + spanX * (1 - ratioX),
        yMin: worldY - spanY * (1 - ratioY),
        yMax: worldY + spanY * ratioY,
      });
    },

    zoomIn: () => {
      const { canvasSize } = get();
      get().zoomAt(1.3, canvasSize.width / 2, canvasSize.height / 2);
    },
    zoomOut: () => {
      const { canvasSize } = get();
      get().zoomAt(1 / 1.3, canvasSize.width / 2, canvasSize.height / 2);
    },

    resetView: () => {
      const { canvasSize } = get();
      const aspect = canvasSize.width > 0 && canvasSize.height > 0
        ? canvasSize.width / canvasSize.height
        : 1.6;
      const spanX = DEFAULT_VIEWPORT.xMax - DEFAULT_VIEWPORT.xMin;
      const spanY = spanX / aspect;
      applyViewport({
        xMin: -spanX / 2,
        xMax: spanX / 2,
        yMin: -spanY / 2,
        yMax: spanY / 2,
      });
    },

    syncViewportToCanvas: (width, height) => {
      if (width <= 0 || height <= 0) return;
      const state = get();
      set({ canvasSize: { width, height } });
      if (state.canvasSize.width === 0) {
        // First layout: fit the default 20-unit width to the canvas.
        const spanX = 20;
        const spanY = spanX / (width / height);
        applyViewport({
          xMin: -spanX / 2,
          xMax: spanX / 2,
          yMin: -spanY / 2,
          yMax: spanY / 2,
        });
        return;
      }
      const vp = state.viewport;
      const aspect = width / height;
      const currentAspect = (vp.xMax - vp.xMin) / (vp.yMax - vp.yMin);
      if (Math.abs(currentAspect - aspect) < 0.005) return;
      const cx = (vp.xMin + vp.xMax) / 2;
      const cy = (vp.yMin + vp.yMax) / 2;
      const spanX = vp.xMax - vp.xMin;
      const spanY = vp.yMax - vp.yMin;
      let nextX = spanX;
      let nextY = spanY;
      if (currentAspect > aspect) nextY = spanX / aspect;
      else nextX = spanY * aspect;
      applyViewport({
        xMin: cx - nextX / 2,
        xMax: cx + nextX / 2,
        yMin: cy - nextY / 2,
        yMax: cy + nextY / 2,
      });
    },

    setSettings: (patch) => {
      const state = get();
      const settings = { ...state.settings, ...patch };
      const resolved = resolveAll(state.objects, settings, state.viewport, state.lastAnswer);
      set({
        settings,
        resolved,
        resolvedTheme: resolveTheme(settings.theme),
        keyboardOpen: patch.showKeyboard !== undefined ? patch.showKeyboard : state.keyboardOpen,
      });
    },

    resetSettings: () => {
      const state = get();
      const settings = { ...DEFAULT_SETTINGS };
      set({
        settings,
        resolvedTheme: resolveTheme(settings.theme),
        keyboardOpen: settings.showKeyboard,
        resolved: resolveAll(state.objects, settings, state.viewport, state.lastAnswer),
      });
    },

    toggleTheme: () => {
      const state = get();
      const theme = state.resolvedTheme === 'dark' ? 'light' : 'dark';
      get().setSettings({ theme });
    },

    setResolvedTheme: (theme) => set({ resolvedTheme: theme }),

    setActivePanel: (panel) => set({ activePanel: panel }),
    setPanelOpen: (open) => set({ panelOpen: open }),
    togglePanel: () => set({ panelOpen: !get().panelOpen }),
    setActiveTool: (tool) => set({ activeTool: tool }),
    setKeyboardOpen: (open) => set({ keyboardOpen: open }),
    toggleKeyboard: () => {
      const state = get();
      const open = !state.keyboardOpen;
      set({
        keyboardOpen: open,
        ...(open ? { activePanel: 'algebra' as PanelId, panelOpen: true } : {}),
      });
    },
    openSettings: (tab = 'general') => set({ settingsOpen: true, settingsTab: tab, helpOpen: false, paletteOpen: false }),
    closeSettings: () => set({ settingsOpen: false }),
    openHelp: () => set({ helpOpen: true, settingsOpen: false, paletteOpen: false }),
    closeHelp: () => set({ helpOpen: false }),
    openPalette: () => set({ paletteOpen: true, settingsOpen: false, helpOpen: false }),
    closePalette: () => set({ paletteOpen: false }),
    closeOverlays: () => set({ settingsOpen: false, helpOpen: false, paletteOpen: false }),
    setPanelWidth: (width) => set({ panelWidth: clampPanel(width) }),

    undo: () => {
      const state = get();
      const previous = state.past[state.past.length - 1];
      if (!previous) return;
      const current: HistorySnapshot = {
        objects: cloneObjects(state.objects),
        selected: [...state.selected],
        label: previous.label,
      };
      const objects = cloneObjects(previous.objects);
      set({
        objects,
        resolved: resolveAll(objects, state.settings, state.viewport, state.lastAnswer),
        selected: previous.selected,
        past: state.past.slice(0, -1),
        future: [current, ...state.future].slice(0, 80),
        lastCommitKey: null,
      });
    },

    redo: () => {
      const state = get();
      const next = state.future[0];
      if (!next) return;
      const current: HistorySnapshot = {
        objects: cloneObjects(state.objects),
        selected: [...state.selected],
        label: next.label,
      };
      const objects = cloneObjects(next.objects);
      set({
        objects,
        resolved: resolveAll(objects, state.settings, state.viewport, state.lastAnswer),
        selected: next.selected,
        past: [...state.past, current].slice(-80),
        future: state.future.slice(1),
        lastCommitKey: null,
      });
    },

    movePoint: (id: string, x: number, y: number) => {
      const state = get();
      const existing = state.objects.find((obj) => obj.id === id);
      if (!existing || existing.kind !== 'point' || existing.command || !existing.free) return;
      const rx = Math.round(x * 1e6) / 1e6;
      const ry = Math.round(y * 1e6) / 1e6;
      const updated: MathObject = {
        ...existing,
        pointExpr: { x: String(rx), y: String(ry) },
        expression: `(${rx}, ${ry})`,
        definition: `${existing.label} = (${rx}, ${ry})`,
      };
      const next = state.objects.map((obj) => (obj.id === id ? updated : obj));
      commitObjects(next, `Move ${existing.label}`, {
        coalesce: `point-${id}`,
        selected: [existing.label],
      });
    },

    duplicateObject: (id: string) => {
      const state = get();
      const obj = state.objects.find((item) => item.id === id);
      if (!obj) return;
      let input = obj.definition;
      if (obj.command) {
        input = `${obj.command.name}(${obj.command.args.join(', ')})`;
      } else if (obj.kind === 'function') {
        input = obj.expression;
      } else if (obj.kind === 'point' && obj.pointExpr) {
        input = `(${obj.pointExpr.x}, ${obj.pointExpr.y})`;
      } else if (obj.kind === 'number') {
        input = obj.expression;
      } else if ((obj.kind === 'implicit' || obj.kind === 'inequality') && obj.sides) {
        input = `${obj.sides.left} ${obj.sides.comparator} ${obj.sides.right}`;
      } else if (obj.kind === 'text') {
        input = obj.expression;
      }
      const result = get().addInput(input);
      if (!result.ok) get().showToast(result.error ?? 'Could not duplicate this object.', 'error');
    },

    newConstruction: () => {
      const state = get();
      set({
        objects: [],
        resolved: {},
        selected: [],
        past: [],
        future: [],
        lastAnswer: 0,
        activeTool: 'move',
        activePanel: 'algebra',
      });
      state.showToast('New construction started.', 'success');
    },

    showToast: (message, kind = 'info') => {
      set({ toast: { id: toastId += 1, message, kind } });
    },
    dismissToast: () => set({ toast: null }),
    setCanvasExport: (fn) => set({ canvasExport: fn }),

    loadSnapshot: (snapshot) => {
      const normalized = normalizeSnapshot(snapshot);
      if (!normalized) {
        get().showToast('Could not read that construction.', 'error');
        return;
      }
      const settings = { ...DEFAULT_SETTINGS, ...normalized.settings };
      const viewport = normalized.viewport;
      set({
        objects: normalized.objects,
        resolved: resolveAll(normalized.objects, settings, viewport, 0),
        settings,
        viewport,
        selected: [],
        past: [],
        future: [],
        lastAnswer: 0,
        resolvedTheme: resolveTheme(settings.theme),
        panelWidth: clampPanel(normalized.panelWidth ?? get().panelWidth),
        keyboardOpen: normalized.keyboardOpen ?? settings.showKeyboard,
      });
    },

    markSaved: () => set({ savedAt: Date.now() }),
  };
});

/** Selector-friendly helpers. */
export function currentSnapshot(): Snapshot {
  const state = useAppStore.getState();
  return {
    version: 1,
    objects: state.objects,
    settings: state.settings,
    viewport: state.viewport,
    panelWidth: state.panelWidth,
    keyboardOpen: state.keyboardOpen,
    savedAt: state.savedAt ?? undefined,
  };
}
