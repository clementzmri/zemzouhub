import { Rng, defaultRng, shuffle, pick } from './random';

export interface Player {
  id: string;
  name: string;
  /** Niveau 1 à 5, utilisé seulement si l'équilibrage est activé. */
  level: number;
  /** Dernière modification (ms), pour fusionner la liste commune. */
  updatedAt?: number;
}

export interface DrawOptions {
  /** 'teams' = nombre d'équipes fixé ; 'size' = nombre de joueurs par équipe fixé. */
  mode: 'teams' | 'size';
  value: number;
  /** Équilibrer les équipes selon le niveau des joueurs. */
  balance: boolean;
  /** Éviter de reformer les mêmes duos que lors du tirage précédent. */
  avoidRepeat: boolean;
  /** Composition du tirage précédent (ids des joueurs par équipe). */
  previous?: string[][];
  /** Paires de joueurs à ne jamais mettre ensemble. */
  apart?: [string, string][];
  /** Paires de joueurs à toujours mettre ensemble. */
  together?: [string, string][];
}

export interface DrawResult {
  teams: Player[][];
  /** Ordre de passage des équipes (indices dans teams). */
  order: number[];
  /** Avertissements lisibles (contrainte impossible, etc.). */
  warnings: string[];
}

/** Tailles des équipes : réparties le plus équitablement possible, les plus grosses en premier. */
export function teamSizes(n: number, opts: Pick<DrawOptions, 'mode' | 'value'>): number[] {
  if (n <= 0) return [];
  let k: number;
  if (opts.mode === 'teams') k = Math.max(1, Math.min(n, Math.floor(opts.value)));
  else k = Math.max(1, Math.floor(n / Math.max(1, Math.floor(opts.value))));
  const base = Math.floor(n / k);
  const extra = n % k;
  return Array.from({ length: k }, (_, i) => base + (i < extra ? 1 : 0));
}

function pairKey(a: string, b: string) {
  return a < b ? a + '|' + b : b + '|' + a;
}

interface Scorer {
  (teams: Player[][]): number;
}

function makeScorer(opts: DrawOptions): Scorer {
  const prevPairs = new Set<string>();
  if (opts.avoidRepeat && opts.previous) {
    for (const t of opts.previous)
      for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) prevPairs.add(pairKey(t[i], t[j]));
  }
  const apart = (opts.apart ?? []).map(([a, b]) => pairKey(a, b));
  const together = (opts.together ?? []).map(([a, b]) => pairKey(a, b));
  return (teams) => {
    let score = 0;
    const teamOf = new Map<string, number>();
    teams.forEach((t, i) => t.forEach((p) => teamOf.set(p.id, i)));
    for (const key of apart) {
      const [a, b] = key.split('|');
      if (teamOf.has(a) && teamOf.has(b) && teamOf.get(a) === teamOf.get(b)) score += 1000;
    }
    for (const key of together) {
      const [a, b] = key.split('|');
      if (teamOf.has(a) && teamOf.has(b) && teamOf.get(a) !== teamOf.get(b)) score += 1000;
    }
    if (prevPairs.size) {
      for (const t of teams)
        for (let i = 0; i < t.length; i++)
          for (let j = i + 1; j < t.length; j++) if (prevPairs.has(pairKey(t[i].id, t[j].id))) score += 10;
    }
    if (opts.balance) {
      // Compare la force moyenne (une équipe de 3 n'est pas pénalisée face à une équipe de 2).
      const avgs = teams.map((t) => t.reduce((s, p) => s + p.level, 0) / Math.max(1, t.length));
      const spread = Math.max(...avgs) - Math.min(...avgs);
      score += spread * 4;
    }
    return score;
  };
}

/**
 * Tire des équipes au hasard. Avec des contraintes, on génère beaucoup de répartitions
 * aléatoires et on en choisit une au hasard parmi les meilleures : le résultat reste
 * imprévisible mais respecte au mieux les règles.
 */
export function drawTeams(players: Player[], opts: DrawOptions, rng: Rng = defaultRng): DrawResult {
  const warnings: string[] = [];
  const sizes = teamSizes(players.length, opts);
  if (!sizes.length) return { teams: [], order: [], warnings };
  if (opts.mode === 'size' && players.length < opts.value * 2) {
    warnings.push(`Pas assez de joueurs pour faire plusieurs équipes de ${opts.value}.`);
  }
  if (opts.mode === 'teams' && opts.value > players.length) {
    warnings.push(`Seulement ${players.length} joueurs : ${sizes.length} équipes formées.`);
  }

  const constrained = opts.balance || opts.avoidRepeat || (opts.apart?.length ?? 0) > 0 || (opts.together?.length ?? 0) > 0;
  const attempts = constrained ? 600 : 1;
  const scorer = makeScorer(opts);
  const candidates: { teams: Player[][]; score: number }[] = [];

  for (let a = 0; a < attempts; a++) {
    const sh = shuffle(players, rng);
    // Les tailles sont aussi mélangées pour que l'équipe de 3 ne soit pas toujours la première.
    const sz = shuffle(sizes, rng);
    const teams: Player[][] = [];
    let k = 0;
    for (const s of sz) {
      teams.push(sh.slice(k, k + s));
      k += s;
    }
    candidates.push({ teams, score: constrained ? scorer(teams) : 0 });
  }

  const best = Math.min(...candidates.map((c) => c.score));
  // Tolérance : on garde une part de hasard parmi les répartitions quasi optimales.
  const tolerance = opts.balance ? 1 : 0;
  const pool = candidates.filter((c) => c.score <= best + tolerance + 1e-9);
  const chosen = pick(pool, rng);

  if (best >= 1000) warnings.push('Certaines contraintes « ensemble / séparés » ne peuvent pas toutes être respectées.');
  else if (opts.avoidRepeat && best >= 10 && !opts.balance) warnings.push('Impossible d’éviter toutes les équipes du dernier tirage.');

  const order = shuffle(chosen.teams.map((_, i) => i), rng);
  return { teams: chosen.teams, order, warnings };
}

/** Désigne une personne au hasard (qui commence, qui range, qui paie…). */
export function pickOne<T>(items: T[], rng: Rng = defaultRng): T | undefined {
  return items.length ? pick(items, rng) : undefined;
}

export const TEAM_COLORS = ['#E63946', '#F4EAD5', '#F2B134', '#5BC0EB', '#F08A4B', '#A7D676', '#F28AB2', '#9AD1D4'];

/** Couleur de texte lisible sur la couleur d'équipe (crème ou vert feutre). */
export function inkOn(hex: string): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  return L > 0.18 ? '#0C2A1F' : '#FFF8EC';
}

export function teamVars(color: string): Record<string, string> {
  return { '--team': color, '--team-ink': inkOn(color) };
}

// [nom, genre] puis adjectifs [masculin, féminin] pour accorder correctement.
const NAME_A: [string, 'm' | 'f'][] = [
  ['Les Triples', 'm'], ['Les Bulls', 'm'], ['Les Flèches', 'f'], ['Les Doubles', 'm'], ['Les Cibles', 'f'],
  ['Les Pointes', 'f'], ['Les Fûts', 'm'], ['Les Ailettes', 'f'], ['Les Tireurs', 'm'], ['Les Zemzous', 'm'],
];
const NAME_B: [string, string][] = [
  ['d’Or', 'd’Or'], ['Sauvages', 'Sauvages'], ['Masqués', 'Masquées'], ['du Comptoir', 'du Comptoir'], ['Fantômes', 'Fantômes'],
  ['Furieux', 'Furieuses'], ['du Dimanche', 'du Dimanche'], ['Cosmiques', 'Cosmiques'], ['Tranquilles', 'Tranquilles'],
  ['en Feu', 'en Feu'], ['de Minuit', 'de Minuit'], ['Légendaires', 'Légendaires'],
];

export function teamNames(count: number, rng: Rng = defaultRng): string[] {
  const a = shuffle(NAME_A, rng);
  const b = shuffle(NAME_B, rng);
  return Array.from({ length: count }, (_, i) => {
    const [noun, g] = a[i % a.length];
    const adj = b[i % b.length][g === 'm' ? 0 : 1];
    return `${noun} ${adj}`;
  });
}
