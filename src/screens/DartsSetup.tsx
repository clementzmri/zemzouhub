import { teamVars } from '../lib/teams';
import { useState, useMemo } from 'preact/hooks';
import { Header, go } from '../app';
import { useStored, K, DEFAULTS, read, write } from '../lib/store';
import { GameConfig, GameTeam, Game, DEFAULT_CRICKET_TARGETS, randomCricketTargets, BULL, targetLabel, replay } from '../lib/darts';
import { TEAM_COLORS } from '../lib/teams';
import { uid, shuffle } from '../lib/random';
import { IconPlay, IconShuffle, IconBack, IconX, IconCheck } from '../icons';
import { Stepper } from './Draw';
import { Toggle } from './Settings';
import { goOnline } from '../lib/live';

type Mode = 'cricket' | 'cutthroat' | 'noscore' | '501' | '301' | '701';

interface DartsPrefs {
  mode: Mode;
  targets: number[];
  doubleOut: boolean;
  doubleIn: boolean;
  maxRounds: number;
  source: 'draw' | 'solo';
}

const DEFAULT_PREFS: DartsPrefs = {
  mode: 'cutthroat',
  targets: DEFAULT_CRICKET_TARGETS,
  doubleOut: true,
  doubleIn: false,
  maxRounds: 0,
  source: 'solo',
};

const MODES: { id: Mode; label: string; sub: string }[] = [
  { id: 'cutthroat', label: 'Cricket cut-throat', sub: 'Tes points vont aux autres. Le plus bas gagne.' },
  { id: 'cricket', label: 'Cricket', sub: 'Ferme tes numéros, marque sur ceux des autres.' },
  { id: 'noscore', label: 'Cricket sans points', sub: 'Le premier à tout fermer gagne.' },
  { id: '501', label: '501', sub: 'Descendre à zéro.' },
  { id: '301', label: '301', sub: 'Version courte.' },
  { id: '701', label: '701', sub: 'Pour les longues soirées.' },
];

export function modeLabel(c: GameConfig): string {
  if (c.kind === 'x01') return String(c.start);
  const base = c.variant === 'cutthroat' ? 'Cricket cut-throat' : c.variant === 'noscore' ? 'Cricket sans points' : 'Cricket';
  const classic = c.targets.length === 7 && DEFAULT_CRICKET_TARGETS.every((t) => c.targets.includes(t));
  return classic ? base : base + ' exotique';
}

export function buildConfig(p: DartsPrefs): GameConfig {
  if (p.mode === 'cricket' || p.mode === 'cutthroat' || p.mode === 'noscore') {
    const variant = p.mode === 'cricket' ? 'standard' : p.mode;
    return { kind: 'cricket', variant, targets: p.targets.length ? p.targets : DEFAULT_CRICKET_TARGETS, maxRounds: p.maxRounds };
  }
  return { kind: 'x01', start: Number(p.mode), doubleOut: p.doubleOut, doubleIn: p.doubleIn, maxRounds: p.maxRounds };
}

export function DartsSetup() {
  const [players] = useStored(K.players, DEFAULTS.players);
  const [present] = useStored(K.present, DEFAULTS.present);
  const [lastDraw] = useStored(K.lastDraw, DEFAULTS.lastDraw);
  const [current] = useStored(K.game, DEFAULTS.game);
  const [prefsRaw, setPrefs] = useStored<DartsPrefs>(K.dartsPrefs, DEFAULT_PREFS);
  const prefs = { ...DEFAULT_PREFS, ...prefsRaw };
  const set = (patch: Partial<DartsPrefs>) => setPrefs({ ...prefs, ...patch });
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p.name])), [players]);

  const fromDraw = useMemo(() => {
    const flag = read<number | null>('dartsFromDraw', null);
    if (flag) write('dartsFromDraw', null);
    const ok = flag != null && lastDraw?.at === flag;
    if (ok) setPrefs({ ...prefs, source: 'draw' });
    return ok;
  }, []);
  const initialSource = fromDraw ? 'draw' : prefs.source === 'draw' && lastDraw ? 'draw' : 'solo';
  const [source, setSource] = useState<'draw' | 'solo'>(initialSource);

  const teamsFromDraw = (): GameTeam[] =>
    (lastDraw?.teams ?? []).map((t) => ({ id: uid(), name: t.name, color: t.color, players: t.playerIds.map((id) => byId.get(id) ?? '?') }));
  const teamsSolo = (): GameTeam[] => {
    const here = players.filter((p) => present.includes(p.id));
    const list = here.length >= 1 ? here : players.slice(0, 2);
    return list.map((p, i) => ({ id: uid(), name: p.name, color: TEAM_COLORS[i % TEAM_COLORS.length], players: [p.name] }));
  };
  const [teams, setTeams] = useState<GameTeam[]>(() => (initialSource === 'draw' ? teamsFromDraw() : teamsSolo()));
  const [guest, setGuest] = useState('');
  const [settings] = useStored(K.settings, DEFAULTS.settings);
  const [online, setOnline] = useState(true);

  const switchSource = (s: 'draw' | 'solo') => {
    setSource(s);
    set({ source: s });
    setTeams(s === 'draw' ? teamsFromDraw() : teamsSolo());
  };

  const moveTeam = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= teams.length) return;
    const t = teams.slice();
    [t[i], t[j]] = [t[j], t[i]];
    setTeams(t);
  };
  const rotatePlayers = (i: number) =>
    setTeams(teams.map((t, k) => (k === i && t.players.length > 1 ? { ...t, players: [...t.players.slice(1), t.players[0]] } : t)));
  const removeTeam = (i: number) => setTeams(teams.filter((_, k) => k !== i));
  const addGuest = () => {
    const n = guest.trim();
    if (!n) return;
    setTeams([...teams, { id: uid(), name: n, color: TEAM_COLORS[teams.length % TEAM_COLORS.length], players: [n] }]);
    setGuest('');
  };

  const isCricket = prefs.mode === 'cricket' || prefs.mode === 'cutthroat' || prefs.mode === 'noscore';
  const running = current && replay(current).winner === null;

  const start = () => {
    const game: Game = { id: uid(), createdAt: Date.now(), updatedAt: Date.now(), config: buildConfig(prefs), teams, darts: [] };
    write(K.game, game);
    if (online && settings.pseudo) goOnline(`${modeLabel(game.config)} · ${teams.map((t) => t.name).join(' vs ')}`);
    else if (!online) write(K.live, null);
    go('partie');
  };

  const toggleTarget = (t: number) => {
    const has = prefs.targets.includes(t);
    const next = has ? prefs.targets.filter((x) => x !== t) : [...prefs.targets, t];
    set({ targets: next.sort((a, b) => b - a) });
  };

  return (
    <>
      <Header title="Fléchettes" right={running && <button class="btn btn-ghost btn-sm" onClick={() => go('partie')}>Partie en cours</button>} />
      <main class="page with-dock">
        <section class="card">
          <h2 class="h2">Jeu</h2>
          <div class="modes" role="radiogroup" aria-label="Jeu">
            {MODES.map((m) => (
              <button role="radio" aria-checked={prefs.mode === m.id} class="mode" onClick={() => set({ mode: m.id })}>
                <strong>{m.label}</strong>
                <span>{m.sub}</span>
              </button>
            ))}
          </div>
        </section>

        {isCricket ? (
          <section class="card">
            <div class="row-between">
              <h2 class="h2">Numéros en jeu</h2>
              <span class="count">{prefs.targets.length}</span>
            </div>
            <div class="target-grid" role="group" aria-label="Numéros en jeu">
              {[...Array.from({ length: 20 }, (_, i) => 20 - i), BULL].map((t) => (
                <button class="target-toggle" aria-pressed={prefs.targets.includes(t)} onClick={() => toggleTarget(t)}>
                  {targetLabel(t)}
                </button>
              ))}
            </div>
            <div class="row-gap">
              <button class="btn btn-ghost btn-sm" onClick={() => set({ targets: DEFAULT_CRICKET_TARGETS })}>Classique 15–20 + Bull</button>
              <button class="btn btn-ghost btn-sm" onClick={() => set({ targets: randomCricketTargets() })}>
                <IconShuffle size={16} /> Cricket exotique
              </button>
            </div>
          </section>
        ) : (
          <section class="card">
            <Toggle label="Finir sur une double (double out)" checked={prefs.doubleOut} onChange={(v) => set({ doubleOut: v })} />
            <Toggle label="Commencer sur une double (double in)" checked={prefs.doubleIn} onChange={(v) => set({ doubleIn: v })} />
          </section>
        )}

        <section class="card">
          <h2 class="h2">Limite de tours</h2>
          <Stepper label={prefs.maxRounds === 0 ? 'illimité' : 'tours'} value={prefs.maxRounds} min={0} max={40} onChange={(v) => set({ maxRounds: v })} />
        </section>

        <section class="card">
          <div class="row-between">
            <h2 class="h2">Joueurs et ordre de passage</h2>
          </div>
          <div class="segmented" role="radiogroup" aria-label="Qui joue">
            <button role="radio" aria-checked={source === 'solo'} onClick={() => switchSource('solo')}>Chacun pour soi</button>
            <button role="radio" aria-checked={source === 'draw'} disabled={!lastDraw} onClick={() => switchSource('draw')}>
              Équipes du tirage
            </button>
          </div>
          {source === 'solo' && <p class="hint">Les joueurs cochés « présents » dans le tirage d’équipes. Tu peux ajouter un invité ci-dessous.</p>}
          <ol class="setup-teams">
            {teams.map((t, i) => (
              <li class="setup-team" style={{ ...teamVars(t.color) }}>
                <div class="setup-team-main">
                  <span class="team-num">{i + 1}</span>
                  <div class="setup-team-text">
                    <strong>{t.name}</strong>
                    {t.players.length > 1 && (
                      <span class="rotation">
                        {t.players.map((p, k) => (
                          <span>
                            {k > 0 && ' → '}
                            <span class={k === 0 ? 'first' : ''}>{p}</span>
                          </span>
                        ))}
                      </span>
                    )}
                  </div>
                </div>
                <div class="setup-team-actions">
                  {t.players.length > 1 && (
                    <button class="btn btn-ghost btn-sm" onClick={() => rotatePlayers(i)} aria-label={`Changer qui commence dans ${t.name}`}>
                      Qui commence
                    </button>
                  )}
                  <button class="icon-btn" aria-label="Monter" disabled={i === 0} onClick={() => moveTeam(i, -1)}>
                    <IconBack size={18} style={{ transform: 'rotate(90deg)' }} />
                  </button>
                  <button class="icon-btn" aria-label="Descendre" disabled={i === teams.length - 1} onClick={() => moveTeam(i, 1)}>
                    <IconBack size={18} style={{ transform: 'rotate(-90deg)' }} />
                  </button>
                  <button class="icon-btn" aria-label={`Retirer ${t.name}`} onClick={() => removeTeam(i)}>
                    <IconX size={18} />
                  </button>
                </div>
              </li>
            ))}
          </ol>
          <div class="row-gap">
            <button class="btn btn-ghost btn-sm" disabled={teams.length < 2} onClick={() => setTeams(shuffle(teams))}>
              <IconShuffle size={16} /> Ordre au hasard
            </button>
          </div>
          <form
            class="add-row"
            onSubmit={(e) => {
              e.preventDefault();
              addGuest();
            }}
          >
            <label class="sr-only" for="guest">Ajouter un joueur pour cette partie</label>
            <input id="guest" value={guest} placeholder="Ajouter un joueur pour cette partie…" onInput={(e) => setGuest(e.currentTarget.value)} />
            <button class="btn btn-primary" aria-label="Ajouter" disabled={!guest.trim()}>
              <IconCheck />
            </button>
          </form>
          {source === 'solo' && players.length === 0 && (
            <button class="btn btn-ghost btn-sm" onClick={() => go('tirage')}>Enregistrer mes potes dans le tirage d’équipes</button>
          )}
        </section>
      </main>
      <div class="dock">
        {settings.pseudo ? (
          <div class="dock-toggle">
            <Toggle label="Partie en ligne (visible par les zays)" checked={online} onChange={setOnline} />
          </div>
        ) : null}
        <button class="btn btn-primary btn-xl" disabled={teams.length < 1 || (isCricket && prefs.targets.length === 0)} onClick={start}>
          <IconPlay /> {running ? 'Remplacer la partie en cours' : 'Lancer la partie'}
        </button>
      </div>
    </>
  );
}
