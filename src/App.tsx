import { useEffect, useRef } from 'react';
import Header from './components/Header';
import IconRail from './components/IconRail';
import AlgebraPanel from './components/AlgebraPanel';
import ToolsPanel from './components/ToolsPanel';
import TablePanel from './components/TablePanel';
import AnalyzePanel from './components/AnalyzePanel';
import GraphicsView from './components/GraphicsView';
import MathKeyboard from './components/MathKeyboard';
import SettingsSheet from './components/SettingsSheet';
import CommandPalette from './components/CommandPalette';
import HelpDialog from './components/HelpDialog';
import Toast from './components/Toast';
import { useAppStore } from './store/useAppStore';
import { currentSnapshot } from './store/useAppStore';
import { exportJSON, downloadFile, saveSnapshot } from './store/persistence';
import { DEFAULT_PANEL_WIDTH } from './store/defaults';

export default function App() {
  const activePanel = useAppStore((s) => s.activePanel);
  const panelOpen = useAppStore((s) => s.panelOpen);
  const panelWidth = useAppStore((s) => s.panelWidth);
  const keyboardOpen = useAppStore((s) => s.keyboardOpen);
  const resolvedTheme = useAppStore((s) => s.resolvedTheme);
  const settings = useAppStore((s) => s.settings);
  const setPanelWidth = useAppStore((s) => s.setPanelWidth);
  const setResolvedTheme = useAppStore((s) => s.setResolvedTheme);
  const openHelp = useAppStore((s) => s.openHelp);
  const openPalette = useAppStore((s) => s.openPalette);
  const undo = useAppStore((s) => s.undo);
  const redo = useAppStore((s) => s.redo);
  const zoomIn = useAppStore((s) => s.zoomIn);
  const zoomOut = useAppStore((s) => s.zoomOut);
  const resetView = useAppStore((s) => s.resetView);
  const resizingRef = useRef(false);

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', resolvedTheme === 'dark' ? '#0f1117' : '#f7f7fb');
  }, [resolvedTheme]);

  useEffect(() => {
    if (settings.theme !== 'system' || typeof window.matchMedia !== 'function') return undefined;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => setResolvedTheme(media.matches ? 'dark' : 'light');
    media.addEventListener('change', handler);
    return () => media.removeEventListener('change', handler);
  }, [settings.theme, setResolvedTheme]);

  useEffect(() => {
    let timer = 0;
    let lastSignature = '';
    const unsubscribe = useAppStore.subscribe(() => {
      const state = useAppStore.getState();
      const signature = JSON.stringify({
        objects: state.objects,
        settings: state.settings,
        viewport: state.viewport,
        panelWidth: state.panelWidth,
        keyboardOpen: state.keyboardOpen,
      });
      if (signature === lastSignature) return;
      lastSignature = signature;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        saveSnapshot(currentSnapshot());
        useAppStore.getState().markSaved();
      }, 450);
    });
    const onBeforeUnload = () => saveSnapshot(currentSnapshot());
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const typing = Boolean(target.closest('input, textarea, select, [contenteditable=true]'));
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        openPalette();
      } else if (mod && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (mod && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
      } else if (mod && event.key.toLowerCase() === 's') {
        event.preventDefault();
        downloadFile(
          `graphcalc-${new Date().toISOString().slice(0, 10)}.json`,
          exportJSON(currentSnapshot()),
          'application/json',
        );
        useAppStore.getState().showToast('Construction downloaded.', 'success');
      } else if (event.key === 'F1') {
        event.preventDefault();
        openHelp();
      } else if (!typing && !mod && (event.key === '+' || event.key === '=')) {
        zoomIn();
      } else if (!typing && !mod && event.key === '-') {
        zoomOut();
      } else if (!typing && !mod && event.key === '0') {
        resetView();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openPalette, undo, redo, openHelp, zoomIn, zoomOut, resetView]);

  const startResize = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    resizingRef.current = true;
    const startX = event.clientX;
    const startWidth = panelWidth;
    const move = (moveEvent: PointerEvent) => {
      if (!resizingRef.current) return;
      setPanelWidth(startWidth + moveEvent.clientX - startX);
    };
    const up = () => {
      resizingRef.current = false;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('is-resizing');
    };
    document.body.classList.add('is-resizing');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const renderPanel = () => {
    switch (activePanel) {
      case 'tools':
        return <ToolsPanel />;
      case 'table':
        return <TablePanel />;
      case 'analyze':
        return <AnalyzePanel />;
      case 'algebra':
      default:
        return <AlgebraPanel />;
    }
  };

  return (
    <div className={`app-shell ${settings.animations ? 'animations' : 'no-animations'}`}>
      <Header />
      <div className="app-main">
        <IconRail />
        <div
          className={`workspace ${panelOpen ? 'panel-open' : 'panel-closed'}`}
          style={{ '--panel-width': `${panelWidth}px` } as React.CSSProperties}
        >
          {panelOpen && renderPanel()}
          {panelOpen && (
            <div
              className="panel-resizer"
              onPointerDown={startResize}
              onDoubleClick={() => setPanelWidth(DEFAULT_PANEL_WIDTH)}
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize algebra panel"
              title="Drag to resize · double-click to reset"
            />
          )}
          <GraphicsView />
        </div>
      </div>
      {keyboardOpen && <MathKeyboard />}
      <SettingsSheet />
      <CommandPalette />
      <HelpDialog />
      <Toast />
    </div>
  );
}
