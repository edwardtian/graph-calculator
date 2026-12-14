import { useEffect, useState } from 'react';
import {
  BookOpen,
  Command,
  FunctionSquare,
  Keyboard,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { COMMAND_NAMES, lookupCommand } from '../core/commandSpecs';
import { EXAMPLES } from '../core/tools';

type HelpTab = 'start' | 'commands' | 'shortcuts';

export default function HelpDialog() {
  const open = useAppStore((s) => s.helpOpen);
  const closeHelp = useAppStore((s) => s.closeHelp);
  const addInput = useAppStore((s) => s.addInput);
  const showToast = useAppStore((s) => s.showToast);
  const setActivePanel = useAppStore((s) => s.setActivePanel);
  const setPanelOpen = useAppStore((s) => s.setPanelOpen);
  const [tab, setTab] = useState<HelpTab>('start');

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeHelp();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, closeHelp]);

  if (!open) return null;

  const add = (input: string) => {
    const result = addInput(input);
    if (!result.ok) {
      showToast(result.error ?? 'Could not add that example.', 'error');
      return;
    }
    setActivePanel('algebra');
    setPanelOpen(true);
    showToast('Example added to the construction.', 'success');
  };

  return (
    <div className="modal-layer" role="presentation" onPointerDown={(event) => {
      if (event.target === event.currentTarget) closeHelp();
    }}>
      <div className="help-dialog" role="dialog" aria-modal="true" aria-label="Help">
        <div className="help-header">
          <div className="help-title">
            <div className="help-logo"><FunctionSquare size={22} /></div>
            <div>
              <h2>GraphCalc Help</h2>
              <p>A local, hackable graphing calculator inspired by GeoGebra.</p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={closeHelp} aria-label="Close help">
            <X size={20} />
          </button>
        </div>

        <div className="help-tabs" role="tablist">
          <button type="button" className={tab === 'start' ? 'is-active' : ''} onClick={() => setTab('start')}>
            <BookOpen size={15} /> Quick start
          </button>
          <button type="button" className={tab === 'commands' ? 'is-active' : ''} onClick={() => setTab('commands')}>
            <Command size={15} /> Commands
          </button>
          <button type="button" className={tab === 'shortcuts' ? 'is-active' : ''} onClick={() => setTab('shortcuts')}>
            <Keyboard size={15} /> Shortcuts
          </button>
        </div>

        <div className="help-body">
          {tab === 'start' && (
            <>
              <section className="help-section">
                <h3>Type maths, get a graph</h3>
                <p>
                  Use the Algebra input for functions, equations, points, sliders, and commands.
                  Implicit multiplication is supported, so <code>2x</code>, <code>x(x+1)</code>,
                  and <code>sin(x)cos(x)</code> all work.
                </p>
                <div className="help-examples">
                  {EXAMPLES.map((example) => (
                    <button key={example.input} type="button" className="help-example" onClick={() => add(example.input)}>
                      <span className="help-example-input">{example.input}</span>
                      <span className="help-example-label">{example.label}</span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="help-section">
                <h3>Things to try</h3>
                <div className="help-cards">
                  <div className="help-card">
                    <strong>Dependent objects</strong>
                    <span>Create <code>a = 1</code>, then <code>f(x) = a x²</code>. Drag the slider and watch the curve follow.</span>
                  </div>
                  <div className="help-card">
                    <strong>Geometry tools</strong>
                    <span>Open <em>Tools</em> and construct segments, circles, midpoints, perpendiculars, and angles.</span>
                  </div>
                  <div className="help-card">
                    <strong>Analyze</strong>
                    <span>Select a function and open <em>Analyze</em> for roots, extrema, symmetry, derivatives, and integrals.</span>
                  </div>
                  <div className="help-card">
                    <strong>Share & export</strong>
                    <span>Copy a share link, export a PNG, or download the construction as JSON from the header.</span>
                  </div>
                </div>
              </section>

              <section className="help-section">
                <h3>About this clone</h3>
                <p className="help-about">
                  GraphCalc is a from-scratch React + TypeScript app. It takes the interaction model
                  of GeoGebra's Calculator Suite — algebra view, graphics view, tools, math keyboard,
                  and settings — and keeps the entire stack local and editable. The math engine is
                  powered by mathjs, plotting is done with Canvas 2D, and the UI is built with React.
                </p>
              </section>
            </>
          )}

          {tab === 'commands' && (
            <section className="help-section">
              <h3>Supported commands</h3>
              <p>Commands can be typed directly or created with tools. Arguments can be object labels or coordinates.</p>
              <div className="command-table">
                {COMMAND_NAMES.map((name) => {
                  const info = lookupCommand(name);
                  if (!info) return null;
                  return (
                    <div key={name} className="command-row">
                      <code>{info.example}</code>
                      <span>{info.description}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {tab === 'shortcuts' && (
            <section className="help-section">
              <h3>Keyboard shortcuts</h3>
              <div className="shortcut-grid">
                <div><kbd>Ctrl</kbd><kbd>K</kbd><span>Command palette</span></div>
                <div><kbd>Ctrl</kbd><kbd>Z</kbd><span>Undo</span></div>
                <div><kbd>Ctrl</kbd><kbd>Shift</kbd><kbd>Z</kbd><span>Redo</span></div>
                <div><kbd>Ctrl</kbd><kbd>S</kbd><span>Download JSON</span></div>
                <div><kbd>Enter</kbd><span>Evaluate input / finish polygon</span></div>
                <div><kbd>Esc</kbd><span>Cancel tool or clear selection</span></div>
                <div><kbd>Del</kbd><span>Delete selected objects</span></div>
                <div><kbd>+</kbd><span>Zoom in</span></div>
                <div><kbd>−</kbd><span>Zoom out</span></div>
                <div><kbd>0</kbd><span>Reset view</span></div>
                <div><kbd>F1</kbd><span>Open help</span></div>
                <div><kbd>Shift</kbd><span>Click to multi-select</span></div>
              </div>
              <p className="help-about">
                On touch devices, use one finger to pan and two fingers to pinch-zoom. Drag a free
                point to move it; dependent points update automatically.
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
