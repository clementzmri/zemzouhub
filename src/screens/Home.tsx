import { go } from '../app';
import { useStored, K, DEFAULTS } from '../lib/store';
import { replay } from '../lib/darts';
import { IconShuffle, IconTarget, IconSettings, IconPlay, IconChart } from '../icons';
import { modeLabel } from './DartsSetup';

export function Home() {
  const [game] = useStored(K.game, DEFAULTS.game);
  const [settings] = useStored(K.settings, DEFAULTS.settings);
  const [players] = useStored(K.players, DEFAULTS.players);
  const [lastDraw] = useStored(K.lastDraw, DEFAULTS.lastDraw);
  const state = game ? replay(game) : null;
  const running = game && state && state.winner === null;

  return (
    <main class="home">
      <header class="home-head">
        <div>
          <p class="eyebrow">{settings.pseudo ? `Salut ${settings.pseudo}` : 'Entre potes'}</p>
          <h1 class="wordmark">zemzou’hub</h1>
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
            {players.length ? `${players.length} joueurs enregistrés` : 'Ajoute tes potes une fois, retrouve-les à chaque soirée'}
            {lastDraw ? ` · dernier tirage : ${lastDraw.teams.length} équipes` : ''}
          </span>
        </button>
        <button class="tile tile-darts" onClick={() => go('flechettes')}>
          <IconTarget size={30} />
          <span class="tile-title">Fléchettes</span>
          <span class="tile-sub">Cricket, cut-throat, 501, 301 — en solo ou en équipes</span>
        </button>
      </nav>

      <button class="link-row" onClick={() => go('historique')}>
        <IconChart size={18} /> Historique et statistiques
      </button>
    </main>
  );
}
