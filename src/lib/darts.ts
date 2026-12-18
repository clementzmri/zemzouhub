/**
 * Moteur de comptage des fléchettes. Une partie est stockée comme une simple liste de
 * fléchettes ; tout l'état (scores, tours, joueur courant, vainqueur) est recalculé en
 * rejouant cette liste. Annuler = retirer la dernière fléchette.
 */

export type Mult = 1 | 2 | 3;
export const BULL = 25;
export const MISS = 0;

export interface Dart {
  /** 1–20, 25 pour le bull, 0 pour une fléchette ratée. */
  seg: number;
  mult: Mult;
}

export interface GameTeam {
  id: string;
  name: string;
  color: string;
  /** Noms des joueurs dans l'ordre de passage. */
  players: string[];
}

export type CricketVariant = 'standard' | 'cutthroat' | 'noscore';

export interface CricketConfig {
  kind: 'cricket';
  variant: CricketVariant;
  /** Numéros en jeu (25 = bull). */
  targets: number[];
  /** Nombre de tours maximum (0 = illimité). */
  maxRounds: number;
}

export interface X01Config {
  kind: 'x01';
  start: number;
  doubleOut: boolean;
  doubleIn: boolean;
  maxRounds: number;
}

export type GameConfig = CricketConfig | X01Config;

export interface Game {
  id: string;
  createdAt: number;
  config: GameConfig;
  teams: GameTeam[];
  darts: Dart[];
  finishedAt?: number;
  /** Horodatage de la dernière modification (partage en direct). */
  updatedAt?: number;
}

export interface Visit {
  team: number;
  player: string;
  round: number;
  darts: Dart[];
  /** Points marqués (x01) ou marques comptées (cricket). */
  value: number;
  bust: boolean;
}

export interface PlayerStats {
  name: string;
  team: number;
  darts: number;
  points: number; // x01 : points marqués
  marks: number; // cricket : marques utiles
  best: number; // meilleure volée
  tons: number; // volées de 100+ (x01)
  max180: number;
}

export interface TeamState {
  score: number;
  /** Cricket : marques par numéro. */
  marks: Record<number, number>;
  /** x01 : la double d'entrée a été faite. */
  opened: boolean;
}

export interface GameState {
  teams: TeamState[];
  visits: Visit[];
  current: { team: number; player: string; round: number; dartsThrown: Dart[] } | null;
  winner: number | null;
  /** Classement final (indices d'équipes) quand la partie est finie. */
  ranking: number[];
  stats: PlayerStats[];
}

export function dartPoints(d: Dart): number {
  return d.seg === MISS ? 0 : d.seg * d.mult;
}

export function dartLabel(d: Dart): string {
  if (d.seg === MISS) return 'Raté';
  if (d.seg === BULL) return d.mult === 2 ? 'Bull' : '25';
  return (d.mult === 3 ? 'T' : d.mult === 2 ? 'D' : '') + d.seg;
}

export function targetLabel(t: number): string {
  return t === BULL ? 'Bull' : String(t);
}

export const DEFAULT_CRICKET_TARGETS = [20, 19, 18, 17, 16, 15, BULL];

/** Numéros tirés au hasard pour un cricket « exotique » : 6 numéros + bull. */
export function randomCricketTargets(rng: () => number = Math.random): number[] {
  const nums = Array.from({ length: 20 }, (_, i) => i + 1);
  for (let i = nums.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [nums[i], nums[j]] = [nums[j], nums[i]];
  }
  return [...nums.slice(0, 6).sort((a, b) => b - a), BULL];
}

function playerFor(teams: GameTeam[], team: number, round: number) {
  const ps = teams[team].players;
  return ps.length ? ps[round % ps.length] : teams[team].name;
}

export function replay(game: Game): GameState {
  const { config, teams } = game;
  const n = teams.length;
  const ts: TeamState[] = teams.map(() => ({
    score: config.kind === 'x01' ? config.start : 0,
    marks: {},
    opened: config.kind === 'x01' ? !config.doubleIn : true,
  }));
  const statsMap = new Map<string, PlayerStats>();
  const stat = (name: string, team: number) => {
    const k = team + ':' + name;
    let s = statsMap.get(k);
    if (!s) {
      s = { name, team, darts: 0, points: 0, marks: 0, best: 0, tons: 0, max180: 0 };
      statsMap.set(k, s);
    }
    return s;
  };
  teams.forEach((t, i) => t.players.forEach((p) => stat(p, i)));

  const visits: Visit[] = [];
  let winner: number | null = null;
  let visitIndex = 0;
  let cur: Visit | null = null;
  let visitStartScore = 0;
  let visitStartOpened = true;

  const startVisit = () => {
    const team = visitIndex % n;
    const round = Math.floor(visitIndex / n);
    cur = { team, round, player: playerFor(teams, team, round), darts: [], value: 0, bust: false };
    visitStartScore = ts[team].score;
    visitStartOpened = ts[team].opened;
  };
  const endVisit = () => {
    const v = cur!;
    visits.push(v);
    const s = stat(v.player, v.team);
    s.best = Math.max(s.best, v.value);
    if (config.kind === 'x01') {
      if (v.value >= 100) s.tons++;
      if (v.value === 180) s.max180++;
    }
    visitIndex++;
    cur = null;
  };

  const maxRounds = config.maxRounds > 0 ? config.maxRounds : Infinity;

  for (const d of game.darts) {
    if (winner !== null) break;
    if (Math.floor(visitIndex / n) >= maxRounds) break;
    if (!cur) startVisit();
    const v = cur! as Visit;
    const me = ts[v.team];
    v.darts.push(d);
    const s = stat(v.player, v.team);
    s.darts++;

    if (config.kind === 'cricket') {
      const t = d.seg;
      if (config.targets.includes(t)) {
        for (let h = 0; h < d.mult; h++) {
          const m = me.marks[t] ?? 0;
          if (m < 3) {
            me.marks[t] = m + 1;
            v.value++;
            s.marks++;
          } else if (config.variant !== 'noscore') {
            const open = ts.map((o, i) => i !== v.team && (o.marks[t] ?? 0) < 3);
            if (!open.some(Boolean)) continue;
            v.value++;
            s.marks++;
            if (config.variant === 'standard') me.score += t;
            else open.forEach((isOpen, i) => isOpen && (ts[i].score += t));
          }
        }
      }
      if (cricketWins(config, ts, v.team)) winner = v.team;
    } else {
      const pts = dartPoints(d);
      if (!me.opened) {
        if (d.mult === 2 && d.seg !== MISS) me.opened = true;
        else {
          if (v.darts.length === 3) endVisit();
          continue;
        }
      }
      const next = me.score - pts;
      const bust = next < 0 || (config.doubleOut && next === 1) || (next === 0 && config.doubleOut && d.mult !== 2);
      if (bust) {
        me.score = visitStartScore;
        me.opened = visitStartOpened;
        s.points -= v.value;
        v.value = 0;
        v.bust = true;
        endVisit();
        continue;
      }
      me.score = next;
      v.value += pts;
      s.points += pts;
      if (next === 0) winner = v.team;
    }

    if (winner !== null || v.darts.length === 3) endVisit();
  }

  const roundsDone = Math.floor(visitIndex / n) >= maxRounds;
  let ranking: number[] = [];
  if (winner === null && roundsDone) {
    ranking = rankTeams(config, ts);
    winner = ranking[0];
  } else if (winner !== null) {
    ranking = [winner, ...rankTeams(config, ts).filter((i) => i !== winner)];
  }

  let current: GameState['current'] = null;
  if (winner === null) {
    if (cur) {
      const c = cur as Visit;
      current = { team: c.team, player: c.player, round: c.round, dartsThrown: c.darts };
    } else {
      const team = visitIndex % n;
      const round = Math.floor(visitIndex / n);
      current = { team, player: playerFor(teams, team, round), round, dartsThrown: [] };
    }
  } else if (cur) {
    visits.push(cur);
  }

  return { teams: ts, visits, current, winner, ranking, stats: [...statsMap.values()] };
}

function cricketWins(cfg: CricketConfig, ts: TeamState[], team: number): boolean {
  const me = ts[team];
  const closed = cfg.targets.every((t) => (me.marks[t] ?? 0) >= 3);
  if (!closed) return false;
  if (cfg.variant === 'noscore') return true;
  const others = ts.filter((_, i) => i !== team);
  if (cfg.variant === 'standard') return others.every((o) => me.score >= o.score);
  return others.every((o) => me.score <= o.score);
}

function totalMarks(cfg: GameConfig, t: TeamState) {
  return cfg.kind === 'cricket' ? cfg.targets.reduce((s, x) => s + Math.min(3, t.marks[x] ?? 0), 0) : 0;
}

/** Classement quand la partie s'arrête à la limite de tours. */
export function rankTeams(cfg: GameConfig, ts: TeamState[]): number[] {
  const idx = ts.map((_, i) => i);
  return idx.sort((a, b) => {
    const A = ts[a];
    const B = ts[b];
    if (cfg.kind === 'x01') return A.score - B.score;
    if (cfg.variant === 'noscore') return totalMarks(cfg, B) - totalMarks(cfg, A);
    if (cfg.variant === 'standard') return B.score - A.score || totalMarks(cfg, B) - totalMarks(cfg, A);
    return A.score - B.score || totalMarks(cfg, B) - totalMarks(cfg, A);
  });
}

/** Termine la volée en cours en complétant avec des fléchettes ratées. */
export function missesToEndVisit(state: GameState): number {
  if (!state.current) return 0;
  return 3 - state.current.dartsThrown.length;
}

// ---------------------------------------------------------------------------
// Suggestions de finish (x01)

interface Option {
  d: Dart;
  cost: number;
}

const SETUP: Option[] = [];
const FINISH_DOUBLE: Option[] = [];
const FINISH_ANY: Option[] = [];
{
  const trebleCost: Record<number, number> = { 20: 0, 19: 1, 18: 2, 17: 3 };
  for (let s = 1; s <= 20; s++) {
    SETUP.push({ d: { seg: s, mult: 3 }, cost: trebleCost[s] ?? 5 });
    SETUP.push({ d: { seg: s, mult: 1 }, cost: s >= 10 ? 3 : 4 });
    SETUP.push({ d: { seg: s, mult: 2 }, cost: 7 });
  }
  SETUP.push({ d: { seg: BULL, mult: 1 }, cost: 6 });
  SETUP.push({ d: { seg: BULL, mult: 2 }, cost: 8 });
  const doubleCost: Record<number, number> = { 20: 0, 16: 1, 18: 2, 12: 3, 10: 4, 8: 5, 14: 6, 4: 6 };
  for (let s = 1; s <= 20; s++) FINISH_DOUBLE.push({ d: { seg: s, mult: 2 }, cost: doubleCost[s] ?? 7 });
  FINISH_DOUBLE.push({ d: { seg: BULL, mult: 2 }, cost: 8 });
  FINISH_ANY.push(...SETUP);
}

/** Meilleur finish pour `remaining` points avec `darts` fléchettes, ou null. */
export function checkout(remaining: number, darts: number, doubleOut: boolean): Dart[] | null {
  if (remaining <= 0 || darts <= 0) return null;
  if (doubleOut && remaining > 170) return null;
  const finishers = doubleOut ? FINISH_DOUBLE : FINISH_ANY;
  let best: { path: Dart[]; cost: number } | null = null;
  for (let count = 1; count <= darts; count++) {
    const search = (left: number, k: number, path: Dart[], cost: number) => {
      if (best && cost >= best.cost) return;
      if (k === 1) {
        for (const f of finishers) {
          if (dartPoints(f.d) === left) {
            const c = cost + f.cost;
            if (!best || c < best.cost) best = { path: [...path, f.d], cost: c };
          }
        }
        return;
      }
      for (const o of SETUP) {
        const p = dartPoints(o.d);
        if (p < left) search(left - p, k - 1, [...path, o.d], cost + o.cost);
      }
    };
    search(remaining, count, [], 0);
    if (best) return (best as { path: Dart[] }).path;
  }
  return null;
}
