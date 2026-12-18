import { useState, useRef, useEffect } from 'preact/hooks';
import { go } from '../app';
import { useStored, K, DEFAULTS } from '../lib/store';
import { replay } from '../lib/darts';
import { IconShuffle, IconTarget, IconSettings, IconPlay, IconChart, IconUsers, IconInfo, IconX, IconHand } from '../icons';
import { ConfirmButton } from '../app';
import { endGame } from './DartsGame';
import { useLiveStatus, joinRoom } from '../lib/live';
import { modeLabel } from './DartsSetup';

export function Home() {
  const [game] = useStored(K.game, DEFAULTS.game);
  const [settings] = useStored(K.settings, DEFAULTS.settings);
  const [players] = useStored(K.players, DEFAULTS.players);
  const [lastDraw] = useStored(K.lastDraw, DEFAULTS.lastDraw);
  const [, setSettings] = useStored(K.settings, DEFAULTS.settings);
  const [room] = useStored<{ code: string } | null>(K.live, null);
  const [pseudoDraft, setPseudoDraft] = useState('');
  const [info, setInfo] = useState(false);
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
          <h1 class="wordmark">ZEMZOU’HUB</h1>
          <p class="tagline">L’appli pour faciliter la vie des zays.</p>
        </div>
        <div class="home-actions">
          <button class="icon-btn" aria-label="À propos" onClick={() => setInfo(true)}>
            <IconInfo />
          </button>
          <button class="icon-btn" aria-label="Réglages" onClick={() => go('reglages')}>
            <IconSettings />
          </button>
        </div>
      </header>

      {settings.pseudo ? (
        live.lobby.length > 0 && (
          <section class="lobby" aria-label="Parties en direct">
            <h2 class="h2">
              <span class="live-dot on" aria-hidden="true" /> En direct maintenant
            </h2>
            <ul>
              {live.lobby.map((g) => {
                const mine = room?.code === g.code;
                return (
                  <li>
                    <span class="lobby-text">
                      <strong>{g.label}</strong>
                      <small>
                        {g.players.join(', ')}
                      </small>
                    </span>
                    {mine ? (
                      <button class="btn btn-ghost btn-sm" onClick={() => go('partie')}>Tu y es</button>
                    ) : (
                      <button class="btn btn-primary btn-sm" onClick={() => joinRoom(g.code, g.label)}>Rejoindre</button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )
      ) : (
        <form
          class="pseudo-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (pseudoDraft.trim()) setSettings({ ...settings, pseudo: pseudoDraft.trim() });
          }}
        >
          <label for="pseudo">Ton pseudo, pour voir et rejoindre les parties en direct</label>
          <div class="add-row">
            <input id="pseudo" value={pseudoDraft} maxLength={24} placeholder="ex. Zemzou" onInput={(e) => setPseudoDraft(e.currentTarget.value)} />
            <button class="btn btn-primary" disabled={!pseudoDraft.trim()}>OK</button>
          </div>
        </form>
      )}

      {running && (
        <div class="resume-wrap">
        <button class="resume" onClick={() => go('partie')}>
          <span class="resume-icon"><IconPlay size={18} /></span>
          <span>
            <strong>Reprendre la partie</strong>
            <small>
              {modeLabel(game.config)} · tour {state.current!.round + 1} · au tour de {state.current!.player}
            </small>
          </span>
        </button>
        <ConfirmButton class="btn btn-ghost btn-sm resume-end" label="Terminer la partie" confirmLabel="Appuie encore pour terminer" onConfirm={endGame} />
        </div>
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

      <button class="tile-row" onClick={() => go('doigts')}>
        <IconHand size={26} />
        <span>
          <strong>Chooser fait maison</strong>
          <small>Chacun pose un doigt, le hasard en choisit un</small>
        </span>
      </button>

      <button class="live-row" onClick={() => go('direct')}>
        <IconUsers size={22} />
        <span>
          <strong>Salle privée par code</strong>
          <small>{live.status !== 'off' ? `Salle active · ${live.peers.length} connecté${live.peers.length > 1 ? 's' : ''}` : 'Inviter avec un code ou un lien'}</small>
        </span>
      </button>

      <button class="link-row" onClick={() => go('historique')}>
        <IconChart size={18} /> Historique et statistiques
      </button>
      {info && <InfoDialog onClose={() => setInfo(false)} />}
    </main>
  );
}

function InfoDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} class="info" onClose={onClose} aria-labelledby="info-title">
      <h2 id="info-title">Le Zemzou’Hub</h2>
      <p>Application développée par Zemzou, dsl si y’a des petits bugs, c’est fait maison les tontons. D’ailleurs, si vous avez des idées d’amélioration/fonctionnalités, dites-moi !</p>
      <button class="btn btn-primary" onClick={() => ref.current?.close()}>Compris</button>
      <button class="icon-btn info-close" aria-label="Fermer" onClick={() => ref.current?.close()}>
        <IconX />
      </button>
    </dialog>
  );
}
