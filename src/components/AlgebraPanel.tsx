import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, PanelLeftClose, Sparkles } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { EXAMPLES } from '../core/tools';
import { GROUP_ORDER, groupForKind, type ObjectGroup } from '../core/labels';
import type { MathObject } from '../core/types';
import AlgebraInput from './AlgebraInput';
import AlgebraCard from './AlgebraCard';

function EmptyState() {
  const addInput = useAppStore((s) => s.addInput);
  const showToast = useAppStore((s) => s.showToast);

  const add = (input: string) => {
    const result = addInput(input);
    if (!result.ok) showToast(result.error ?? 'Could not add that example.', 'error');
  };

  return (
    <div className="algebra-empty">
      <div className="empty-art" aria-hidden="true">
        <svg viewBox="0 0 200 130">
          <defs>
            <linearGradient id="curveGrad" x1="0" x2="1">
              <stop offset="0" stopColor="#5b4bdb" />
              <stop offset="1" stopColor="#0d9488" />
            </linearGradient>
          </defs>
          <g stroke="currentColor" strokeOpacity="0.14" strokeWidth="1">
            {Array.from({ length: 9 }, (_, i) => (
              <line key={`v${i}`} x1={20 + i * 20} y1="12" x2={20 + i * 20} y2="118" />
            ))}
            {Array.from({ length: 6 }, (_, i) => (
              <line key={`h${i}`} x1="12" y1={18 + i * 20} x2="188" y2={18 + i * 20} />
            ))}
          </g>
          <g stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.4">
            <line x1="12" y1="98" x2="190" y2="98" />
            <line x1="100" y1="10" x2="100" y2="120" />
          </g>
          <path
            d="M20 110c25 0 30-72 58-72 26 0 34 54 52 54 20 0 28-30 48-30"
            fill="none"
            stroke="url(#curveGrad)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="100" cy="38" r="4.5" fill="#5b4bdb" />
          <circle cx="158" cy="62" r="4.5" fill="#0d9488" />
        </svg>
      </div>
      <h2>Start with an expression</h2>
      <p>
        Type a function, equation, point, or slider. Everything is linked and updates live.
      </p>
      <div className="example-chips">
        {EXAMPLES.map((example) => (
          <button
            key={example.input}
            type="button"
            className="example-chip"
            onClick={() => add(example.input)}
            title={example.input}
          >
            <span className="example-label">{example.label}</span>
            <span className="example-input">{example.input}</span>
          </button>
        ))}
      </div>
      <div className="empty-hint">
        <Sparkles size={14} />
        <span>Tip: press <kbd>Ctrl</kbd> <kbd>K</kbd> for commands, or open <strong>Tools</strong> for compass-and-straightedge construction.</span>
      </div>
    </div>
  );
}

export default function AlgebraPanel() {
  const objects = useAppStore((s) => s.objects);
  const resolved = useAppStore((s) => s.resolved);
  const settings = useAppStore((s) => s.settings);
  const setPanelOpen = useAppStore((s) => s.setPanelOpen);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const groups = useMemo(() => {
    let items = [...objects];
    if (!settings.showAuxiliary) items = items.filter((obj) => !obj.auxiliary);
    if (settings.sortMode === 'construction') {
      items.sort((a, b) => a.createdAt - b.createdAt);
      return [{ name: 'Construction', items }];
    }
    if (settings.sortMode === 'dependency') {
      items.sort((a, b) => a.deps.length - b.deps.length || a.createdAt - b.createdAt);
      return [{ name: 'Dependency order', items }];
    }
    const map = new Map<ObjectGroup, MathObject[]>();
    for (const obj of items) {
      const group = groupForKind(obj.kind);
      const list = map.get(group) ?? [];
      list.push(obj);
      map.set(group, list);
    }
    return GROUP_ORDER
      .filter((name) => map.has(name))
      .map((name) => ({
        name,
        items: (map.get(name) ?? []).sort((a, b) => a.createdAt - b.createdAt),
      }));
  }, [objects, settings.sortMode, settings.showAuxiliary]);

  const toggleGroup = (name: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  return (
    <aside className="side-panel algebra-panel" aria-label="Algebra">
      <div className="panel-header">
        <div className="panel-title">
          <span>Algebra</span>
          <span className="panel-count">{objects.length}</span>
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
      <AlgebraInput />
      <div className="panel-scroll">
        {objects.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="algebra-list">
            {groups.map((group) => {
              const isCollapsed = collapsed.has(group.name);
              return (
                <section key={group.name} className="algebra-group">
                  <button
                    type="button"
                    className="group-heading"
                    onClick={() => toggleGroup(group.name)}
                    aria-expanded={!isCollapsed}
                  >
                    {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                    <span>{group.name}</span>
                    <span className="group-count">{group.items.length}</span>
                  </button>
                  {!isCollapsed && (
                    <div className="group-items">
                      {group.items.map((obj) => (
                        <AlgebraCard
                          key={obj.id}
                          object={obj}
                          resolved={resolved[obj.label]}
                          settings={settings}
                        />
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
      <div className="panel-footer">
        <span>{objects.length} object{objects.length === 1 ? '' : 's'}</span>
        <span className="panel-footer-hint">Autosaved locally</span>
      </div>
    </aside>
  );
}
