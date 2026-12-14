import { useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export default function Toast() {
  const toast = useAppStore((s) => s.toast);
  const keyboardOpen = useAppStore((s) => s.keyboardOpen);
  const dismiss = useAppStore((s) => s.dismissToast);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => dismiss(), 3800);
    return () => window.clearTimeout(timer);
  }, [toast, dismiss]);

  if (!toast) return null;
  const Icon = toast.kind === 'success' ? CheckCircle2 : toast.kind === 'error' ? AlertCircle : Info;

  return (
    <div className={`toast toast-${toast.kind} ${keyboardOpen ? 'toast-above-keyboard' : ''}`} role="status" aria-live="polite">
      <Icon size={17} />
      <span>{toast.message}</span>
      <button type="button" className="icon-btn tiny" onClick={dismiss} aria-label="Dismiss notification">
        <X size={14} />
      </button>
    </div>
  );
}
