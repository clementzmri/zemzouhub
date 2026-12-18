import { teamVars } from '../lib/teams';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Header, go, ConfirmButton } from '../app';
import { useStored, K, DEFAULTS, write, read } from '../lib/store';
import {
  Game,
  GameState,
  Dart,
  Mult,
  replay,
  dartLabel,
  targetLabel,
  checkout,
  BULL,
  MISS,
  CricketConfig,
  X01Config,
  missesToEndVisit,
  PlayerStats,
  Visit,
} from '../lib/darts';
import { uid } from '../lib/random';
import { CricketMark, IconUndo, IconTrophy, IconChart, IconX } from '../icons';
import { modeLabel, shortModeLabel } from './DartsSetup';
import { useLiveStatus, goOnline } from '../lib/live';

function say(text: string) {
  try {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'fr-FR';
    u.rate = 1.05;
    speechSynthesis.speak(u);
  } catch {
    /* pas de synthèse vocale */
  }
}

export function DartsGame() {
  const [game, setGame] = useStored(K.game, DEFAULTS.game);
  const [settings] = useStored(K.settings, DEFAULTS.settings);
  const [mult, setMult] = useState<Mult>(1);
  const [showStats, setShowStats] = useState(false);
  const live = useLiveStatus();
  const [flash, setFlash] = useState<string | null>(null);

  useWakeLock(!!game && settings.keepAwake);

  if (!game) {
    return (
      <>
        <Header title="Partie" />
        <main class="page">
          <p class="hint">Aucune partie en cours.</p>
          <button class="btn btn-primary" onClick={() => go('flechettes')}>Nouvelle partie</button>
        </main>
      </>
    );
  }

  const state = replay(game);
  const finished = state.winner !== null;

  const throwDart = (d: Dart) => {
    if (finished) return;
    if (settings.haptics && navigator.vibrate) navigator.vibrate(12);
    const next: Game = { ...game, darts: [...game.darts, d] };
    const after = replay(next);
    announce(state, after, next, settings.voice, setFlash);
    if (after.winner !== null) {
      next.finishedAt = Date.now();
      saveToHistory(next);
    }
    setGame({ ...next, updatedAt: Date.now() });
    setMult(1);
  };

  const undo = () => {
    if (!game.darts.length) return;
    const next: Game = { ...game, darts: game.darts.slice(0, -1), finishedAt: undefined };
    removeFromHistory(game.id);
    setGame({ ...next, updatedAt: Date.now() });
    setMult(1);
    setFlash(null);
  };

  const endVisit = () => {
    const n = missesToEndVisit(state);
    if (!n || finished) return;
    const next: Game = { ...game, darts: [...game.darts, ...Array.from({ length: n }, () => ({ seg: MISS, mult: 1 as Mult }))] };
    announce(state, replay(next), next, settings.voice, setFlash);
    setGame({ ...next, updatedAt: Date.now() });
    setMult(1);
  };

  const cur = state.current;
  const round = cur ? cur.round + 1 : (state.visits.at(-1)?.round ?? 0) + 1;

  return (
    <div class="game">
      <Header
        title={shortModeLabel(game.config)}
        right={
          <>
            {!finished && <ConfirmButton class="btn btn-ghost btn-sm" label="Terminer" confirmLabel="Sûr ?" onConfirm={endGame} />}
            <span class="round-pill" aria-label="Tour">T{round}{game.config.maxRounds ? `/${game.config.maxRounds}` : ''}</span>
            <button class="icon-btn" aria-label="Statistiques" aria-pressed={showStats} onClick={() => setShowStats(!showStats)}>
              <IconChart />
            </button>
          </>
        }
      />
      <main class="game-main">
        {showStats ? (
          <>
            <StatsTable game={game} state={state} />
            {live.status === 'off' && settings.pseudo && (
              <p class="center pad">
                <button class="btn btn-ghost" onClick={() => goOnline(`${modeLabel(game.config)} · ${game.teams.map((t) => t.name).join(' vs ')}`)}>
                  Mettre la partie en ligne
                </button>
              </p>
            )}
          </>
        ) : game.config.kind === 'cricket' ? (
          <CricketBoard game={game} config={game.config} state={state} />
        ) : (
          <X01Board game={game} config={game.config} state={state} />
        )}
      </main>
      <TurnBar game={game} state={state} flash={flash} />
      <Keypad game={game} mult={mult} setMult={setMult} onDart={throwDart} onUndo={undo} onEndVisit={endVisit} canUndo={game.darts.length > 0} />
      {finished && <WinDialog game={game} state={state} onUndo={undo} />}
    </div>
  );
}

function announce(before: GameState, after: GameState, game: Game, voice: boolean, setFlash: (s: string | null) => void) {
  const lastVisit = after.visits.at(-1);
  const visitClosed = after.visits.length > before.visits.length && lastVisit;
  if (!visitClosed) return;
  let msg = '';
  if (game.config.kind === 'x01') {
    if (lastVisit.bust) msg = 'Bust !';
    else if (lastVisit.value === 180) msg = 'Cent quatre-vingt !';
    else msg = String(lastVisit.value);
  } else {
    const v = lastVisit.value;
    msg = v === 0 ? 'Aucune marque' : v >= 9 ? `${v} marques, énorme !` : `${v} marque${v > 1 ? 's' : ''}`;
  }
  if (after.winner !== null) {
    const name = game.teams[after.winner].name;
    setFlash(`Victoire de ${name} !`);
    if (voice) say(`Victoire de ${name} !`);
    return;
  }
  setFlash(`${lastVisit.player} : ${msg}`);
  if (voice && after.current) {
    say(`${msg}. À ${after.current.player}.`);
  }
}

function saveToHistory(g: Game) {
  const h = read<Game[]>(K.history, []);
  write(K.history, [g, ...h.filter((x) => x.id !== g.id)].slice(0, 100));
}
function removeFromHistory(id: string) {
  const h = read<Game[]>(K.history, []);
  if (h.some((x) => x.id === id)) write(K.history, h.filter((x) => x.id !== id));
}

function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
        if (cancelled) lock.release();
      } catch {
        /* refusé : pas grave */
      }
    };
    acquire();
    const onVis = () => document.visibilityState === 'visible' && acquire();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      lock?.release().catch(() => {});
    };
  }, [on]);
}

// ---------------------------------------------------------------------------

function TeamHead({ game, state, i }: { game: Game; state: GameState; i: number }) {
  const t = game.teams[i];
  const active = state.current?.team === i;
  const score = state.teams[i].score;
  const nextPlayer = active ? state.current!.player : nextPlayerOf(game, state, i);
  return (
    <div class={'col-head' + (active ? ' active' : '')} style={{ ...teamVars(t.color) }}>
      <span class="col-score">{score}</span>
      <span class="col-players">
        {t.players.map((p) => (
          <span class={p === nextPlayer ? 'next' : ''}>{p}</span>
        ))}
      </span>
    </div>
  );
}

function nextPlayerOf(game: Game, state: GameState, team: number): string {
  const n = game.teams.length;
  const cur = state.current;
  if (!cur) return game.teams[team].players[0] ?? '';
  const round = team > cur.team ? cur.round : cur.round + 1;
  const ps = game.teams[team].players;
  void n;
  return ps.length ? ps[round % ps.length] : game.teams[team].name;
}

function CricketBoard({ game, config, state }: { game: Game; config: CricketConfig; state: GameState }) {
  const n = game.teams.length;
  const split = n === 2;
  const order = split ? [0, -1, 1] : [-1, ...game.teams.map((_, i) => i)];
  const cols = order.map((c) => (c === -1 ? 'minmax(3.2rem, 0.7fr)' : 'minmax(0, 1fr)')).join(' ');
  const closedByAll = (t: number) => state.teams.every((ts) => (ts.marks[t] ?? 0) >= 3);
  const curTeam = state.current?.team ?? -1;

  return (
    <div class="board" style={{ gridTemplateColumns: cols, gridTemplateRows: `auto repeat(${config.targets.length}, minmax(26px, 1fr))`, minWidth: n > 4 ? `${3 + n * 4.6}rem` : undefined }} role="table" aria-label="Tableau du cricket">
      <div role="row" class="board-row board-head">
        {order.map((c) => (c === -1 ? <div role="columnheader" class="num-head">#</div> : <div role="columnheader"><TeamHead game={game} state={state} i={c} /></div>))}
      </div>
      {config.targets.map((t) => {
        const dead = closedByAll(t);
        const mine = curTeam >= 0 ? (state.teams[curTeam].marks[t] ?? 0) : 0;
        const scoring = !dead && mine >= 3 && config.variant !== 'noscore';
        return (
          <div role="row" class={'board-row' + (dead ? ' dead' : '')}>
            {order.map((c) =>
              c === -1 ? (
                <div role="rowheader" class={'num-cell' + (scoring ? ' scoring' : '')}>
                  {targetLabel(t)}
                  {dead && <span class="sr-only"> (fermé par tous)</span>}
                </div>
              ) : (
                <div role="cell" class={'mark-cell' + (curTeam === c ? ' active' : '')} style={{ ...teamVars(game.teams[c].color) }}>
                  <CricketMark n={state.teams[c].marks[t] ?? 0} />
                </div>
              ),
            )}
          </div>
        );
      })}
    </div>
  );
}

function X01Board({ game, config, state }: { game: Game; config: X01Config; state: GameState }) {
  const avgOf = (name: string, team: number) => {
    const s = state.stats.find((x) => x.name === name && x.team === team);
    return s && s.darts ? ((s.points / s.darts) * 3).toFixed(1) : '–';
  };
  return (
    <div class="x01-board" style={{ '--cols': Math.min(game.teams.length, 3) }}>
      {game.teams.map((t, i) => {
        const active = state.current?.team === i;
        const ts = state.teams[i];
        const last = [...state.visits].reverse().find((v) => v.team === i);
        return (
          <section class={'x01-col' + (active ? ' active' : '')} style={{ ...teamVars(t.color) }} aria-current={active ? 'true' : undefined}>
            {t.players.length === 1 && <span class="col-name">{t.players[0]}</span>}
            <span class="x01-score">{ts.score}</span>
            {!ts.opened && <span class="tag">Double pour ouvrir</span>}
            <span class="x01-last">{last ? (last.bust ? 'Bust' : `Dernière : ${last.value}`) : '\u00a0'}</span>
            {t.players.length === 1 && t.players[0] === t.name ? (
              <span class="x01-avg">moy. {avgOf(t.players[0], i)}</span>
            ) : (
              <ul class="x01-players">
                {t.players.map((p) => {
                  const isCur = active && state.current!.player === p;
                  return (
                    <li class={isCur ? 'cur' : ''}>
                      <span class="x01-pname">{isCur ? '▶ ' : ''}{p}</span>
                      <span class="muted">moy. {avgOf(p, i)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            {config.doubleOut && ts.score <= 170 && ts.score > 1 && !active && checkout(ts.score, 3, true) && <span class="tag">Finish possible</span>}
          </section>
        );
      })}
    </div>
  );
}

/** Moyenne du joueur : marques par tour au cricket, points par tour (3 fléchettes) en x01. */
function avgLine(game: Game, state: GameState, player: string, team: number): string {
  const s = state.stats.find((x) => x.name === player && x.team === team);
  if (!s || !s.darts) return 'Moyenne : –';
  if (game.config.kind === 'cricket') return `Moyenne : ${((s.marks / s.darts) * 3).toFixed(1).replace('.', ',')} touches / tour`;
  return `Moyenne : ${((s.points / s.darts) * 3).toFixed(1).replace('.', ',')} pts / tour`;
}

/** Termine la partie en cours (sans l'enregistrer si elle n'est pas finie). */
export function endGame() {
  write(K.game, null);
  write(K.live, null);
  go('');
}

function TurnBar({ game, state, flash }: { game: Game; state: GameState; flash: string | null }) {
  const [open, setOpen] = useState(false);
  const cur = state.current;
  const prev = state.visits.at(-1);
  if (!cur) return <div class="turnbar" aria-live="polite">{flash}</div>;
  const team = game.teams[cur.team];
  const slots = [0, 1, 2].map((i) => cur.dartsThrown[i]);
  let finish: string | null = null;
  if (game.config.kind === 'x01') {
    const rem = state.teams[cur.team].score;
    const c = state.teams[cur.team].opened ? checkout(rem, 3 - cur.dartsThrown.length, game.config.doubleOut) : null;
    if (c) finish = c.map(dartLabel).join(' · ');
  }
  return (
    <div class="turnbar" style={{ ...teamVars(team.color) }}>
      <div class="turn-who">
        <span class="turn-player">{cur.player}</span>
        <span class="turn-avg">{avgLine(game, state, cur.player, cur.team)}</span>
      </div>
      <div class="turn-darts" aria-label="Fléchettes de la volée">
        {slots.map((d) => (
          <span class={'slot' + (d ? ' filled' : '')}>{d ? dartLabel(d) : ''}</span>
        ))}
      </div>
      <div class="turn-info" aria-live="polite">
        {prev ? (
          <button class="prev-visit" onClick={() => setOpen(true)} aria-label="Voir les dernières volées">
            <span class="prev-name">{prev.player}</span> {visitText(game, prev)}
          </button>
        ) : (
          <span />
        )}
        {finish && <span class="finish">Finish : {finish}</span>}
      </div>
      {open && <VisitsDialog game={game} state={state} onClose={() => setOpen(false)} />}
    </div>
  );
}

function visitText(game: Game, v: Visit): string {
  const darts = v.darts.map(dartLabel).join(' · ');
  if (game.config.kind === 'x01') return `${darts} → ${v.bust ? 'bust' : v.value + ' pts'}`;
  return `${darts} → ${v.value} touche${v.value > 1 ? 's' : ''}`;
}

/** Les dernières volées, pour vérifier une saisie (et l'annuler si besoin). */
function VisitsDialog({ game, state, onClose }: { game: Game; state: GameState; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const last = state.visits.slice(-12).reverse();
  return (
    <dialog ref={ref} class="info visits" onClose={onClose} aria-labelledby="visits-title">
      <h2 id="visits-title">Dernières volées</h2>
      <ol class="visit-list">
        {last.map((v) => (
          <li style={{ ...teamVars(game.teams[v.team].color) }}>
            <span class="visit-head">
              <strong>{v.player}</strong>
              <small>tour {v.round + 1}</small>
            </span>
            <span class="visit-darts">{visitText(game, v)}</span>
          </li>
        ))}
      </ol>
      <p class="hint">Une erreur ? Utilise Annuler pour revenir fléchette par fléchette.</p>
      <button class="btn btn-primary" onClick={() => ref.current?.close()}>Fermer</button>
      <button class="icon-btn info-close" aria-label="Fermer" onClick={() => ref.current?.close()}>
        <IconX />
      </button>
    </dialog>
  );
}

function kcols(n: number, cricket: boolean) {
  if (!cricket) return 7;
  if (n <= 4) return n;
  if (n <= 8) return Math.ceil(n / 2);
  return 7;
}

function Keypad({
  game,
  mult,
  setMult,
  onDart,
  onUndo,
  onEndVisit,
  canUndo,
}: {
  game: Game;
  mult: Mult;
  setMult: (m: Mult) => void;
  onDart: (d: Dart) => void;
  onUndo: () => void;
  onEndVisit: () => void;
  canUndo: boolean;
}) {
  const cricket = game.config.kind === 'cricket';
  const nums = cricket ? (game.config as CricketConfig).targets.filter((t) => t !== BULL) : Array.from({ length: 20 }, (_, i) => i + 1);
  const hasBull = !cricket || (game.config as CricketConfig).targets.includes(BULL);
  const press = (seg: number) => onDart({ seg, mult: seg === BULL && mult === 3 ? 2 : mult });

  return (
    <div class={'keypad' + (cricket ? ' keypad-cricket' : '')} data-mult={mult}>
      <div class="mods">
        <button class="key mod" aria-pressed={mult === 2} onClick={() => setMult(mult === 2 ? 1 : 2)}>Double</button>
        <button class="key mod" aria-pressed={mult === 3} onClick={() => setMult(mult === 3 ? 1 : 3)}>Triple</button>
        <button class="key act" onClick={() => onDart({ seg: MISS, mult: 1 })}>Raté</button>
        <button class="key act" onClick={onEndVisit} aria-label="Fin de volée">Fin</button>
        <button class="key act" onClick={onUndo} disabled={!canUndo} aria-label="Annuler la dernière fléchette">
          <IconUndo size={20} />
        </button>
      </div>
      <div class="nums" style={{ '--kcols': kcols(nums.length + (hasBull ? 1 : 0), cricket) }}>
        {nums.map((n) => (
          <button class="key num" onClick={() => press(n)} aria-label={(mult === 3 ? 'Triple ' : mult === 2 ? 'Double ' : '') + n}>
            {mult > 1 && <small>{mult === 3 ? 'T' : 'D'}</small>}
            {n}
          </button>
        ))}
        {hasBull && (
          <button class="key num bull" disabled={mult === 3} onClick={() => press(BULL)} aria-label={mult === 2 ? 'Double bull (50)' : 'Bull simple (25)'}>
            {cricket ? (
              <>
                {mult === 2 && <small>D</small>}Bull
              </>
            ) : mult === 2 ? (
              '50'
            ) : (
              '25'
            )}
          </button>
        )}
      </div>
    </div>
  );
}

function statRows(game: Game, state: GameState) {
  const cricket = game.config.kind === 'cricket';
  return state.stats
    .filter((s) => s.darts > 0)
    .map((s: PlayerStats) => ({
      s,
      main: cricket ? ((s.marks / s.darts) * 3).toFixed(2) : ((s.points / s.darts) * 3).toFixed(1),
    }));
}

function StatsTable({ game, state }: { game: Game; state: GameState }) {
  const cricket = game.config.kind === 'cricket';
  const rows = statRows(game, state);
  if (!rows.length) return <p class="hint center pad">Les stats apparaissent dès la première fléchette.</p>;
  return (
    <div class="stats-wrap">
      <table class="stats">
        <thead>
          <tr>
            <th scope="col">Joueur</th>
            <th scope="col">{cricket ? 'Marques / volée' : 'Moyenne'}</th>
            <th scope="col">{cricket ? 'Meilleure' : 'Meilleure'}</th>
            {!cricket && <th scope="col">100+</th>}
            <th scope="col">Fléch.</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ s, main }) => (
            <tr>
              <th scope="row">
                <span class="dot" style={{ background: game.teams[s.team].color }} aria-hidden="true" />
                {s.name}
              </th>
              <td>{main}</td>
              <td>{s.best}</td>
              {!cricket && <td>{s.tons}</td>}
              <td>{s.darts}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function WinDialog({ game, state, onUndo }: { game: Game; state: GameState; onUndo: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const d = ref.current;
    if (d && open && !d.open) d.showModal();
  }, [open]);
  const winner = game.teams[state.winner!];
  const rematch = () => {
    // Revanche : mêmes équipes, l'équipe qui a commencé passe en dernier, et chaque équipe change de premier joueur.
    const teams = [...game.teams.slice(1), game.teams[0]].map((t) => ({
      ...t,
      players: t.players.length > 1 ? [...t.players.slice(1), t.players[0]] : t.players,
    }));
    write(K.game, { id: uid(), createdAt: Date.now(), updatedAt: Date.now(), config: game.config, teams, darts: [] } satisfies Game);
    ref.current?.close();
  };
  const scoreOf = (i: number) => state.teams[i].score;
  if (!open) {
    return (
      <div class="finished-bar">
        <span>
          <IconTrophy size={18} /> {winner.name} a gagné
        </span>
        <button class="btn btn-primary btn-sm" onClick={() => setOpen(true)}>Résultats</button>
      </div>
    );
  }
  return (
    <dialog ref={ref} class="win" onClose={() => setOpen(false)} aria-labelledby="win-title">
      <div class="win-head" style={{ ...teamVars(winner.color) }}>
        <IconTrophy size={36} />
        <h2 id="win-title">{winner.name}</h2>
        <p>{winner.players.length > 1 ? 'gagnent la partie' : 'gagne la partie'}</p>
      </div>
      <ol class="ranking">
        {state.ranking.map((i, k) => (
          <li>
            <span class="rank">{k + 1}</span>
            <span class="dot" style={{ background: game.teams[i].color }} aria-hidden="true" />
            <span class="rank-name">{game.teams[i].name}</span>
            <span class="rank-score">{scoreOf(i)}</span>
          </li>
        ))}
      </ol>
      <StatsTable game={game} state={state} />
      <div class="win-actions">
        <button class="btn btn-primary" onClick={rematch}>Revanche</button>
        <button class="btn btn-ghost" onClick={() => go('flechettes')}>Nouvelle partie</button>
        <button class="btn btn-ghost" onClick={() => { ref.current?.close(); onUndo(); }}>Annuler la dernière fléchette</button>
        <button class="icon-btn close" aria-label="Fermer" onClick={() => ref.current?.close()}>
          <IconX />
        </button>
      </div>
    </dialog>
  );
}
