import { useRef } from 'react';
import {
  Check,
  ChevronDown,
  CircleHelp,
  Command,
  Download,
  FileJson,
  FilePlus2,
  FunctionSquare,
  Image,
  Keyboard,
  Menu,
  Moon,
  Redo2,
  Settings,
  Share2,
  Sparkles,
  Sun,
  Table2,
  Undo2,
  Upload,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  encodeShareState,
  exportJSON,
  importJSON,
  downloadDataUrl,
  downloadFile,
} from '../store/persistence';
import { currentSnapshot } from '../store/useAppStore';
import Dropdown, { MenuItem, MenuSeparator } from './Dropdown';
import type { PanelId } from '../store/useAppStore';

function Logo() {
  return (
    <svg className="logo-mark" viewBox="0 0 40 40" role="img" aria-label="GraphCalc logo">
      <rect x="1" y="1" width="38" height="38" rx="11" fill="currentColor" opacity="0.12" />
      <path
        d="M8 28c5.5 0 7-17 13-17s7.5 17 11 17"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path d="M8 20h24" stroke="currentColor" strokeWidth="1.4" opacity="0.35" />
      <circle cx="21" cy="11" r="2.8" fill="currentColor" />
    </svg>
  );
}

const PANELS: { id: PanelId; label: string; icon: typeof FunctionSquare }[] = [
  { id: 'algebra', label: 'Graphing', icon: FunctionSquare },
  { id: 'table', label: 'Table of values', icon: Table2 },
  { id: 'analyze', label: 'Analyze', icon: Sparkles },
];

export default function Header() {
  const objects = useAppStore((s) => s.objects);
  const activePanel = useAppStore((s) => s.activePanel);
  const panelOpen = useAppStore((s) => s.panelOpen);
  const past = useAppStore((s) => s.past);
  const future = useAppStore((s) => s.future);
  const keyboardOpen = useAppStore((s) => s.keyboardOpen);
  const resolvedTheme = useAppStore((s) => s.resolvedTheme);
  const savedAt = useAppStore((s) => s.savedAt);
  const undo = useAppStore((s) => s.undo);
  const redo = useAppStore((s) => s.redo);
  const togglePanel = useAppStore((s) => s.togglePanel);
  const setActivePanel = useAppStore((s) => s.setActivePanel);
  const setPanelOpen = useAppStore((s) => s.setPanelOpen);
  const toggleKeyboard = useAppStore((s) => s.toggleKeyboard);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const openSettings = useAppStore((s) => s.openSettings);
  const openHelp = useAppStore((s) => s.openHelp);
  const openPalette = useAppStore((s) => s.openPalette);
  const showToast = useAppStore((s) => s.showToast);
  const loadSnapshot = useAppStore((s) => s.loadSnapshot);
  const newConstruction = useAppStore((s) => s.newConstruction);
  const canvasExport = useAppStore((s) => s.canvasExport);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const active = PANELS.find((panel) => panel.id === activePanel) ?? PANELS[0];
  const ActiveIcon = active.icon;

  const choosePanel = (id: PanelId) => {
    setActivePanel(id);
    setPanelOpen(true);
  };

  const copyShareLink = async () => {
    try {
      const encoded = encodeShareState(currentSnapshot());
      const url = `${window.location.origin}${window.location.pathname}?state=${encoded}`;
      await navigator.clipboard.writeText(url);
      showToast('Share link copied to the clipboard.', 'success');
    } catch {
      showToast('Could not access the clipboard.', 'error');
    }
  };

  const exportPng = () => {
    const dataUrl = canvasExport?.();
    if (!dataUrl) {
      showToast('The graphics view is not ready yet.', 'error');
      return;
    }
    downloadDataUrl(`graphcalc-${new Date().toISOString().slice(0, 10)}.png`, dataUrl);
    showToast('PNG exported.', 'success');
  };

  const exportJson = () => {
    downloadFile(
      `graphcalc-${new Date().toISOString().slice(0, 10)}.json`,
      exportJSON(currentSnapshot()),
      'application/json',
    );
    showToast('Construction exported as JSON.', 'success');
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const snapshot = importJSON(text);
    if (!snapshot) {
      showToast('That file is not a valid GraphCalc construction.', 'error');
      return;
    }
    loadSnapshot(snapshot);
    showToast('Construction imported.', 'success');
  };

  return (
    <header className="app-header">
      <div className="header-left">
        <button
          type="button"
          className="icon-btn header-menu-btn"
          onClick={togglePanel}
          aria-label={panelOpen ? 'Close side panel' : 'Open side panel'}
          title={panelOpen ? 'Close side panel' : 'Open side panel'}
        >
          <Menu size={20} />
        </button>
        <div className="brand">
          <Logo />
          <div className="brand-copy">
            <span className="brand-name">GraphCalc</span>
            <span className="brand-sub">Calculator Suite</span>
          </div>
        </div>
        <Dropdown
          className="perspective"
          trigger={(
            <button type="button" className="perspective-pill" aria-label="Choose perspective">
              <ActiveIcon size={16} />
              <span>{active.label}</span>
              <ChevronDown size={14} className="muted" />
            </button>
          )}
        >
          {(close) => (
            <>
              <div className="menu-heading">Perspective</div>
              {PANELS.map((panel) => {
                const Icon = panel.icon;
                return (
                  <button
                    key={panel.id}
                    type="button"
                    className="menu-item"
                    onClick={() => {
                      choosePanel(panel.id);
                      close();
                    }}
                  >
                    <span className="menu-item-icon"><Icon size={16} /></span>
                    <span className="menu-item-label">{panel.label}</span>
                    {activePanel === panel.id && <Check size={15} className="menu-check" />}
                  </button>
                );
              })}
              <MenuSeparator />
              <MenuItem
                icon={<Command size={16} />}
                label="Command palette"
                shortcut="Ctrl K"
                onClick={() => {
                  openPalette();
                  close();
                }}
              />
            </>
          )}
        </Dropdown>
      </div>

      <div className="header-actions">
        <div className="header-group">
          <button
            type="button"
            className="icon-btn"
            onClick={undo}
            disabled={past.length === 0}
            aria-label="Undo"
            title="Undo (Ctrl Z)"
          >
            <Undo2 size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={redo}
            disabled={future.length === 0}
            aria-label="Redo"
            title="Redo (Ctrl Shift Z)"
          >
            <Redo2 size={18} />
          </button>
        </div>
        <div className="header-group header-group-compact-hide">
          <button
            type="button"
            className={`icon-btn ${keyboardOpen ? 'is-active' : ''}`}
            onClick={toggleKeyboard}
            aria-label="Toggle math keyboard"
            title="Math keyboard"
          >
            <Keyboard size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={toggleTheme}
            aria-label="Toggle dark mode"
            title={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {resolvedTheme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={openPalette}
            aria-label="Open command palette"
            title="Command palette (Ctrl K)"
          >
            <Command size={18} />
          </button>
        </div>
        <div className="header-group">
          <button
            type="button"
            className="icon-btn header-hide-sm"
            onClick={copyShareLink}
            aria-label="Copy share link"
            title="Copy share link"
          >
            <Share2 size={18} />
          </button>
          <Dropdown
            align="right"
            trigger={(
              <button type="button" className="btn btn-ghost header-export-btn" aria-label="Export and import">
                <Download size={16} />
                <span className="header-hide-sm">Export</span>
                <ChevronDown size={13} className="muted" />
              </button>
            )}
          >
            {(close) => (
              <>
                <MenuItem
                  icon={<Image size={16} />}
                  label="Export as PNG"
                  onClick={() => {
                    exportPng();
                    close();
                  }}
                />
                <MenuItem
                  icon={<FileJson size={16} />}
                  label="Export construction (JSON)"
                  onClick={() => {
                    exportJson();
                    close();
                  }}
                />
                <MenuItem
                  icon={<Upload size={16} />}
                  label="Import construction…"
                  onClick={() => {
                    fileInputRef.current?.click();
                    close();
                  }}
                />
                <MenuSeparator />
                <MenuItem
                  icon={<FilePlus2 size={16} />}
                  label="New construction"
                  onClick={() => {
                    if (objects.length === 0 || window.confirm('Start a new construction? Your current work is autosaved.')) {
                      newConstruction();
                    }
                    close();
                  }}
                />
                <MenuItem
                  icon={<Share2 size={16} />}
                  label="Copy share link"
                  onClick={() => {
                    copyShareLink();
                    close();
                  }}
                />
              </>
            )}
          </Dropdown>
          <button
            type="button"
            className="icon-btn header-hide-sm"
            onClick={openHelp}
            aria-label="Help and shortcuts"
            title="Help (F1)"
          >
            <CircleHelp size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => openSettings('general')}
            aria-label="Settings"
            title="Settings"
          >
            <Settings size={18} />
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="visually-hidden"
        onChange={(event) => {
          void importFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <span className="header-save" title={savedAt ? new Date(savedAt).toLocaleTimeString() : 'Autosave'}>
        {savedAt ? 'Saved' : 'Autosave'}
      </span>
    </header>
  );
}
