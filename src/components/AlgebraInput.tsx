import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, Keyboard, Plus } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { parseDefinition } from '../core/parse';
import { describeDraftKind } from '../core/labels';
import { COMMAND_NAMES, lookupCommand } from '../core/commandSpecs';
import { onMathInput } from '../core/keyboardBus';

export default function AlgebraInput() {
  const objects = useAppStore((s) => s.objects);
  const addInput = useAppStore((s) => s.addInput);
  const keyboardOpen = useAppStore((s) => s.keyboardOpen);
  const toggleKeyboard = useAppStore((s) => s.toggleKeyboard);
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const [shake, setShake] = useState(0);

  const preview = useMemo(() => {
    if (!value.trim()) return null;
    const parsed = parseDefinition(value, objects);
    if (!parsed.ok) return { error: parsed.error };
    return { kind: parsed.draft.kind, label: parsed.draft.label };
  }, [value, objects]);

  const suggestions = useMemo(() => {
    const term = value.trim().toLowerCase();
    if (!focused || !term || /[0-9()=+\-*/^,.]/.test(term) || term.length > 18) return [];
    return COMMAND_NAMES
      .filter((name) => name.toLowerCase().startsWith(term) && name.toLowerCase() !== term)
      .slice(0, 6);
  }, [value, focused]);

  useEffect(() => {
    setSuggestionIndex(0);
  }, [suggestions.length]);

  const focusInput = useCallback(() => {
    inputRef.current?.focus();
    setFocused(true);
  }, []);

  const insertAtCursor = useCallback((text: string) => {
    const input = inputRef.current;
    if (!input) return;
    const start = input.selectionStart ?? value.length;
    const end = input.selectionEnd ?? start;
    const next = value.slice(0, start) + text + value.slice(end);
    setValue(next);
    setError(null);
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(start + text.length, start + text.length);
    });
  }, [value]);

  const backspace = useCallback(() => {
    const input = inputRef.current;
    if (!input) return;
    const start = input.selectionStart ?? value.length;
    const end = input.selectionEnd ?? start;
    if (start !== end) {
      setValue(value.slice(0, start) + value.slice(end));
      requestAnimationFrame(() => input.setSelectionRange(start, start));
    } else if (start > 0) {
      setValue(value.slice(0, start - 1) + value.slice(start));
      requestAnimationFrame(() => input.setSelectionRange(start - 1, start - 1));
    }
  }, [value]);

  const moveCaret = useCallback((direction: -1 | 1) => {
    const input = inputRef.current;
    if (!input) return;
    const pos = (input.selectionStart ?? 0) + direction;
    const clamped = Math.max(0, Math.min(value.length, pos));
    input.focus();
    input.setSelectionRange(clamped, clamped);
  }, [value.length]);

  const submit = useCallback(() => {
    const trimmed = value.trim();
    if (!trimmed) {
      focusInput();
      return;
    }
    const result = addInput(trimmed);
    if (!result.ok) {
      setError(result.error ?? 'Could not add this object.');
      setShake((n) => n + 1);
      return;
    }
    setValue('');
    setError(null);
    focusInput();
  }, [value, addInput, focusInput]);

  useEffect(() => {
    const offInsert = onMathInput('insert', (text) => {
      if (text) insertAtCursor(text);
    });
    const offBackspace = onMathInput('backspace', backspace);
    const offSubmit = onMathInput('submit', submit);
    const offLeft = onMathInput('move-left', () => moveCaret(-1));
    const offRight = onMathInput('move-right', () => moveCaret(1));
    return () => {
      offInsert();
      offBackspace();
      offSubmit();
      offLeft();
      offRight();
    };
  }, [insertAtCursor, backspace, submit, moveCaret]);

  const acceptSuggestion = (name: string) => {
    setValue(`${name}(`);
    setError(null);
    focusInput();
  };

  return (
    <div className="algebra-input-wrap">
      <div className={`algebra-input-row ${focused ? 'is-focused' : ''} ${error ? 'has-error' : ''}`}>
        <button
          type="button"
          className="input-plus"
          onClick={focusInput}
          aria-label="Focus expression input"
          title="Add an expression"
        >
          <Plus size={19} />
        </button>
        <input
          ref={inputRef}
          className="algebra-input-field"
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => window.setTimeout(() => setFocused(false), 120)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              if (suggestions.length > 0 && event.shiftKey) {
                acceptSuggestion(suggestions[suggestionIndex]);
              } else {
                submit();
              }
            } else if (event.key === 'Escape') {
              setError(null);
              if (value) setValue('');
              else inputRef.current?.blur();
            } else if (event.key === 'Tab' && suggestions.length > 0) {
              event.preventDefault();
              acceptSuggestion(suggestions[suggestionIndex]);
            } else if (event.key === 'ArrowDown' && suggestions.length > 0) {
              event.preventDefault();
              setSuggestionIndex((i) => (i + 1) % suggestions.length);
            } else if (event.key === 'ArrowUp' && suggestions.length > 0) {
              event.preventDefault();
              setSuggestionIndex((i) => (i - 1 + suggestions.length) % suggestions.length);
            }
          }}
          placeholder="Add an expression…"
          aria-label="Expression input"
          aria-invalid={Boolean(error)}
          spellCheck={false}
          autoComplete="off"
        />
        <button
          type="button"
          className={`icon-btn input-keyboard ${keyboardOpen ? 'is-active' : ''}`}
          onClick={toggleKeyboard}
          aria-label="Toggle math keyboard"
          title="Math keyboard"
        >
          <Keyboard size={18} />
        </button>
        <button
          type="button"
          className="input-submit"
          onClick={submit}
          disabled={!value.trim()}
          aria-label="Add expression"
          title="Add (Enter)"
        >
          <ArrowRight size={18} />
        </button>
      </div>

      {suggestions.length > 0 && (
        <div className="suggestion-list" role="listbox">
          {suggestions.map((name, index) => {
            const info = lookupCommand(name);
            return (
              <button
                key={name}
                type="button"
                className={`suggestion-item ${index === suggestionIndex ? 'is-active' : ''}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => acceptSuggestion(name)}
                role="option"
                aria-selected={index === suggestionIndex}
              >
                <span className="suggestion-name">{name}</span>
                <span className="suggestion-desc">{info?.description}</span>
              </button>
            );
          })}
        </div>
      )}

      {preview && !error && (
        <div className={`input-preview ${'error' in preview ? 'is-error' : ''}`} key={shake}>
          {'error' in preview ? (
            <>
              <AlertCircle size={13} />
              <span>{preview.error}</span>
            </>
          ) : (
            <span>{describeDraftKind(preview.kind)}{preview.label ? ` · ${preview.label}` : ''}</span>
          )}
        </div>
      )}
      {error && (
        <div className="input-error" role="alert" key={`err-${shake}`}>
          <AlertCircle size={13} />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
