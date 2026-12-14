import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  PanelLeftClose,
  Plus,
  Sigma,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { analyzeFunction, describeSymmetry } from '../core/analysis';
import { formatNumber } from '../core/format';
import MathView from './Math';

export default function AnalyzePanel() {
  const objects = useAppStore((s) => s.objects);
  const resolved = useAppStore((s) => s.resolved);
  const viewport = useAppStore((s) => s.viewport);
  const settings = useAppStore((s) => s.settings);
  const addInput = useAppStore((s) => s.addInput);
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
  useEffect(() => {
    if (functions.length > 0 && !functions.some((fn) => fn.label === selected)) {
      setSelected(functions[0].label);
    }
  }, [functions, selected]);

  const value = selected ? resolved[selected]?.value : undefined;
  const fn = value && typeof value === 'object' && value.type === 'function' ? value.fn : null;
  const analysis = useMemo(() => (fn ? analyzeFunction(fn, viewport) : null), [fn, viewport]);
  const fmt = (n: number) => formatNumber(n, settings);

  const add = (input: string, success: string) => {
    const result = addInput(input);
    if (result.ok) showToast(success, 'success');
    else showToast(result.error ?? 'Could not add this object.', 'error');
  };

  const addRoots = () => {
    if (!analysis || !selected) return;
    analysis.roots.slice(0, 10).forEach((_, index) => {
      addInput(`Root(${selected}, ${index + 1})`);
    });
    showToast(`${Math.min(10, analysis.roots.length)} root point(s) added.`, 'success');
  };

  const addExtrema = () => {
    if (!analysis || !selected) return;
    analysis.extrema.slice(0, 10).forEach((_, index) => {
      addInput(`Extremum(${selected}, ${index + 1})`);
    });
    showToast(`${Math.min(10, analysis.extrema.length)} extremum point(s) added.`, 'success');
  };

  const addTangent = () => {
    if (!selected) return;
    const x = analysis?.roots[0] ?? 0;
    add(`Tangent(${selected}, ${Number(x.toFixed(6))})`, `Tangent at x = ${fmt(x)} added.`);
  };

  return (
    <aside className="side-panel analyze-panel" aria-label="Analyze">
      <div className="panel-header">
        <div className="panel-title">
          <span>Analyze</span>
          <span className="panel-count beta">numeric</span>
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
          <div className="panel-empty-icon"><Sparkles size={28} /></div>
          <h3>Nothing to analyze yet</h3>
          <p>Plot a function to see its domain, roots, extrema, derivative, and more.</p>
        </div>
      ) : (
        <div className="panel-scroll analyze-scroll">
          <label className="field analyze-select">
            <span>Function</span>
            <select value={selected} onChange={(event) => setSelected(event.target.value)}>
              {functions.map((obj) => (
                <option key={obj.id} value={obj.label}>{obj.label}</option>
              ))}
            </select>
          </label>
          {selected && resolved[selected] && (
            <div className="analyze-formula">
              <MathView latex={resolved[selected].latex} display />
            </div>
          )}

          {analysis ? (
            <>
              <div className="insight-grid">
                <div className="insight-card">
                  <span className="insight-label">Domain</span>
                  <span className="insight-value">
                    {analysis.domain ? `${fmt(analysis.domain.min)} … ${fmt(analysis.domain.max)}` : '—'}
                  </span>
                </div>
                <div className="insight-card">
                  <span className="insight-label">Range</span>
                  <span className="insight-value">
                    {analysis.range ? `${fmt(analysis.range.min)} … ${fmt(analysis.range.max)}` : '—'}
                  </span>
                </div>
                <div className="insight-card">
                  <span className="insight-label">y-intercept</span>
                  <span className="insight-value">{analysis.yIntercept === null ? '—' : fmt(analysis.yIntercept)}</span>
                </div>
                <div className="insight-card">
                  <span className="insight-label">Symmetry</span>
                  <span className="insight-value insight-small">{describeSymmetry(analysis.symmetry)}</span>
                </div>
              </div>

              <section className="insight-section">
                <div className="insight-heading">
                  <span><TrendingUp size={15} /> Roots</span>
                  <span className="insight-count">{analysis.roots.length}</span>
                </div>
                {analysis.roots.length === 0 ? (
                  <p className="insight-empty">No roots in the current view.</p>
                ) : (
                  <div className="value-pills">
                    {analysis.roots.slice(0, 8).map((root) => (
                      <span key={root} className="value-pill">x = {fmt(root)}</span>
                    ))}
                  </div>
                )}
              </section>

              <section className="insight-section">
                <div className="insight-heading">
                  <span><ArrowUpRight size={15} /> Extrema</span>
                  <span className="insight-count">{analysis.extrema.length}</span>
                </div>
                {analysis.extrema.length === 0 ? (
                  <p className="insight-empty">No local extrema in the current view.</p>
                ) : (
                  <div className="extrema-list">
                    {analysis.extrema.slice(0, 6).map((ext) => (
                      <div key={`${ext.x}-${ext.kind}`} className="extrema-row">
                        <span className={`extrema-kind ${ext.kind}`}>{ext.kind}</span>
                        <span className="extrema-coords">
                          ({fmt(ext.x)}, {fmt(ext.y)})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <div className="insight-grid">
                <div className="insight-card">
                  <span className="insight-label">Integral over view</span>
                  <span className="insight-value">{analysis.integral === null ? '—' : fmt(analysis.integral)}</span>
                </div>
                <div className="insight-card">
                  <span className="insight-label">End behaviour</span>
                  <span className="insight-value insight-small">
                    left {analysis.endLeft} · right {analysis.endRight}
                  </span>
                </div>
              </div>

              <div className="analyze-actions">
                <button type="button" className="btn btn-soft btn-small" onClick={addRoots} disabled={analysis.roots.length === 0}>
                  <Plus size={14} /> Add roots
                </button>
                <button type="button" className="btn btn-soft btn-small" onClick={addExtrema} disabled={analysis.extrema.length === 0}>
                  <Plus size={14} /> Add extrema
                </button>
                <button
                  type="button"
                  className="btn btn-soft btn-small"
                  onClick={() => selected && add(`Derivative(${selected})`, 'Derivative added.')}
                >
                  <Plus size={14} /> Derivative
                </button>
                <button type="button" className="btn btn-soft btn-small" onClick={addTangent}>
                  <Plus size={14} /> Tangent
                </button>
                <button
                  type="button"
                  className="btn btn-soft btn-small"
                  onClick={() => selected && add(
                    `Integral(${selected}, ${Number(viewport.xMin.toFixed(6))}, ${Number(viewport.xMax.toFixed(6))})`,
                    'Definite integral added.',
                  )}
                >
                  <Sigma size={14} /> Integral
                </button>
              </div>
              <p className="analyze-note">
                Numerical analysis over the visible x-range ({fmt(viewport.xMin)} … {fmt(viewport.xMax)}).
                Pan or zoom to refresh.
              </p>
            </>
          ) : (
            <div className="panel-empty">
              <p>This function has no real values in the current view.</p>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
