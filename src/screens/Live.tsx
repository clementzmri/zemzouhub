import { useState } from 'preact/hooks';
import { Header, go } from '../app';
import { useStored, K, DEFAULTS, read } from '../lib/store';
import { useLiveStatus, newRoomCode, normalizeCode, shareLink, LiveRoom } from '../lib/live';
import { eggCode } from '../lib/egg';
import type { Game } from '../lib/darts';
import { IconShare, IconUsers, IconPlay } from '../icons';

export function Live() {
  const [room, setRoom] = useStored<LiveRoom | null>(K.live, null);
  const [settings, setSettings] = useStored(K.settings, DEFAULTS.settings);
  const [game] = useStored(K.game, DEFAULTS.game);
  const { status, peers } = useLiveStatus();
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);
  const pseudoOk = settings.pseudo.trim().length > 0;

  const share = async () => {
    if (!room) return;
    const link = shareLink(room.code);
    const text = `Rejoins ma partie sur le Zemzou’Hub : salle ${room.code}\n${link}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
      }
    } catch {
      /* annulé */
    }
  };

  const statusLabel = { off: 'Hors ligne', connecting: 'Connexion…', online: 'Connecté', error: 'Connexion impossible' }[status];

  return (
    <>
      <Header title="En direct" />
      <main class="page">
        <section class="card">
          <label class="field">
            <span>Ton pseudo</span>
            <input value={settings.pseudo} maxLength={24} placeholder="ex. Zemzou" onInput={(e) => setSettings({ ...settings, pseudo: e.currentTarget.value })} />
          </label>
          <p class="hint">Pas de mot de passe : ton pseudo sert juste à savoir qui est dans la salle.</p>
        </section>

        {room ? (
          <section class="card live-room">
            <p class="eyebrow">Salle</p>
            <p class="room-code" aria-label={`Code de salle ${room.code.split('').join(' ')}`}>{room.code}</p>
            <p class={'live-status ' + status} role="status">
              <span class="live-dot" aria-hidden="true" />
              {statusLabel}
            </p>
            <div class="peers">
              <h2 class="h2">
                <IconUsers size={18} /> Dans la salle ({peers.length})
              </h2>
              <ul class="roster" aria-label="Personnes connectées">
                {peers.map((p) => (
                  <li class="pchip on">{p.pseudo}</li>
                ))}
              </ul>
            </div>
            <p class="hint">Tout le monde voit la même partie et peut saisir les fléchettes. Chaque fléchette s’affiche aussitôt sur les autres téléphones.</p>
            <div class="row-gap">
              <button class="btn btn-ghost" onClick={share}>
                <IconShare size={18} /> {copied ? 'Lien copié !' : 'Inviter les zays'}
              </button>
              {game && (
                <button class="btn btn-primary" onClick={() => go('partie')}>
                  <IconPlay size={18} /> Voir la partie
                </button>
              )}
            </div>
            <button class="btn btn-ghost btn-sm" onClick={() => setRoom(null)}>Quitter la salle</button>
          </section>
        ) : (
          <section class="card">
            <h2 class="h2">Partager une partie</h2>
            <p class="hint">Crée une salle, donne le code aux zays : la partie s’affiche en direct sur tous les téléphones.</p>
            <button class="btn btn-primary" disabled={!pseudoOk} onClick={() => setRoom({ code: newRoomCode() })}>
              Créer une salle
            </button>
            <form
              class="add-row"
              onSubmit={(e) => {
                e.preventDefault();
                if (eggCode(normalizeCode(code))) return setCode('');
                if (normalizeCode(code).length === 4) setRoom({ code: normalizeCode(code) });
              }}
            >
              <label class="sr-only" for="room-code">Code de la salle</label>
              <input id="room-code" value={code} placeholder="Code (ex. ZEMZ)" autocapitalize="characters" maxLength={4} onInput={(e) => setCode(normalizeCode(e.currentTarget.value))} />
              <button class="btn btn-ghost" disabled={!pseudoOk || code.length !== 4}>Rejoindre</button>
            </form>
            {!pseudoOk && <p class="hint">Choisis d’abord un pseudo.</p>}
          </section>
        )}
      </main>
    </>
  );
}

/** Rejoint automatiquement une salle ouverte depuis un lien d'invitation (?salle=ABCD). */
export function joinFromUrl(setRoom: (r: LiveRoom) => void) {
  const params = new URLSearchParams(location.search);
  const c = normalizeCode(params.get('salle') ?? '');
  if (c.length !== 4) return false;
  setRoom({ code: c });
  history.replaceState(null, '', location.pathname + '#direct');
  return true;
}

export function hasGame() {
  return !!read<Game | null>(K.game, null);
}
