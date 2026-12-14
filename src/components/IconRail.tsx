import {
  CircleHelp,
  Compass,
  ListTree,
  Settings,
  Sparkles,
  Table2,
} from 'lucide-react';
import { useAppStore, type PanelId } from '../store/useAppStore';

const ITEMS: { id: PanelId; label: string; icon: typeof ListTree }[] = [
  { id: 'algebra', label: 'Algebra', icon: ListTree },
  { id: 'tools', label: 'Tools', icon: Compass },
  { id: 'table', label: 'Table', icon: Table2 },
  { id: 'analyze', label: 'Analyze', icon: Sparkles },
];

export default function IconRail() {
  const activePanel = useAppStore((s) => s.activePanel);
  const panelOpen = useAppStore((s) => s.panelOpen);
  const setActivePanel = useAppStore((s) => s.setActivePanel);
  const setPanelOpen = useAppStore((s) => s.setPanelOpen);
  const openHelp = useAppStore((s) => s.openHelp);
  const openSettings = useAppStore((s) => s.openSettings);

  const activate = (id: PanelId) => {
    if (panelOpen && activePanel === id) {
      setPanelOpen(false);
    } else {
      setActivePanel(id);
      setPanelOpen(true);
    }
  };

  return (
    <nav className="icon-rail" aria-label="Workspace panels">
      <div className="rail-items">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active = panelOpen && activePanel === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`rail-btn ${active ? 'is-active' : ''}`}
              onClick={() => activate(item.id)}
              aria-label={item.label}
              aria-pressed={active}
              title={item.label}
            >
              <span className="rail-icon"><Icon size={21} strokeWidth={1.8} /></span>
              <span className="rail-label">{item.label}</span>
            </button>
          );
        })}
      </div>
      <div className="rail-items rail-bottom">
        <button
          type="button"
          className="rail-btn"
          onClick={openHelp}
          aria-label="Help"
          title="Help and shortcuts"
        >
          <span className="rail-icon"><CircleHelp size={21} strokeWidth={1.8} /></span>
          <span className="rail-label">Help</span>
        </button>
        <button
          type="button"
          className="rail-btn"
          onClick={() => openSettings('general')}
          aria-label="Settings"
          title="Settings"
        >
          <span className="rail-icon"><Settings size={21} strokeWidth={1.8} /></span>
          <span className="rail-label">Settings</span>
        </button>
      </div>
    </nav>
  );
}
