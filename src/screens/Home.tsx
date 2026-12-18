import { go } from '../app';
import { useStored, K, DEFAULTS } from '../lib/store';
import { replay } from '../lib/darts';
import { IconShuffle, IconTarget, IconSettings, IconPlay, IconChart, IconUsers } from '../icons';
import { useLiveStatus } from '../lib/live';
import { modeLabel } from './DartsSetup';

export function Home() {
  const [game] = useStored(K.game, DEFAULTS.game);
  const [settings] = useStored(K.settings, DEFAULTS.settings);
  const [players] = useStored(K.players, DEFAULTS.players);
  const [lastDraw] = useStored(K.lastDraw, DEFAULTS.lastDraw);
  const live = useLiveStatus();
  const state = game ? replay(game) : null;
  const running = game && state && state.winner === null;

  return (
    <main class="home">
      <svg class="decor" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="46" fill="none" stroke="#F4EAD5" stroke-width="6" />
        <circle cx="50" cy="50" r="30" fill="none" stroke="#E63946" stroke-width="6" />
        <circle cx="50" cy="50" r="12" fill="#F4EAD5" />
      </svg>
      <header class="home-head">
        <div>
          <p class="eyebrow">{settings.pseudo ? `Salut ${settings.pseudo}` : 'Salut les zays'}</p>
          <h1 class="wordmark">ZEMZOU’HUB</h1>
          <p class="tagline">L’appli pour faciliter la vie des zays.</p>
        </div>
        <button class="icon-btn" aria-label="Réglages" onClick={() => go('reglages')}>
          <IconSettings />
        </button>
      </header>

      {running && (
        <button class="resume" onClick={() => go('partie')}>
          <span class="resume-icon"><IconPlay size={18} /></span>
          <span>
            <strong>Reprendre la partie</strong>
            <small>
              {modeLabel(game.config)} · tour {state.current!.round + 1} · au tour de {state.current!.player}
            </small>
          </span>
        </button>
      )}

      <nav class="tiles" aria-label="Outils">
        <button class="tile tile-draw" onClick={() => go('tirage')}>
          <IconShuffle size={30} />
          <span class="tile-title">Tirage d’équipes</span>
          <span class="tile-sub">
            {players.length ? `${players.length} zays enregistrés` : 'Ajoute les zays une fois, retrouve-les à chaque soirée'}
            {lastDraw ? ` · dernier tirage : ${lastDraw.teams.length} équipes` : ''}
          </span>
        </button>
        <button class="tile tile-darts" onClick={() => go('flechettes')}>
          <IconTarget size={30} />
          <span class="tile-title">Fléchettes</span>
          <span class="tile-sub">Cricket, cut-throat, 501, 301 — en solo ou en équipes</span>
        </button>
      </nav>

      <button class="live-row" onClick={() => go('direct')}>
        <IconUsers size={22} />
        <span>
          <strong>Jouer en direct</strong>
          <small>{live.status !== 'off' ? `Salle active · ${live.peers.length} connecté${live.peers.length > 1 ? 's' : ''}` : 'La partie sur tous les téléphones, avec ton pseudo'}</small>
        </span>
      </button>

      <button class="link-row" onClick={() => go('historique')}>
        <IconChart size={18} /> Historique et statistiques
      </button>
    </main>
  );
}
