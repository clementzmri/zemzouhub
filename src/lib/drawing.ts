import { K, DEFAULTS, read, write, SavedDraw, DrawPrefs } from './store';
import { drawTeams, teamNames, TEAM_COLORS, Player } from './teams';

/** Fait un tirage avec les réglages et règles enregistrés, et le garde comme « dernier tirage ». */
export function makeDraw(here: Player[], prefs: DrawPrefs): SavedDraw {
  const rules = read(K.rules, DEFAULTS.rules);
  const lastDraw = read(K.lastDraw, DEFAULTS.lastDraw);
  const r = drawTeams(here, {
    ...prefs,
    previous: lastDraw?.teams.map((t) => t.playerIds),
    apart: rules.apart,
    together: rules.together,
  });
  const names = prefs.funNames ? teamNames(r.teams.length) : r.teams.map((_, i) => `Équipe ${i + 1}`);
  // Les équipes sont rangées dans l'ordre de passage.
  const saved: SavedDraw = {
    at: Date.now(),
    teams: r.order.map((i, k) => ({ name: names[k], color: TEAM_COLORS[k % TEAM_COLORS.length], playerIds: r.teams[i].map((p) => p.id) })),
    order: r.order.map((_, k) => k),
    warnings: r.warnings,
  };
  write(K.lastDraw, saved);
  write(K.drawHistory, [saved, ...read(K.drawHistory, DEFAULTS.drawHistory)].slice(0, 20));
  return saved;
}
