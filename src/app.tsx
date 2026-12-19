import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Home } from './screens/Home';
import { Draw } from './screens/Draw';
import { DartsSetup } from './screens/DartsSetup';
import { DartsGame } from './screens/DartsGame';
import { SettingsScreen } from './screens/Settings';
import { History } from './screens/History';
import { Fingers } from './screens/Fingers';
import { EggLayer, EggFinal } from './screens/Egg';
import { Live, joinFromUrl } from './screens/Live';
import { useLiveSync, useLiveStatus } from './lib/live';
import { startRosterSync } from './lib/roster';
import { write, K } from './lib/store';
import { IconBack } from './icons';

export type Route = '' | 'tirage' | 'flechettes' | 'partie' | 'reglages' | 'historique' | 'direct' | 'doigts' | 'tonton';

export function go(route: Route) {
  location.hash = route ? '#' + route : '';
  if (!route) window.dispatchEvent(new HashChangeEvent('hashchange'));
}

function currentRoute(): Route {
  return (location.hash.replace(/^#\/?/, '') as Route) || '';
}

export function App() {
  const [route, setRoute] = useState<Route>(() => (joinFromUrl((r) => write(K.live, r)) ? 'direct' : currentRoute()));
  useLiveSync();
  useEffect(() => startRosterSync(), []);
  useEffect(() => {
    const on = () => {
      setRoute(currentRoute());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  return (
    <>
      <Screen route={route} />
      <EggLayer />
    </>
  );
}

function Screen({ route }: { route: Route }) {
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
    case 'direct':
      return <Live />;
    case 'doigts':
      return <Fingers />;
    case 'tonton':
      return <EggFinal />;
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

/** Pastille « en direct » affichée quand une salle est active. */
export function LivePill() {
  const { status, peers } = useLiveStatus();
  if (status === 'off') return null;
  return (
    <button class={'live-pill ' + status} onClick={() => go('direct')} aria-label={`En direct, ${peers.length} connectés`}>
      <span class="live-dot" aria-hidden="true" />
      {peers.length || ''}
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
      <div class="topbar-right">
        <LivePill />
        {right}
      </div>
    </header>
  );
}
