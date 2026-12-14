import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import 'katex/dist/katex.min.css';
import './styles/index.css';
import App from './App';
import { useAppStore } from './store/useAppStore';

createRoot(document.getElementById('root')!).render(<App />);

// Development hook: inspect or drive the construction from the browser console.
if (import.meta.env.DEV) {
  (window as unknown as { __graphcalc: typeof useAppStore }).__graphcalc = useAppStore;
}
