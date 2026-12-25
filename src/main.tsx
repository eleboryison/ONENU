import {createRoot} from 'react-dom/client';
import 'katex/dist/katex.min.css';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  try {
    registerSW({
      immediate: true,
      onRegisterError() {
        // Ignore SW registration errors in sandboxed/dev preview frames
      },
    });
  } catch {
    // Ignore SW errors in unsupported environments
  }
}

createRoot(document.getElementById('root')!).render(<App />);
