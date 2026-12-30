import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  error: Error | null;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) {
      const safeMessage = (() => {
        const raw = this.state.error?.message || 'Erreur inattendue';
        if (raw.trim().startsWith('{')) {
          try {
            const parsed = JSON.parse(raw) as { error?: unknown };
            if (typeof parsed.error === 'string' && parsed.error.trim()) {
              return parsed.error.slice(0, 180);
            }
          } catch {
            // fall through
          }
          return 'Erreur de synchronisation avec le serveur.';
        }
        return raw.slice(0, 180);
      })();
      return (
        <div className="w-full h-[100dvh] bg-[#0b121e] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-sm w-full rounded-2xl bg-slate-900 border border-white/15 p-5 text-center space-y-3 shadow-2xl">
            <h1 className="font-display text-lg font-bold text-white">
              Char à Voile du Bout du Monde
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              Le navigateur a rencontré un souci au chargement de la scène 3D. Touchez le bouton
              ci-dessous pour relancer proprement.
            </p>
            <p className="text-[11px] font-mono text-amber-300/90 bg-slate-950/70 rounded-lg p-2 break-words">
              {safeMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] rounded-xl bg-sky-400 text-slate-950 font-bold text-sm cursor-pointer"
            >
              Recharger le simulateur
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>,
);
