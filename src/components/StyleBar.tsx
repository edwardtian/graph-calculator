import {
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  Minus,
  Palette,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { OBJECT_COLORS } from '../core/palette';
import { useAppStore } from '../store/useAppStore';
import Dropdown, { MenuItem } from './Dropdown';
import KindIcon from './KindIcon';
import MathView from './Math';

const LINE_KINDS = new Set(['function', 'line', 'segment', 'ray', 'vector', 'circle', 'polygon', 'implicit']);
const POINT_KINDS = new Set(['point']);

export default function StyleBar() {
  const selected = useAppStore((s) => s.selected);
  const objects = useAppStore((s) => s.objects);
  const resolved = useAppStore((s) => s.resolved);
  const updateObject = useAppStore((s) => s.updateObject);
  const removeSelected = useAppStore((s) => s.removeSelected);
  const duplicateObject = useAppStore((s) => s.duplicateObject);
  const clearSelection = useAppStore((s) => s.clearSelection);
  const setActivePanel = useAppStore((s) => s.setActivePanel);
  const setPanelOpen = useAppStore((s) => s.setPanelOpen);

  if (selected.length === 0) return null;

  if (selected.length > 1) {
    return (
      <div className="style-bar multi">
        <span className="style-bar-label">{selected.length} objects selected</span>
        <button type="button" className="icon-btn tiny" onClick={removeSelected} title="Delete selected" aria-label="Delete selected">
          <Trash2 size={15} />
        </button>
        <button type="button" className="icon-btn tiny" onClick={clearSelection} title="Clear selection" aria-label="Clear selection">
          <X size={15} />
        </button>
      </div>
    );
  }

  const label = selected[0];
  const object = objects.find((obj) => obj.label === label);
  if (!object) return null;
  const resolvedObject = resolved[label];
  const isLine = LINE_KINDS.has(object.kind);
  const isPoint = POINT_KINDS.has(object.kind);

  return (
    <div className="style-bar">
      <div className="style-bar-title">
        <span className="style-color-dot" style={{ background: object.color }} />
        <KindIcon kind={object.kind} size={14} />
        <span className="style-label">{object.label}</span>
        {resolvedObject?.output && object.kind !== 'function' && (
          <span className="style-value">{resolvedObject.output}</span>
        )}
      </div>

      <div className="style-bar-divider" />

      <Dropdown
        trigger={(
          <button type="button" className="style-tool" title="Colour" aria-label="Colour">
            <Palette size={15} />
          </button>
        )}
      >
        {(close) => (
          <div className="color-grid">
            {OBJECT_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                className={`color-swatch ${object.color === color ? 'is-active' : ''}`}
                style={{ background: color }}
                onClick={() => {
                  updateObject(object.id, { color });
                  close();
                }}
                aria-label={`Set colour ${color}`}
              />
            ))}
          </div>
        )}
      </Dropdown>

      <button
        type="button"
        className={`style-tool ${object.labelVisible ? 'is-active' : ''}`}
        onClick={() => updateObject(object.id, { labelVisible: !object.labelVisible })}
        title={object.labelVisible ? 'Hide label' : 'Show label'}
        aria-label="Toggle label"
      >
        <Tag size={15} />
      </button>

      <button
        type="button"
        className="style-tool"
        onClick={() => updateObject(object.id, { visible: !object.visible })}
        title={object.visible ? 'Hide object' : 'Show object'}
        aria-label="Toggle visibility"
      >
        {object.visible ? <Eye size={15} /> : <EyeOff size={15} />}
      </button>

      {isLine && (
        <div className="style-stepper" title="Line width">
          <button
            type="button"
            className="style-step"
            onClick={() => updateObject(object.id, { style: { ...object.style, lineWidth: Math.max(1, object.style.lineWidth - 0.5) } })}
            aria-label="Decrease line width"
          >
            <Minus size={12} />
          </button>
          <span className="style-step-value">{object.style.lineWidth.toFixed(1)}</span>
          <button
            type="button"
            className="style-step"
            onClick={() => updateObject(object.id, { style: { ...object.style, lineWidth: Math.min(8, object.style.lineWidth + 0.5) } })}
            aria-label="Increase line width"
          >
            <Plus size={12} />
          </button>
        </div>
      )}

      {isPoint && (
        <div className="style-stepper" title="Point size">
          <button
            type="button"
            className="style-step"
            onClick={() => updateObject(object.id, { style: { ...object.style, pointSize: Math.max(2, object.style.pointSize - 1) } })}
            aria-label="Decrease point size"
          >
            <Minus size={12} />
          </button>
          <span className="style-step-value">{object.style.pointSize}</span>
          <button
            type="button"
            className="style-step"
            onClick={() => updateObject(object.id, { style: { ...object.style, pointSize: Math.min(14, object.style.pointSize + 1) } })}
            aria-label="Increase point size"
          >
            <Plus size={12} />
          </button>
        </div>
      )}

      {isLine && (
        <Dropdown
          trigger={(
            <button type="button" className="style-tool style-tool-wide" title="Line style" aria-label="Line style">
              <span className={`line-sample ${object.style.lineStyle}`} />
              <ChevronDown size={11} />
            </button>
          )}
        >
          {(close) => (
            <>
              {(['solid', 'dashed', 'dotted'] as const).map((style) => (
                <MenuItem
                  key={style}
                  label={style[0].toUpperCase() + style.slice(1)}
                  onClick={() => {
                    updateObject(object.id, { style: { ...object.style, lineStyle: style } });
                    close();
                  }}
                />
              ))}
            </>
          )}
        </Dropdown>
      )}

      {object.kind === 'function' && (
        <button
          type="button"
          className="style-tool"
          onClick={() => {
            setActivePanel('analyze');
            setPanelOpen(true);
          }}
          title="Analyze function"
          aria-label="Analyze function"
        >
          <Sparkles size={15} />
        </button>
      )}

      <div className="style-bar-divider" />

      <button
        type="button"
        className="style-tool"
        onClick={() => duplicateObject(object.id)}
        title="Duplicate"
        aria-label="Duplicate"
      >
        <Copy size={15} />
      </button>
      <button
        type="button"
        className="style-tool danger"
        onClick={() => removeSelected()}
        title="Delete"
        aria-label="Delete"
      >
        <Trash2 size={15} />
      </button>
      <button
        type="button"
        className="style-tool"
        onClick={clearSelection}
        title="Close"
        aria-label="Close style bar"
      >
        <X size={15} />
      </button>

      {resolvedObject?.latex && (
        <div className="style-bar-math" title={object.definition}>
          <MathView latex={resolvedObject.latex} />
        </div>
      )}
    </div>
  );
}
