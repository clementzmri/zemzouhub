import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Home } from './screens/Home';
import { Draw } from './screens/Draw';
import { DartsSetup } from './screens/DartsSetup';
import { DartsGame } from './screens/DartsGame';
import { SettingsScreen } from './screens/Settings';
import { History } from './screens/History';
import { IconBack } from './icons';

export type Route = '' | 'tirage' | 'flechettes' | 'partie' | 'reglages' | 'historique';

export function go(route: Route) {
  location.hash = route ? '#' + route : '';
  if (!route) window.dispatchEvent(new HashChangeEvent('hashchange'));
}

function currentRoute(): Route {
  return (location.hash.replace(/^#\/?/, '') as Route) || '';
}

export function App() {
  const [route, setRoute] = useState<Route>(currentRoute());
  useEffect(() => {
    const on = () => {
      setRoute(currentRoute());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  switch (route) {
    case 'tirage':
      return <Draw />;
    case 'flechettes':
      return <DartsSetup />;
    case 'partie':
      return <DartsGame />;
    case 'reglages':
      return <SettingsScreen />;
    case 'historique':
      return <History />;
    default:
      return <Home />;
  }
}

/** Bouton qui demande un second appui avant une action destructive. */
export function ConfirmButton({ label, confirmLabel, onConfirm, class: cls }: { label: string; confirmLabel: string; onConfirm: () => void; class?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      class={cls}
      aria-live="polite"
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
    >
      {armed ? confirmLabel : label}
    </button>
  );
}

/** En-tête commun avec retour. */
export function Header({ title, back = '', right }: { title: string; back?: Route; right?: ComponentChildren }) {
  return (
    <header class="topbar">
      <button class="icon-btn" aria-label="Retour" onClick={() => go(back)}>
        <IconBack />
      </button>
      <h1>{title}</h1>
      <div class="topbar-right">{right}</div>
    </header>
  );
}
