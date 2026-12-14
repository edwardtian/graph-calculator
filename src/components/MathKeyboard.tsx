import { useState, type ReactNode } from 'react';
import { MoreHorizontal, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { emitMathInput } from '../core/keyboardBus';

type KeyAction = 'insert' | 'backspace' | 'left' | 'right' | 'enter';

interface Key {
  label: ReactNode;
  insert?: string;
  action?: KeyAction;
  aria?: string;
  className?: string;
}

const RIGHT_KEYS: Key[][] = [
  [
    { label: '7', insert: '7' },
    { label: '8', insert: '8' },
    { label: '9', insert: '9' },
    { label: '×', insert: '*', aria: 'multiply' },
    { label: '÷', insert: '/', aria: 'divide' },
  ],
  [
    { label: '4', insert: '4' },
    { label: '5', insert: '5' },
    { label: '6', insert: '6' },
    { label: '+', insert: '+' },
    { label: '−', insert: '-', aria: 'minus' },
  ],
  [
    { label: '1', insert: '1' },
    { label: '2', insert: '2' },
    { label: '3', insert: '3' },
    { label: '=', insert: '=' },
    { label: '⌫', action: 'backspace', aria: 'backspace', className: 'key-utility' },
  ],
  [
    { label: '0', insert: '0' },
    { label: '.', insert: '.' },
    { label: '←', action: 'left', aria: 'move left', className: 'key-utility' },
    { label: '→', action: 'right', aria: 'move right', className: 'key-utility' },
    { label: '↵', action: 'enter', aria: 'evaluate', className: 'key-enter' },
  ],
];

const PADS: Record<string, Key[][]> = {
  '123': [
    [
      { label: 'x', insert: 'x' },
      { label: 'y', insert: 'y' },
      { label: 'π', insert: 'pi', aria: 'pi' },
      { label: 'e', insert: 'e' },
    ],
    [
      { label: 'x²', insert: 'x^2', aria: 'x squared' },
      { label: 'xⁿ', insert: 'x^', aria: 'x to the power' },
      { label: '√', insert: 'sqrt(', aria: 'square root' },
      { label: '|x|', insert: 'abs(', aria: 'absolute value' },
    ],
    [
      { label: '<', insert: '<' },
      { label: '>', insert: '>' },
      { label: '≤', insert: '<=', aria: 'less than or equal' },
      { label: '≥', insert: '>=', aria: 'greater than or equal' },
    ],
    [
      { label: 'ans', insert: 'ans', className: 'key-word' },
      { label: ',', insert: ',' },
      { label: '(', insert: '(' },
      { label: ')', insert: ')' },
    ],
  ],
  functions: [
    [
      { label: 'sin', insert: 'sin(' },
      { label: 'cos', insert: 'cos(' },
      { label: 'tan', insert: 'tan(' },
      { label: 'ln', insert: 'ln(' },
    ],
    [
      { label: 'log', insert: 'log(' },
      { label: 'eˣ', insert: 'e^', aria: 'e to the power' },
      { label: '√', insert: 'sqrt(' },
      { label: '|x|', insert: 'abs(' },
    ],
    [
      { label: 'sin⁻¹', insert: 'asin(', aria: 'inverse sine' },
      { label: 'cos⁻¹', insert: 'acos(', aria: 'inverse cosine' },
      { label: 'tan⁻¹', insert: 'atan(', aria: 'inverse tangent' },
      { label: 'x²', insert: '^2', aria: 'squared' },
    ],
    [
      { label: 'π', insert: 'pi' },
      { label: '∞', insert: 'Infinity' },
      { label: '(', insert: '(' },
      { label: ')', insert: ')' },
    ],
  ],
  letters: [
    ['a', 'b', 'c', 'd'],
    ['e', 'f', 'g', 'h'],
    ['i', 'j', 'k', 'l'],
    ['m', 'n', 'o', 'p'],
    ['q', 'r', 's', 't'],
    ['u', 'v', 'w', 'x'],
    ['y', 'z', 'θ', ' '],
  ].map((row) => row.map((letter) => (
    letter === ' '
      ? { label: '␣', insert: ' ', aria: 'space' }
      : letter === 'θ'
        ? { label: 'θ', insert: 'theta' }
        : { label: letter, insert: letter }
  ))),
  symbols: [
    [
      { label: '=', insert: '=' },
      { label: '≠', insert: '!=', aria: 'not equal' },
      { label: '≤', insert: '<=', aria: 'less than or equal' },
      { label: '≥', insert: '>=', aria: 'greater than or equal' },
    ],
    [
      { label: '×', insert: '*', aria: 'multiply' },
      { label: '÷', insert: '/', aria: 'divide' },
      { label: '·', insert: '*', aria: 'dot product' },
      { label: '^', insert: '^' },
    ],
    [
      { label: '∞', insert: 'Infinity' },
      { label: '°', insert: '°', aria: 'degrees' },
      { label: '%', insert: '%' },
      { label: '!', insert: '!' },
    ],
    [
      { label: '{', insert: '{' },
      { label: '}', insert: '}' },
      { label: '[', insert: '[' },
      { label: ']', insert: ']' },
    ],
    [
      { label: '|', insert: '|' },
      { label: ':', insert: ':' },
      { label: '→', insert: '->' },
      { label: '←', insert: '<-' },
    ],
  ],
};

const TABS = [
  { id: '123', label: '123' },
  { id: 'functions', label: 'f(x)' },
  { id: 'letters', label: 'ABC' },
  { id: 'symbols', label: '#&¬' },
] as const;

type TabId = (typeof TABS)[number]['id'];

function KeyButton({ keyDef }: { keyDef: Key }) {
  const handle = () => {
    if (keyDef.action === 'backspace') emitMathInput('backspace');
    else if (keyDef.action === 'left') emitMathInput('move-left');
    else if (keyDef.action === 'right') emitMathInput('move-right');
    else if (keyDef.action === 'enter') emitMathInput('submit');
    else if (keyDef.insert !== undefined) emitMathInput('insert', keyDef.insert);
  };
  return (
    <button
      type="button"
      className={`math-key ${keyDef.className ?? ''}`}
      onClick={handle}
      aria-label={keyDef.aria ?? (typeof keyDef.label === 'string' ? keyDef.label : 'key')}
    >
      {keyDef.label}
    </button>
  );
}

export default function MathKeyboard() {
  const setKeyboardOpen = useAppStore((s) => s.setKeyboardOpen);
  const openPalette = useAppStore((s) => s.openPalette);
  const [tab, setTab] = useState<TabId>('123');
  const leftKeys = PADS[tab];

  return (
    <section className="math-keyboard" aria-label="On-screen math keyboard">
      <div className="keyboard-head">
        <div className="keyboard-tabs" role="tablist" aria-label="Keyboard layout">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`keyboard-tab ${tab === item.id ? 'is-active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="keyboard-head-actions">
          <button
            type="button"
            className="icon-btn tiny"
            onClick={openPalette}
            aria-label="More commands"
            title="More commands"
          >
            <MoreHorizontal size={18} />
          </button>
          <button
            type="button"
            className="icon-btn tiny"
            onClick={() => setKeyboardOpen(false)}
            aria-label="Close keyboard"
            title="Close keyboard"
          >
            <X size={18} />
          </button>
        </div>
      </div>
      <div className="keyboard-body">
        <div className={`keyboard-left keyboard-left-${tab}`}>
          {leftKeys.map((row, rowIndex) => (
            <div className="key-row" key={`left-${rowIndex}`}>
              {row.map((keyDef, keyIndex) => (
                <KeyButton key={`${tab}-${rowIndex}-${keyIndex}`} keyDef={keyDef} />
              ))}
            </div>
          ))}
        </div>
        <div className="keyboard-right">
          {RIGHT_KEYS.map((row, rowIndex) => (
            <div className="key-row" key={`right-${rowIndex}`}>
              {row.map((keyDef, keyIndex) => (
                <KeyButton key={`right-${rowIndex}-${keyIndex}`} keyDef={keyDef} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
