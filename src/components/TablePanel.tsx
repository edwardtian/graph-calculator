import { useEffect, useMemo, useState } from 'react';
import { Download, PanelLeftClose, Plus, Sparkles, Table2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { tableValues } from '../core/sampling';
import { formatNumber } from '../core/format';
import { downloadFile } from '../store/persistence';
import MathView from './Math';

export default function TablePanel() {
  const objects = useAppStore((s) => s.objects);
  const resolved = useAppStore((s) => s.resolved);
  const viewport = useAppStore((s) => s.viewport);
  const settings = useAppStore((s) => s.settings);
  const addInput = useAppStore((s) => s.addInput);
  const setActivePanel = useAppStore((s) => s.setActivePanel);
  const setPanelOpen = useAppStore((s) => s.setPanelOpen);
  const showToast = useAppStore((s) => s.showToast);

  const functions = useMemo(
    () => objects.filter((obj) => {
      const value = resolved[obj.label]?.value;
      return value && typeof value === 'object' && value.type === 'function';
    }),
    [objects, resolved],
  );

  const [selected, setSelected] = useState(functions[0]?.label ?? '');
  const [start, setStart] = useState(viewport.xMin);
  const [end, setEnd] = useState(viewport.xMax);
  const [step, setStep] = useState(Math.max(0.1, Math.round(((viewport.xMax - viewport.xMin) / 20) * 10) / 10));

  useEffect(() => {
    if (functions.length > 0 && !functions.some((fn) => fn.label === selected)) {
      setSelected(functions[0].label);
    }
  }, [functions, selected]);

  const value = selected ? resolved[selected]?.value : undefined;
  const fn = value && typeof value === 'object' && value.type === 'function' ? value.fn : null;
  const rows = useMemo(
    () => (fn ? tableValues(fn, start, end, step, 120) : []),
    [fn, start, end, step],
  );

  const addPoints = () => {
    const usable = rows.filter((row) => Number.isFinite(row.y)).slice(0, 15);
    if (usable.length === 0) {
      showToast('No finite values to add.', 'error');
      return;
    }
    for (const row of usable) {
      addInput(`(${Number(row.x.toFixed(6))}, ${Number(row.y.toFixed(6))})`);
    }
    showToast(`${usable.length} points added to the construction.`, 'success');
  };

  const exportCsv = () => {
    const csv = ['x,f(x)', ...rows.map((row) => `${row.x},${Number.isFinite(row.y) ? row.y : ''}`)].join('\n');
    downloadFile(`graphcalc-table-${selected || 'values'}.csv`, csv, 'text/csv');
  };

  return (
    <aside className="side-panel table-panel" aria-label="Table of values">
      <div className="panel-header">
        <div className="panel-title">
          <span>Table of Values</span>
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

      {functions.length === 0 ? (
        <div className="panel-empty">
          <div className="panel-empty-icon"><Table2 size={28} /></div>
          <h3>No functions yet</h3>
          <p>Plot a function first, then generate a table of values here.</p>
          <button
            type="button"
            className="btn btn-primary btn-small"
            onClick={() => setActivePanel('algebra')}
          >
            <Plus size={15} /> Add a function
          </button>
        </div>
      ) : (
        <>
          <div className="table-controls">
            <label className="field">
              <span>Function</span>
              <select value={selected} onChange={(event) => setSelected(event.target.value)}>
                {functions.map((obj) => (
                  <option key={obj.id} value={obj.label}>{obj.label}</option>
                ))}
              </select>
            </label>
            {selected && resolved[selected] && (
              <div className="table-formula">
                <MathView latex={resolved[selected].latex} />
              </div>
            )}
            <div className="field-row">
              <label className="field">
                <span>Start</span>
                <input
                  type="number"
                  value={start}
                  onChange={(event) => setStart(Number(event.target.value))}
                />
              </label>
              <label className="field">
                <span>End</span>
                <input
                  type="number"
                  value={end}
                  onChange={(event) => setEnd(Number(event.target.value))}
                />
              </label>
              <label className="field">
                <span>Step</span>
                <input
                  type="number"
                  min={0.01}
                  value={step}
                  onChange={(event) => setStep(Number(event.target.value))}
                />
              </label>
            </div>
          </div>

          <div className="panel-scroll table-scroll">
            <table className="value-table">
              <thead>
                <tr>
                  <th>x</th>
                  <th>f(x)</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.x}>
                    <td>{formatNumber(row.x, settings)}</td>
                    <td>{Number.isFinite(row.y) ? formatNumber(row.y, settings) : 'undefined'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && <div className="table-empty">No values in this interval.</div>}
          </div>

          <div className="panel-footer table-footer">
            <button type="button" className="btn btn-ghost btn-small" onClick={exportCsv} disabled={rows.length === 0}>
              <Download size={14} /> CSV
            </button>
            <button type="button" className="btn btn-ghost btn-small" onClick={addPoints} disabled={rows.length === 0}>
              <Plus size={14} /> Add points
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => {
                setActivePanel('analyze');
              }}
            >
              <Sparkles size={14} /> Analyze
            </button>
          </div>
        </>
      )}
    </aside>
  );
}
