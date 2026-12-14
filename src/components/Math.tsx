import { useMemo } from 'react';
import katex from 'katex';

interface MathProps {
  latex: string;
  display?: boolean;
  className?: string;
  title?: string;
}

/** Render a LaTeX string with KaTeX. Invalid LaTeX is shown as text. */
export default function Math({ latex, display = false, className = '', title }: MathProps) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(latex, {
        throwOnError: false,
        displayMode: display,
        strict: false,
        trust: false,
        output: 'html',
      });
    } catch {
      return latex;
    }
  }, [latex, display]);

  return (
    <span
      className={`math-render ${display ? 'math-display' : ''} ${className}`}
      title={title}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
