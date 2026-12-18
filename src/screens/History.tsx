import { useEffect, useState } from 'preact/hooks';
import { IconTrash } from '../icons';
import { Header } from '../app';
import { useStored, K, DEFAULTS } from '../lib/store';
import { syncHistory, deleteGame, HistoryStatus } from '../lib/sharedHistory';
import { replay } from '../lib/darts';
import { modeLabel } from './DartsSetup';

interface Agg {
  name: string;
  games: number;
  wins: number;
  x01Darts: number;
  x01Points: number;
  crDarts: number;
  crMarks: number;
  best180: number;
}

export function History() {
  const [history] = useStored(K.history, DEFAULTS.history);
  const [shown, setShown] = useState(10);
  const [sync] = useStored<HistoryStatus | null>('historyStatus', null);
  useEffect(() => {
    syncHistory();
  }, []);
  const agg = new Map<string, Agg>();
  const rows = history.map((g) => {
    const s = replay(g);
    const get = (name: string) => {
      const a = agg.get(name) ?? { name, games: 0, wins: 0, x01Darts: 0, x01Points: 0, crDarts: 0, crMarks: 0, best180: 0 };
      agg.set(name, a);
      return a;
    };
    g.teams.forEach((t, ti) =>
      t.players.forEach((name) => {
        const a = get(name);
        a.games++;
        if (s.winner === ti) a.wins++;
      }),
    );
    for (const p of s.stats) {
      if (!p.darts) continue;
      const a = get(p.name);
      if (g.config.kind === 'x01') {
        a.x01Darts += p.darts;
        a.x01Points += p.points;
        a.best180 += p.max180;
      } else {
        a.crDarts += p.darts;
        a.crMarks += p.marks;
      }
    }
    return { g, s };
  });
  const leaderboard = [...agg.values()].sort((a, b) => b.wins / b.games - a.wins / a.games || b.games - a.games);
  const fmtDate = (t: number) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <>
      <Header title="Historique" />
      <main class="page">
        <p class={`hint sync-line ${sync && !sync.ok ? 'sync-bad' : ''}`}>
          {sync ? (sync.ok ? 'Historique commun à tous les zays' : `Historique commun indisponible : ${sync.msg}`) : 'Synchronisation de l’historique commun…'}
        </p>
        {!history.length && <p class="hint">Les parties terminées apparaîtront ici, avec les statistiques de chacun.</p>}
        {leaderboard.length > 0 && (
          <section class="card">
            <h2 class="h2">Classement</h2>
            <div class="stats-wrap">
              <table class="stats">
                <thead>
                  <tr>
                    <th scope="col">Joueur</th>
                    <th scope="col">Victoires</th>
                    <th scope="col">% vict.</th>
                    <th scope="col">Moy. x01</th>
                    <th scope="col">Marques / volée</th>
                  </tr>
                </thead>
                <tbody>
                  {leaderboard.map((a) => (
                    <tr>
                      <th scope="row">{a.name}</th>
                      <td>
                        {a.wins}/{a.games}
                      </td>
                      <td>{Math.round((a.wins / a.games) * 100)} %</td>
                      <td>{a.x01Darts ? ((a.x01Points / a.x01Darts) * 3).toFixed(1) : '–'}</td>
                      <td>{a.crDarts ? ((a.crMarks / a.crDarts) * 3).toFixed(2) : '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {rows.length > 0 && (
          <section class="card">
            <h2 class="h2">Dernières parties</h2>
            <ul class="history">
              {rows.slice(0, shown).map(({ g, s }) => (
                <li>
                  <span class="dot" style={{ background: s.winner !== null ? g.teams[s.winner].color : '#888' }} aria-hidden="true" />
                  <span class="history-main">
                    <strong>{s.winner !== null ? g.teams[s.winner].name : '—'}</strong>
                    <small>
                      {modeLabel(g.config)} · {g.teams.length} {g.teams.length > 1 ? 'équipes' : 'équipe'} · {fmtDate(g.finishedAt ?? g.createdAt)}
                    </small>
                  </span>
                  <DeleteGame id={g.id} />
                </li>
              ))}
            </ul>
            {rows.length > shown && (
              <button class="btn btn-ghost btn-sm more" onClick={() => setShown(shown + 10)}>
                Voir plus ({rows.length - shown} autres)
              </button>
            )}
          </section>
        )}
      </main>
    </>
  );
}

function DeleteGame({ id }: { id: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      class={'btn btn-xs del-game' + (armed ? ' armed' : '')}
      aria-label={armed ? 'Confirmer la suppression de la partie' : 'Supprimer la partie'}
      onClick={() => (armed ? deleteGame(id) : setArmed(true))}
    >
      {armed ? 'Supprimer ?' : <IconTrash size={16} />}
    </button>
  );
}
