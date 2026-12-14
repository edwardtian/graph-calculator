/** Object colours, tuned for both light and dark canvases. */
export const OBJECT_COLORS = [
  '#2f6feb', // blue
  '#0d9488', // teal
  '#7c3aed', // violet
  '#e11d48', // rose
  '#d97706', // amber
  '#16a34a', // green
  '#0891b2', // cyan
  '#db2777', // pink
  '#475569', // slate
  '#dc2626', // red
  '#65a30d', // lime
  '#9333ea', // purple
] as const;

export const COLOR_NAMES = [
  'Blue',
  'Teal',
  'Violet',
  'Rose',
  'Amber',
  'Green',
  'Cyan',
  'Pink',
  'Slate',
  'Red',
  'Lime',
  'Purple',
] as const;

export function nextColor(index: number): string {
  return OBJECT_COLORS[index % OBJECT_COLORS.length];
}
