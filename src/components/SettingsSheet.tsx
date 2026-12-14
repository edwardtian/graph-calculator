import { useEffect, useState } from 'react';
import {
  Grid2x2,
  Keyboard,
  Monitor,
  Moon,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { SettingsTab } from '../store/useAppStore';

function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <label className="toggle-row">
      <span className="toggle-copy">
        <span className="toggle-label">{label}</span>
        {description && <span className="toggle-desc">{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className={`switch ${checked ? 'is-on' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className="switch-thumb" />
      </button>
    </label>
  );
}

const TABS: { id: SettingsTab; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'algebra', label: 'Algebra' },
  { id: 'graphics', label: 'Graphics' },
];

export default function SettingsSheet() {
  const open = useAppStore((s) => s.settingsOpen);
  const tab = useAppStore((s) => s.settingsTab);
  const settings = useAppStore((s) => s.settings);
  const viewport = useAppStore((s) => s.viewport);
  const closeSettings = useAppStore((s) => s.closeSettings);
  const setSettings = useAppStore((s) => s.setSettings);
  const resetSettings = useAppStore((s) => s.resetSettings);
  const setViewport = useAppStore((s) => s.setViewport);
  const resetView = useAppStore((s) => s.resetView);
  const showToast = useAppStore((s) => s.showToast);
  const rounded = (n: number) => Number(n.toFixed(4));
  const [bounds, setBounds] = useState({
    xMin: rounded(viewport.xMin),
    xMax: rounded(viewport.xMax),
    yMin: rounded(viewport.yMin),
    yMax: rounded(viewport.yMax),
  });

  useEffect(() => {
    if (open) {
      setBounds({
        xMin: rounded(viewport.xMin),
        xMax: rounded(viewport.xMax),
        yMin: rounded(viewport.yMin),
        yMax: rounded(viewport.yMax),
      });
    }
  }, [open, viewport]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeSettings();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, closeSettings]);

  if (!open) return null;

  const applyBounds = () => {
    if (![bounds.xMin, bounds.xMax, bounds.yMin, bounds.yMax].every(Number.isFinite)
      || bounds.xMax <= bounds.xMin || bounds.yMax <= bounds.yMin) {
      showToast('The view bounds are not valid.', 'error');
      return;
    }
    setViewport(bounds);
    showToast('Graphics bounds updated.', 'success');
  };

  return (
    <div className="sheet-layer" role="presentation" onPointerDown={(event) => {
      if (event.target === event.currentTarget) closeSettings();
    }}>
      <aside className="settings-sheet" role="dialog" aria-modal="true" aria-label="Settings">
        <div className="sheet-header">
          <div>
            <h2>Settings</h2>
            <p>Make the calculator yours. Changes are saved locally.</p>
          </div>
          <button type="button" className="icon-btn" onClick={closeSettings} aria-label="Close settings">
            <X size={20} />
          </button>
        </div>

        <div className="settings-tabs" role="tablist">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`settings-tab ${tab === item.id ? 'is-active' : ''}`}
              onClick={() => useAppStore.setState({ settingsTab: item.id })}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="settings-body">
          {tab === 'general' && (
            <>
              <section className="settings-section">
                <h3>Appearance</h3>
                <div className="theme-choices">
                  {[
                    { id: 'light', label: 'Light', icon: Sun },
                    { id: 'dark', label: 'Dark', icon: Moon },
                    { id: 'system', label: 'System', icon: Monitor },
                  ].map((choice) => {
                    const Icon = choice.icon;
                    return (
                      <button
                        key={choice.id}
                        type="button"
                        className={`theme-choice ${settings.theme === choice.id ? 'is-active' : ''}`}
                        onClick={() => setSettings({ theme: choice.id as typeof settings.theme })}
                      >
                        <Icon size={18} />
                        <span>{choice.label}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="settings-section">
                <h3>Input & behaviour</h3>
                <Toggle
                  label="Show math keyboard"
                  description="Open the on-screen keyboard when the app starts."
                  checked={settings.showKeyboard}
                  onChange={(value) => setSettings({ showKeyboard: value })}
                />
                <Toggle
                  label="Animations"
                  description="Animate panels and overlays."
                  checked={settings.animations}
                  onChange={(value) => setSettings({ animations: value })}
                />
                <div className="field-row">
                  <label className="field">
                    <span>Angle unit</span>
                    <select
                      value={settings.angleUnit}
                      onChange={(event) => setSettings({ angleUnit: event.target.value as typeof settings.angleUnit })}
                    >
                      <option value="radians">Radians</option>
                      <option value="degrees">Degrees</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Decimal places</span>
                    <select
                      value={settings.rounding}
                      onChange={(event) => setSettings({ rounding: Number(event.target.value) })}
                    >
                      {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="field">
                  <span>Point capturing</span>
                  <select
                    value={settings.pointCapturing}
                    onChange={(event) => setSettings({ pointCapturing: event.target.value as typeof settings.pointCapturing })}
                  >
                    <option value="none">Free</option>
                    <option value="grid">Snap to grid</option>
                  </select>
                </label>
              </section>

              <section className="settings-section">
                <h3>Reset</h3>
                <button type="button" className="btn btn-ghost btn-small" onClick={resetSettings}>
                  <RotateCcw size={15} /> Restore default settings
                </button>
              </section>
            </>
          )}

          {tab === 'algebra' && (
            <>
              <section className="settings-section">
                <h3>Algebra panel</h3>
                <label className="field">
                  <span>Display style</span>
                  <select
                    value={settings.algebraStyle}
                    onChange={(event) => setSettings({ algebraStyle: event.target.value as typeof settings.algebraStyle })}
                  >
                    <option value="both">Definition and value</option>
                    <option value="definition">Definition only</option>
                    <option value="value">Value only</option>
                  </select>
                </label>
                <label className="field">
                  <span>Sort objects by</span>
                  <select
                    value={settings.sortMode}
                    onChange={(event) => setSettings({ sortMode: event.target.value as typeof settings.sortMode })}
                  >
                    <option value="type">Type (recommended)</option>
                    <option value="construction">Construction order</option>
                    <option value="dependency">Dependency order</option>
                  </select>
                </label>
                <Toggle
                  label="Show auxiliary objects"
                  description="Include helper objects created by tools."
                  checked={settings.showAuxiliary}
                  onChange={(value) => setSettings({ showAuxiliary: value })}
                />
                <Toggle
                  label="Show sliders on the graphics view"
                  description="New free numbers get an interactive slider."
                  checked={settings.showSliderInGraphics}
                  onChange={(value) => setSettings({ showSliderInGraphics: value })}
                />
              </section>

              <section className="settings-section">
                <h3>Shortcuts</h3>
                <div className="shortcut-list">
                  <div><kbd>Ctrl</kbd><kbd>Z</kbd><span>Undo</span></div>
                  <div><kbd>Ctrl</kbd><kbd>Shift</kbd><kbd>Z</kbd><span>Redo</span></div>
                  <div><kbd>Ctrl</kbd><kbd>K</kbd><span>Command palette</span></div>
                  <div><kbd>Del</kbd><span>Delete selection</span></div>
                  <div><kbd>Esc</kbd><span>Cancel tool</span></div>
                  <div><kbd>F1</kbd><span>Help</span></div>
                </div>
              </section>
            </>
          )}

          {tab === 'graphics' && (
            <>
              <section className="settings-section">
                <h3>Grid & axes</h3>
                <Toggle
                  label="Grid"
                  description="Show the coordinate grid."
                  checked={settings.grid}
                  onChange={(value) => setSettings({ grid: value })}
                />
                <Toggle
                  label="Minor grid"
                  description="Show the finer subdivisions."
                  checked={settings.minorGrid}
                  onChange={(value) => setSettings({ minorGrid: value })}
                />
                <Toggle
                  label="Axes"
                  checked={settings.axes}
                  onChange={(value) => setSettings({ axes: value })}
                />
                <Toggle
                  label="Axis labels"
                  checked={settings.axisLabels}
                  onChange={(value) => setSettings({ axisLabels: value })}
                />
                <Toggle
                  label="Coordinate readout"
                  description="Show live coordinates in the status bar."
                  checked={settings.showCoordinates}
                  onChange={(value) => setSettings({ showCoordinates: value })}
                />
              </section>

              <section className="settings-section">
                <h3>Visible bounds</h3>
                <p className="settings-help">
                  Set the exact world coordinates of the graphics viewport.
                </p>
                <div className="field-row">
                  <label className="field">
                    <span>x-min</span>
                    <input type="number" value={bounds.xMin} onChange={(event) => setBounds({ ...bounds, xMin: Number(event.target.value) })} />
                  </label>
                  <label className="field">
                    <span>x-max</span>
                    <input type="number" value={bounds.xMax} onChange={(event) => setBounds({ ...bounds, xMax: Number(event.target.value) })} />
                  </label>
                </div>
                <div className="field-row">
                  <label className="field">
                    <span>y-min</span>
                    <input type="number" value={bounds.yMin} onChange={(event) => setBounds({ ...bounds, yMin: Number(event.target.value) })} />
                  </label>
                  <label className="field">
                    <span>y-max</span>
                    <input type="number" value={bounds.yMax} onChange={(event) => setBounds({ ...bounds, yMax: Number(event.target.value) })} />
                  </label>
                </div>
                <div className="settings-actions">
                  <button type="button" className="btn btn-primary btn-small" onClick={applyBounds}>
                    Apply bounds
                  </button>
                  <button type="button" className="btn btn-ghost btn-small" onClick={resetView}>
                    <RotateCcw size={14} /> Reset view
                  </button>
                </div>
              </section>

              <section className="settings-section">
                <h3>About this view</h3>
                <div className="settings-meta">
                  <div><Grid2x2 size={15} /><span>Cartesian projection</span></div>
                  <div><SlidersHorizontal size={15} /><span>Adaptive 1-2-5 grid</span></div>
                  <div><Keyboard size={15} /><span>Keyboard shortcuts enabled</span></div>
                </div>
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
