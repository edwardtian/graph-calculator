export interface CanvasTheme {
  background: string;
  minorGrid: string;
  majorGrid: string;
  axis: string;
  axisMuted: string;
  axisText: string;
  labelBg: string;
  labelText: string;
  selection: string;
  selectionSoft: string;
  hover: string;
  toolPreview: string;
  white: string;
  shadow: string;
}

export function canvasTheme(theme: 'light' | 'dark'): CanvasTheme {
  if (theme === 'dark') {
    return {
      background: '#0f1117',
      minorGrid: 'rgba(148, 163, 184, 0.10)',
      majorGrid: 'rgba(148, 163, 184, 0.20)',
      axis: '#8b93a7',
      axisMuted: 'rgba(139, 147, 167, 0.55)',
      axisText: '#aeb6c8',
      labelBg: 'rgba(15, 17, 23, 0.82)',
      labelText: '#e8ebf4',
      selection: '#a99bff',
      selectionSoft: 'rgba(169, 155, 255, 0.18)',
      hover: 'rgba(169, 155, 255, 0.35)',
      toolPreview: 'rgba(169, 155, 255, 0.8)',
      white: '#0f1117',
      shadow: 'rgba(0,0,0,0.5)',
    };
  }
  return {
    background: '#ffffff',
    minorGrid: 'rgba(28, 28, 31, 0.055)',
    majorGrid: 'rgba(28, 28, 31, 0.12)',
    axis: '#6e6d73',
    axisMuted: 'rgba(110, 109, 115, 0.5)',
    axisText: '#5b5b66',
    labelBg: 'rgba(255, 255, 255, 0.85)',
    labelText: '#1c1c1f',
    selection: '#5b4bdb',
    selectionSoft: 'rgba(91, 75, 219, 0.12)',
    hover: 'rgba(91, 75, 219, 0.25)',
    toolPreview: 'rgba(91, 75, 219, 0.75)',
    white: '#ffffff',
    shadow: 'rgba(20, 20, 40, 0.12)',
  };
}
