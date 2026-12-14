import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CircleHelp,
  Command,
  Download,
  Grid2x2,
  Keyboard,
  ListTree,
  Moon,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Table2,
  Trash2,
  Undo2,
  Wrench,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { COMMAND_NAMES, lookupCommand } from '../core/commandSpecs';
import { emitMathInput } from '../core/keyboardBus';
import { downloadDataUrl } from '../store/persistence';
import { formatValue } from '../core/format';

interface PaletteAction {
  id: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  run: () => void;
}

export default function CommandPalette() {
  const open = useAppStore((s) => s.paletteOpen);
  const closePalette = useAppStore((s) => s.closePalette);
  const objects = useAppStore((s) => s.objects);
  const resolved = useAppStore((s) => s.resolved);
  const settings = useAppStore((s) => s.settings);
  const select = useAppStore((s) => s.select);
  const setActivePanel = useAppStore((s) => s.setActivePanel);
  const setPanelOpen = useAppStore((s) => s.setPanelOpen);
  const openSettings = useAppStore((s) => s.openSettings);
  const openHelp = useAppStore((s) => s.openHelp);
  const setSettings = useAppStore((s) => s.setSettings);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const resetView = useAppStore((s) => s.resetView);
  const undo = useAppStore((s) => s.undo);
  const redo = useAppStore((s) => s.redo);
  const canvasExport = useAppStore((s) => s.canvasExport);
  const showToast = useAppStore((s) => s.showToast);
  const setActiveTool = useAppStore((s) => s.setActiveTool);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActive(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const actions = useMemo<PaletteAction[]>(() => {
    const base: PaletteAction[] = [
      {
        id: 'panel-algebra',
        label: 'Open Algebra',
        hint: 'Panel',
        icon: <ListTree size={17} />,
        run: () => { setActivePanel('algebra'); setPanelOpen(true); },
      },
      {
        id: 'panel-tools',
        label: 'Open Tools',
        hint: 'Panel',
        icon: <Wrench size={17} />,
        run: () => { setActivePanel('tools'); setPanelOpen(true); },
      },
      {
        id: 'panel-table',
        label: 'Open Table of Values',
        hint: 'Panel',
        icon: <Table2 size={17} />,
        run: () => { setActivePanel('table'); setPanelOpen(true); },
      },
      {
        id: 'panel-analyze',
        label: 'Open Analyze',
        hint: 'Panel',
        icon: <Sparkles size={17} />,
        run: () => { setActivePanel('analyze'); setPanelOpen(true); },
      },
      {
        id: 'settings',
        label: 'Open Settings',
        hint: 'Preferences',
        icon: <Settings size={17} />,
        run: () => openSettings('general'),
      },
      {
        id: 'help',
        label: 'Help & Keyboard Shortcuts',
        hint: 'F1',
        icon: <CircleHelp size={17} />,
        run: openHelp,
      },
      {
        id: 'theme',
        label: settings.theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        hint: 'Theme',
        icon: <Moon size={17} />,
        run: toggleTheme,
      },
      {
        id: 'grid',
        label: settings.grid ? 'Hide Grid' : 'Show Grid',
        hint: 'Graphics',
        icon: <Grid2x2 size={17} />,
        run: () => setSettings({ grid: !settings.grid }),
      },
      {
        id: 'keyboard',
        label: 'Toggle Math Keyboard',
        hint: 'Input',
        icon: <Keyboard size={17} />,
        run: () => useAppStore.getState().toggleKeyboard(),
      },
      {
        id: 'reset-view',
        label: 'Reset Graphics View',
        hint: 'View',
        icon: <RotateCcw size={17} />,
        run: resetView,
      },
      {
        id: 'undo',
        label: 'Undo',
        hint: 'Ctrl Z',
        icon: <Undo2 size={17} />,
        run: undo,
      },
      {
        id: 'export-png',
        label: 'Export Graphics as PNG',
        hint: 'Export',
        icon: <Download size={17} />,
        run: () => {
          const data = canvasExport?.();
          if (!data) {
            showToast('Graphics are not ready yet.', 'error');
            return;
          }
          downloadDataUrl(`graphcalc-${Date.now()}.png`, data);
          showToast('PNG exported.', 'success');
        },
      },
      {
        id: 'delete-selected',
        label: 'Delete Selected Objects',
        hint: 'Del',
        icon: <Trash2 size={17} />,
        run: () => useAppStore.getState().removeSelected(),
      },
    ];

    for (const obj of objects) {
      const value = resolved[obj.label]?.value;
      base.push({
        id: `object-${obj.id}`,
        label: obj.label,
        hint: value ? formatValue(value, settings) : obj.kind,
        icon: <span className="palette-kind-dot" style={{ background: obj.color }} />,
        run: () => {
          select(obj.label);
          setActivePanel('algebra');
          setPanelOpen(true);
        },
      });
    }

    for (const name of COMMAND_NAMES.slice(0, 18)) {
      const info = lookupCommand(name);
      base.push({
        id: `command-${name}`,
        label: `Insert ${name}(`,
        hint: info?.description ?? 'Command',
        icon: <Command size={17} />,
        run: () => {
          setActivePanel('algebra');
          setPanelOpen(true);
          setTimeout(() => emitMathInput('insert', `${name}(`), 60);
        },
      });
    }

    base.push({
      id: 'new-point',
      label: 'Add a point',
      hint: 'Tool',
      icon: <Plus size={17} />,
      run: () => setActiveTool('point'),
    });

    return base;
  }, [
    objects, resolved, settings, select, setActivePanel, setPanelOpen, openSettings,
    openHelp, toggleTheme, setSettings, resetView, undo, canvasExport, showToast, setActiveTool,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 16);
    return actions
      .filter((action) => `${action.label} ${action.hint ?? ''}`.toLowerCase().includes(q))
      .slice(0, 24);
  }, [actions, query]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePalette();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActive((index) => (filtered.length === 0 ? 0 : (index + 1) % filtered.length));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActive((index) => (filtered.length === 0 ? 0 : (index - 1 + filtered.length) % filtered.length));
      } else if (event.key === 'Enter') {
        event.preventDefault();
        const action = filtered[active];
        if (action) {
          action.run();
          closePalette();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, filtered, active, closePalette]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>('.palette-item.is-active');
    el?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  if (!open) return null;

  return (
    <div className="palette-layer" role="presentation" onPointerDown={(event) => {
      if (event.target === event.currentTarget) closePalette();
    }}>
      <div className="command-palette" role="dialog" aria-modal="true" aria-label="Command palette">
        <div className="palette-search">
          <Search size={18} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search commands, objects, or panels…"
            aria-label="Search commands"
            spellCheck={false}
          />
          <kbd>Esc</kbd>
        </div>
        <div className="palette-list" ref={listRef} role="listbox">
          {filtered.length === 0 && (
            <div className="palette-empty">No matching commands.</div>
          )}
          {filtered.map((action, index) => (
            <button
              key={action.id}
              type="button"
              role="option"
              aria-selected={index === active}
              className={`palette-item ${index === active ? 'is-active' : ''}`}
              onMouseEnter={() => setActive(index)}
              onClick={() => {
                action.run();
                closePalette();
              }}
            >
              <span className="palette-item-icon">{action.icon}</span>
              <span className="palette-item-label">{action.label}</span>
              {action.hint && <span className="palette-item-hint">{action.hint}</span>}
            </button>
          ))}
        </div>
        <div className="palette-footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> navigate</span>
          <span><kbd>↵</kbd> run</span>
          <span><kbd>Esc</kbd> close</span>
        </div>
      </div>
    </div>
  );
}
