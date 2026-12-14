import { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Eye,
  EyeOff,
  MoreVertical,
  Pencil,
  Sparkles,
  Trash2,
  Type as TypeIcon,
} from 'lucide-react';
import type { MathObject, ResolvedObject, Settings } from '../core/types';
import { OBJECT_COLORS } from '../core/palette';
import { formatNumber } from '../core/format';
import { useAppStore } from '../store/useAppStore';
import MathView from './Math';
import Dropdown, { MenuItem, MenuSeparator } from './Dropdown';
import KindIcon from './KindIcon';

interface AlgebraCardProps {
  object: MathObject;
  resolved?: ResolvedObject;
  settings: Settings;
}

export default function AlgebraCard({ object, resolved, settings }: AlgebraCardProps) {
  const selected = useAppStore((s) => s.selected.includes(object.label));
  const select = useAppStore((s) => s.select);
  const updateObject = useAppStore((s) => s.updateObject);
  const redefineObject = useAppStore((s) => s.redefineObject);
  const removeObject = useAppStore((s) => s.removeObject);
  const duplicateObject = useAppStore((s) => s.duplicateObject);
  const setSliderValue = useAppStore((s) => s.setSliderValue);
  const setActivePanel = useAppStore((s) => s.setActivePanel);
  const setPanelOpen = useAppStore((s) => s.setPanelOpen);
  const showToast = useAppStore((s) => s.showToast);
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(object.definition);
  const [editError, setEditError] = useState<string | null>(null);
  const editRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      setEditValue(object.definition);
      setEditError(null);
      requestAnimationFrame(() => {
        editRef.current?.focus();
        editRef.current?.select();
      });
    }
  }, [editing, object.definition]);

  const commitEdit = () => {
    const result = redefineObject(object.id, editValue);
    if (!result.ok) {
      setEditError(result.error ?? 'Could not update this object.');
      return;
    }
    setEditing(false);
    setEditError(null);
  };

  const openAnalyze = () => {
    select(object.label);
    setActivePanel('analyze');
    setPanelOpen(true);
  };

  const copyLatex = async () => {
    try {
      await navigator.clipboard.writeText(`$$${resolved?.latex ?? object.definition}$$`);
      showToast('LaTeX copied.', 'success');
    } catch {
      showToast('Could not copy LaTeX.', 'error');
    }
  };

  const isSlider = object.kind === 'number' && object.slider;
  const definitionVisible = settings.algebraStyle !== 'value';
  const outputVisible = settings.algebraStyle !== 'definition' && Boolean(resolved?.output) && !isSlider;

  return (
    <article
      className={`algebra-card ${selected ? 'is-selected' : ''} ${resolved?.error ? 'has-error' : ''}`}
      onClick={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest('button, input, .dropdown')) return;
        select(object.label, event.shiftKey);
      }}
      onDoubleClick={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest('button, input, .dropdown')) return;
        setEditing(true);
      }}
      data-label={object.label}
      aria-label={`${object.label}, ${object.kind}`}
    >
      <div className="algebra-card-main">
        <Dropdown
          className="color-dot-wrap"
          trigger={(
            <button
              type="button"
              className="color-dot"
              style={{ background: object.color }}
              aria-label={`Change colour of ${object.label}`}
              title="Colour"
            />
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

        <span className="algebra-kind" title={object.kind}>
          <KindIcon kind={object.kind} />
        </span>

        <div className="algebra-content">
          {editing ? (
            <div className="inline-edit">
              <input
                ref={editRef}
                value={editValue}
                onChange={(event) => setEditValue(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    commitEdit();
                  } else if (event.key === 'Escape') {
                    setEditing(false);
                    setEditError(null);
                  }
                }}
                onBlur={() => {
                  if (!editError) setEditing(false);
                }}
                className={editError ? 'has-error' : ''}
                aria-label={`Edit ${object.label}`}
                spellCheck={false}
              />
              {editError && <div className="inline-edit-error">{editError}</div>}
            </div>
          ) : definitionVisible && (
            <div className="algebra-definition" title={object.definition}>
              <MathView latex={resolved?.latex ?? object.definition} />
            </div>
          )}
          {outputVisible && (
            <div className="algebra-output-row">
              <span className="algebra-output-label">=</span>
              <span className="algebra-output">{resolved?.output}</span>
            </div>
          )}
          {resolved?.error && (
            <div className="algebra-error">{resolved.error}</div>
          )}
        </div>

        <div className="algebra-actions">
          <button
            type="button"
            className="icon-btn tiny"
            onClick={() => updateObject(object.id, { visible: !object.visible })}
            aria-label={object.visible ? `Hide ${object.label}` : `Show ${object.label}`}
            title={object.visible ? 'Hide object' : 'Show object'}
          >
            {object.visible ? <Eye size={15} /> : <EyeOff size={15} />}
          </button>
          <Dropdown
            align="right"
            trigger={(
              <button type="button" className="icon-btn tiny" aria-label={`More actions for ${object.label}`}>
                <MoreVertical size={15} />
              </button>
            )}
          >
            {(close) => (
              <>
                <MenuItem
                  icon={<Pencil size={15} />}
                  label="Edit expression"
                  onClick={() => {
                    setEditing(true);
                    close();
                  }}
                />
                <MenuItem
                  icon={<Copy size={15} />}
                  label="Duplicate"
                  onClick={() => {
                    duplicateObject(object.id);
                    close();
                  }}
                />
                {object.kind === 'function' && (
                  <MenuItem
                    icon={<Sparkles size={15} />}
                    label="Analyze function"
                    onClick={() => {
                      openAnalyze();
                      close();
                    }}
                  />
                )}
                <MenuItem
                  icon={<TypeIcon size={15} />}
                  label={object.labelVisible ? 'Hide label' : 'Show label'}
                  onClick={() => {
                    updateObject(object.id, { labelVisible: !object.labelVisible });
                    close();
                  }}
                />
                <MenuItem
                  icon={<Copy size={15} />}
                  label="Copy as LaTeX"
                  onClick={() => {
                    void copyLatex();
                    close();
                  }}
                />
                <MenuSeparator />
                <MenuItem
                  icon={<Trash2 size={15} />}
                  label="Delete"
                  danger
                  onClick={() => {
                    removeObject(object.id);
                    close();
                  }}
                />
              </>
            )}
          </Dropdown>
        </div>
      </div>

      {isSlider && object.slider && (
        <div className="algebra-slider-row" onClick={(event) => event.stopPropagation()}>
          <span className="slider-min">{formatNumber(object.slider.min, settings)}</span>
          <input
            type="range"
            min={object.slider.min}
            max={object.slider.max}
            step={object.slider.step}
            value={object.slider.value}
            onChange={(event) => setSliderValue(object.id, Number(event.target.value))}
            aria-label={`Value of ${object.label}`}
            style={{ accentColor: object.color }}
          />
          <span className="slider-max">{formatNumber(object.slider.max, settings)}</span>
          <span className="slider-value">{formatNumber(object.slider.value, settings)}</span>
        </div>
      )}
    </article>
  );
}
