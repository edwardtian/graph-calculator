import type { ObjectKind, ObjectStyle, Settings, Viewport } from '../core/types';

export const DEFAULT_SETTINGS: Settings = {
  theme: 'light',
  angleUnit: 'radians',
  rounding: 3,
  grid: true,
  minorGrid: true,
  axes: true,
  axisLabels: true,
  showCoordinates: true,
  showKeyboard: true,
  algebraStyle: 'both',
  sortMode: 'type',
  showAuxiliary: false,
  pointCapturing: 'none',
  showSliderInGraphics: false,
  animations: true,
};

export const DEFAULT_VIEWPORT: Viewport = {
  xMin: -10,
  xMax: 10,
  yMin: -6.25,
  yMax: 6.25,
};

export const DEFAULT_PANEL_WIDTH = 336;

export function defaultStyle(kind: ObjectKind): ObjectStyle {
  return {
    lineWidth: kind === 'point' ? 2 : 2.2,
    lineStyle: 'solid',
    pointSize: 5,
    fillOpacity: 0.14,
  };
}

export function createId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `obj-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function systemPrefersDark(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function resolveTheme(theme: Settings['theme']): 'light' | 'dark' {
  if (theme === 'system') return systemPrefersDark() ? 'dark' : 'light';
  return theme;
}
