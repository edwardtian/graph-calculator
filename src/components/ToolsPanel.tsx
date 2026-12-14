import { PanelLeftClose } from 'lucide-react';
import { TOOLS, TOOL_BY_ID, TOOL_CATEGORIES } from '../core/tools';
import { useAppStore } from '../store/useAppStore';
import ToolIcon from './ToolIcon';

export default function ToolsPanel() {
  const activeTool = useAppStore((s) => s.activeTool);
  const setActiveTool = useAppStore((s) => s.setActiveTool);
  const setPanelOpen = useAppStore((s) => s.setPanelOpen);
  const active = TOOL_BY_ID[activeTool];

  const choose = (id: typeof activeTool) => {
    setActiveTool(id);
    if (window.matchMedia('(max-width: 900px)').matches) setPanelOpen(false);
  };

  return (
    <aside className="side-panel tools-panel" aria-label="Tools">
      <div className="panel-header">
        <div className="panel-title">
          <span>Tools</span>
          <span className="panel-count">{TOOLS.length}</span>
        </div>
        <button
          type="button"
          className="icon-btn tiny"
          onClick={() => setPanelOpen(false)}
          aria-label="Close panel"
          title="Close panel"
        >
          <PanelLeftClose size={16} />
        </button>
      </div>
      <div className="panel-scroll">
        <div className="active-tool-card">
          <div className="active-tool-icon"><ToolIcon tool={activeTool} size={22} /></div>
          <div>
            <div className="active-tool-name">{active.label}</div>
            <div className="active-tool-hint">{active.hint}</div>
          </div>
        </div>

        {TOOL_CATEGORIES.map((category) => {
          const tools = TOOLS.filter((tool) => tool.category === category);
          if (tools.length === 0) return null;
          return (
            <section key={category} className="tools-section">
              <h3>{category}</h3>
              <div className="tools-grid">
                {tools.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    className={`tool-tile ${activeTool === tool.id ? 'is-active' : ''}`}
                    onClick={() => choose(tool.id)}
                    title={tool.hint}
                    aria-pressed={activeTool === tool.id}
                  >
                    <span className="tool-tile-icon"><ToolIcon tool={tool.id} /></span>
                    <span className="tool-tile-label">{tool.label}</span>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <div className="panel-footer tools-footer">
        <span className="tool-esc-hint"><kbd>Esc</kbd> returns to Move</span>
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={() => setActiveTool('move')}
        >
          Done
        </button>
      </div>
    </aside>
  );
}
