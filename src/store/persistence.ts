import type { MathObject, Settings, Viewport } from '../core/types';
import { DEFAULT_SETTINGS, DEFAULT_VIEWPORT } from './defaults';

export const STORAGE_KEY = 'graphcalc:v1';
export const STATE_VERSION = 1;

export interface Snapshot {
  version: number;
  objects: MathObject[];
  settings: Partial<Settings>;
  viewport: Viewport;
  panelWidth?: number;
  keyboardOpen?: boolean;
  savedAt?: number;
}

function isValidViewport(v: unknown): v is Viewport {
  if (!v || typeof v !== 'object') return false;
  const vp = v as Viewport;
  return [vp.xMin, vp.xMax, vp.yMin, vp.yMax].every((n) => typeof n === 'number' && Number.isFinite(n))
    && vp.xMax > vp.xMin
    && vp.yMax > vp.yMin;
}

function normalizeObject(raw: unknown): MathObject | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<MathObject>;
  if (!obj.label || !obj.kind || !obj.definition || !obj.expression) return null;
  return {
    id: obj.id ?? `import-${obj.label}-${Math.random().toString(36).slice(2, 8)}`,
    label: obj.label,
    kind: obj.kind,
    definition: obj.definition,
    expression: obj.expression,
    param: obj.param,
    comparator: obj.comparator,
    command: obj.command,
    sides: obj.sides,
    pointExpr: obj.pointExpr,
    color: obj.color ?? '#2f6feb',
    visible: obj.visible !== false,
    labelVisible: obj.labelVisible !== false,
    auxiliary: obj.auxiliary,
    style: {
      lineWidth: obj.style?.lineWidth ?? 2.2,
      lineStyle: obj.style?.lineStyle ?? 'solid',
      pointSize: obj.style?.pointSize ?? 5,
      fillOpacity: obj.style?.fillOpacity ?? 0.14,
    },
    slider: obj.slider,
    anchor: obj.anchor,
    createdAt: obj.createdAt ?? Date.now(),
    deps: Array.isArray(obj.deps) ? obj.deps : [],
    free: Boolean(obj.free),
  };
}

export function normalizeSnapshot(raw: unknown): Snapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<Snapshot>;
  if (!Array.isArray(data.objects)) return null;
  const objects = data.objects.map(normalizeObject).filter((o): o is MathObject => Boolean(o));
  return {
    version: STATE_VERSION,
    objects,
    settings: { ...DEFAULT_SETTINGS, ...(data.settings ?? {}) },
    viewport: isValidViewport(data.viewport) ? data.viewport : DEFAULT_VIEWPORT,
    panelWidth: typeof data.panelWidth === 'number' ? data.panelWidth : undefined,
    keyboardOpen: typeof data.keyboardOpen === 'boolean' ? data.keyboardOpen : undefined,
    savedAt: typeof data.savedAt === 'number' ? data.savedAt : undefined,
  };
}

function base64UrlEncode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(text: string): string {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeShareState(snapshot: Snapshot): string {
  const compact = {
    v: STATE_VERSION,
    o: snapshot.objects,
    s: snapshot.settings,
    vp: snapshot.viewport,
  };
  return base64UrlEncode(JSON.stringify(compact));
}

export function decodeShareState(encoded: string): Snapshot | null {
  try {
    const data = JSON.parse(base64UrlDecode(encoded)) as {
      o?: unknown;
      s?: Partial<Settings>;
      vp?: Viewport;
    };
    return normalizeSnapshot({
      version: STATE_VERSION,
      objects: data.o,
      settings: data.s,
      viewport: data.vp,
    });
  } catch {
    return null;
  }
}

export function loadInitialSnapshot(): Snapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const shared = params.get('state');
    if (shared) {
      const decoded = decodeShareState(shared);
      if (decoded) return decoded;
    }
  } catch {
    // ignore malformed URLs
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return normalizeSnapshot(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveSnapshot(snapshot: Snapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...snapshot, version: STATE_VERSION }));
  } catch {
    // Storage can be full or disabled; autosave is best-effort.
  }
}

export function exportJSON(snapshot: Snapshot): string {
  return JSON.stringify(
    {
      version: STATE_VERSION,
      app: 'GraphCalc',
      exportedAt: new Date().toISOString(),
      objects: snapshot.objects,
      settings: snapshot.settings,
      viewport: snapshot.viewport,
    },
    null,
    2,
  );
}

export function importJSON(text: string): Snapshot | null {
  try {
    const data = JSON.parse(text);
    if (Array.isArray(data)) {
      return normalizeSnapshot({
        version: STATE_VERSION,
        objects: data,
        settings: DEFAULT_SETTINGS,
        viewport: DEFAULT_VIEWPORT,
      });
    }
    return normalizeSnapshot(data);
  } catch {
    return null;
  }
}

export function downloadFile(filename: string, content: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadDataUrl(filename: string, dataUrl: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  a.click();
}
