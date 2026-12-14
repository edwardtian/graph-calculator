import type { MathObject, Viewport } from '../core/types';
import { worldToScreen } from './viewport';

export const SLIDER_WIDTH = 150;
export const SLIDER_HEIGHT = 46;
export const SLIDER_TRACK_INSET = 10;
export const SLIDER_TRACK_Y = 31;

export interface SliderRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function sliderRect(
  obj: MathObject,
  vp: Viewport,
  width: number,
  height: number,
): SliderRect | null {
  if (!obj.slider?.showInGraphics || obj.kind !== 'number') return null;
  const anchor = obj.slider.anchor ?? obj.anchor;
  if (!anchor) return null;
  const screen = worldToScreen(anchor, vp, width, height);
  const w = SLIDER_WIDTH;
  const h = SLIDER_HEIGHT;
  const x = Math.max(6, Math.min(width - w - 6, screen.x));
  const y = Math.max(6, Math.min(height - h - 6, screen.y));
  return { x, y, w, h };
}

export function sliderValueFromPointer(obj: MathObject, pointerX: number, rect: SliderRect): number {
  const slider = obj.slider;
  if (!slider) return 0;
  const start = rect.x + SLIDER_TRACK_INSET;
  const end = rect.x + rect.w - SLIDER_TRACK_INSET;
  const ratio = Math.max(0, Math.min(1, (pointerX - start) / Math.max(1, end - start)));
  const raw = slider.min + ratio * (slider.max - slider.min);
  const step = slider.step || 0.01;
  return Math.max(slider.min, Math.min(slider.max, slider.min + Math.round((raw - slider.min) / step) * step));
}

export function sliderKnobX(obj: MathObject, rect: SliderRect): number {
  const slider = obj.slider;
  if (!slider) return rect.x;
  const span = slider.max - slider.min || 1;
  const ratio = Math.max(0, Math.min(1, (slider.value - slider.min) / span));
  return rect.x + SLIDER_TRACK_INSET + ratio * (rect.w - 2 * SLIDER_TRACK_INSET);
}
