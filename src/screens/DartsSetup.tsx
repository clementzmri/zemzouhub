import { useState, useMemo } from 'preact/hooks';
import { Header, go } from '../app';
import { useStored, K, DEFAULTS, read, write } from '../lib/store';
import { GameConfig, GameTeam, Game, DEFAULT_CRICKET_TARGETS, randomCricketTargets, BULL, targetLabel, replay } from '../lib/darts';
import { TEAM_COLORS, teamSizes } from '../lib/teams';
import { uid, shuffle } from '../lib/random';
import { IconPlay, IconShuffle } from '../icons';
import { Stepper } from './Draw';
import { Toggle } from './Settings';
import { RosterPicker } from './Roster';
import { goOnline } from '../lib/live';
import { makeDraw } from '../lib/drawing';

type Mode = 'cricket' | 'cutthroat' | 'noscore' | '501' | '301' | '701';
type TeamSource = 'solo' | 'random' | 'draw';

interface DartsPrefs {
  mode: Mode;
  targets: number[];
  doubleOut: boolean;
  doubleIn: boolean;
  source: TeamSource;
  rounds: number;
}

/** Nombre de tours par défaut. */
export const MAX_ROUNDS = 20;

const DEFAULT_PREFS: DartsPrefs = {
  mode: 'cutthroat',
  targets: DEFAULT_CRICKET_TARGETS,
  doubleOut: true,
  doubleIn: false,
  source: 'solo',
  rounds: MAX_ROUNDS,
};

const MODES: { id: Mode; label: string }[] = [
  { id: 'cutthroat', label: 'Cut-throat' },
  { id: 'cricket', label: 'Cricket' },
  { id: 'noscore', label: 'Sans points' },
  { id: '501', label: '501' },
  { id: '301', label: '301' },
  { id: '701', label: '701' },
];

export function modeLabel(c: GameConfig): string {
  if (c.kind === 'x01') return String(c.start);
  const base = c.variant === 'cutthroat' ? 'Cricket cut-throat' : c.variant === 'noscore' ? 'Cricket sans points' : 'Cricket';
  const classic = c.targets.length === 7 && DEFAULT_CRICKET_TARGETS.every((t) => c.targets.includes(t));
  return classic ? base : base + ' exotique';
}

/** Nom court pour l'en-tête de la partie. */
export function shortModeLabel(c: GameConfig): string {
  if (c.kind === 'x01') return String(c.start);
  return c.variant === 'cutthroat' ? 'Cut-throat' : c.variant === 'noscore' ? 'Sans points' : 'Cricket';
}

export function buildConfig(p: DartsPrefs): GameConfig {
  if (p.mode === 'cricket' || p.mode === 'cutthroat' || p.mode === 'noscore') {
    const variant = p.mode === 'cricket' ? 'standard' : p.mode;
    return { kind: 'cricket', variant, targets: p.targets.length ? p.targets : DEFAULT_CRICKET_TARGETS, maxRounds: p.rounds ?? MAX_ROUNDS };
  }
  return { kind: 'x01', start: Number(p.mode), doubleOut: p.doubleOut, doubleIn: p.doubleIn, maxRounds: p.rounds ?? MAX_ROUNDS };
}

/** Le nom affiché d'une équipe dans une partie = ses joueurs. */
export function playersLabel(players: string[]) {
  return players.join(' & ');
}

export function DartsSetup() {
  const [players] = useStored(K.players, DEFAULTS.players);
  const [present] = useStored(K.present, DEFAULTS.present);
  const [lastDraw] = useStored(K.lastDraw, DEFAULTS.lastDraw);
  const [current] = useStored(K.game, DEFAULTS.game);
  const [drawPrefs, setDrawPrefs] = useStored(K.drawPrefs, DEFAULTS.drawPrefs);
  const [settings] = useStored(K.settings, DEFAULTS.settings);
  const [prefsRaw, setPrefs] = useStored<DartsPrefs>(K.dartsPrefs, DEFAULT_PREFS);
  const prefs = { ...DEFAULT_PREFS, ...prefsRaw };
  const set = (patch: Partial<DartsPrefs>) => setPrefs({ ...prefs, ...patch });
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p.name])), [players]);
  const [online, setOnline] = useState(true);

  // Arrivée depuis l'écran du tirage : on prend directement ces équipes.
  useMemo(() => {
    const flag = read<number | null>('dartsFromDraw', null);
    if (flag) {
      write('dartsFromDraw', null);
      if (lastDraw?.at === flag) setPrefs({ ...prefs, source: 'draw' });
    }
  }, []);

  const here = players.filter((p) => present.includes(p.id));
  const source: TeamSource = prefs.source === 'draw' && !lastDraw ? 'solo' : prefs.source;
  const sizes = teamSizes(here.length, drawPrefs);
  const isCricket = prefs.mode === 'cricket' || prefs.mode === 'cutthroat' || prefs.mode === 'noscore';
  const running = current && replay(current).winner === null;

  const drawTeamsLabel = (lastDraw?.teams ?? []).map((t) => playersLabel(t.playerIds.map((id) => byId.get(id) ?? '?')));
  const canStart = (source === 'draw' ? (lastDraw?.teams.length ?? 0) >= 1 : here.length >= (source === 'random' ? 2 : 1)) && (!isCricket || prefs.targets.length > 0);

  const buildTeams = (): GameTeam[] => {
    if (source === 'solo') {
      return shuffle(here).map((p, i) => ({ id: uid(), name: p.name, color: TEAM_COLORS[i % TEAM_COLORS.length], players: [p.name] }));
    }
    const d = source === 'random' ? makeDraw(here, drawPrefs) : lastDraw!;
    return d.teams.map((t) => {
      const ps = t.playerIds.map((id) => byId.get(id) ?? '?');
      return { id: uid(), name: playersLabel(ps), color: t.color, players: ps };
    });
  };

  const start = () => {
    const teams = buildTeams();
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
          <div class="modes" role="radiogroup" aria-label="Jeu">
            {MODES.map((m) => (
              <button role="radio" aria-checked={prefs.mode === m.id} class="mode" onClick={() => set({ mode: m.id })}>
                {m.label}
              </button>
            ))}
          </div>
          {isCricket ? (
            <>
              <div class="target-grid" role="group" aria-label="Numéros en jeu">
                {[...Array.from({ length: 20 }, (_, i) => 20 - i), BULL].map((t) => (
                  <button class="target-toggle" aria-pressed={prefs.targets.includes(t)} onClick={() => toggleTarget(t)}>
                    {targetLabel(t)}
                  </button>
                ))}
              </div>
              <div class="row-gap">
                <button class="btn btn-ghost btn-sm" onClick={() => set({ targets: DEFAULT_CRICKET_TARGETS })}>Classique</button>
                <button class="btn btn-ghost btn-sm" onClick={() => set({ targets: randomCricketTargets() })}>
                  <IconShuffle size={16} /> Cricket exotique
                </button>
              </div>
            </>
          ) : (
            <>
              <Toggle label="Finir sur une double (double out)" checked={prefs.doubleOut} onChange={(v) => set({ doubleOut: v })} />
              <Toggle label="Commencer sur une double (double in)" checked={prefs.doubleIn} onChange={(v) => set({ doubleIn: v })} />
            </>
          )}
          <Stepper label={prefs.rounds === 0 ? 'tours (illimité)' : 'tours'} value={prefs.rounds} min={0} max={50} onChange={(v) => set({ rounds: v })} />
        </section>

        <RosterPicker title="Qui joue ?" />

        <section class="card">
          <div class="segmented" role="radiogroup" aria-label="Équipes">
            <button role="radio" aria-checked={source === 'solo'} onClick={() => set({ source: 'solo' })}>Chacun pour soi</button>
            <button role="radio" aria-checked={source === 'random'} onClick={() => set({ source: 'random' })}>Équipes tirées</button>
            {lastDraw && (
              <button role="radio" aria-checked={source === 'draw'} onClick={() => set({ source: 'draw' })}>
                Dernier tirage
              </button>
            )}
          </div>
          {source === 'solo' && <p class="hint">Ordre de passage tiré au sort au lancement.</p>}
          {source === 'random' && (
            <>
              <div class="segmented small" role="radiogroup" aria-label="Type de tirage">
                <button role="radio" aria-checked={drawPrefs.mode === 'teams'} onClick={() => setDrawPrefs({ ...drawPrefs, mode: 'teams' })}>
                  Nombre d’équipes
                </button>
                <button role="radio" aria-checked={drawPrefs.mode === 'size'} onClick={() => setDrawPrefs({ ...drawPrefs, mode: 'size' })}>
                  Joueurs par équipe
                </button>
              </div>
              <Stepper
                label={drawPrefs.mode === 'teams' ? 'équipes' : 'par équipe'}
                value={drawPrefs.value}
                min={1}
                max={12}
                onChange={(v) => setDrawPrefs({ ...drawPrefs, value: v })}
              />
              <p class="preview" aria-live="polite">
                {here.length < 2 ? 'Coche au moins 2 joueurs.' : `${sizes.length} équipes (${sizes.join(' · ')}), tirées au lancement`}
              </p>
            </>
          )}
          {source === 'draw' && (
            <ol class="draw-teams">
              {drawTeamsLabel.map((t, i) => (
                <li>
                  <span class="dot" style={{ background: lastDraw!.teams[i].color }} aria-hidden="true" />
                  {t}
                </li>
              ))}
            </ol>
          )}
        </section>
      </main>
      <div class="dock">
        {settings.pseudo ? (
          <div class="dock-toggle">
            <Toggle label="Partie en ligne (visible par les zays)" checked={online} onChange={setOnline} />
          </div>
        ) : null}
        <button class="btn btn-primary btn-xl" disabled={!canStart} onClick={start}>
          <IconPlay /> {running ? 'Remplacer la partie en cours' : 'Lancer la partie'}
        </button>
      </div>
    </>
  );
}
