/**
 * Historique commun des parties : gardé sur ce téléphone (hors ligne) et synchronisé
 * avec la table « games » de Supabase, pour que tout le monde voie les mêmes stats.
 */
import { K, read, write } from './store';
import type { Game } from './darts';
import { client } from './live';

interface Row {
  id: string;
  data: Game | null;
  finished_at: string;
  deleted: boolean;
  updated_at: string;
}

const MAX = 300;
const TOMBS = 'historyTombstones';
const local = () => read<Game[]>(K.history, []);
const tombs = () => read<Record<string, number>>(TOMBS, {});
const iso = (t: number) => new Date(t).toISOString();
const when = (g: Game) => g.finishedAt ?? g.createdAt;
const sortGames = (list: Game[]) => [...list].sort((a, b) => when(b) - when(a)).slice(0, MAX);

export interface HistoryStatus {
  ok: boolean;
  msg: string;
  at: number;
}
function status(ok: boolean, msg: string) {
  write<HistoryStatus>('historyStatus', { ok, msg, at: Date.now() });
}

function toRow(g: Game): Row {
  return { id: g.id, data: g, finished_at: iso(when(g)), deleted: false, updated_at: iso(g.updatedAt ?? when(g)) };
}

async function push(rows: Row[]) {
  if (!rows.length) return;
  try {
    const sb = await client();
    const { error } = await sb.from('games').upsert(rows);
    if (error) status(false, `Envoi refusé : ${error.message}`);
  } catch (e) {
    status(false, `Hors ligne (${String(e)})`);
  }
}

export function saveGame(g: Game) {
  write(K.history, sortGames([g, ...local().filter((x) => x.id !== g.id)]));
  const t = tombs();
  if (t[g.id]) {
    const { [g.id]: _, ...rest } = t;
    write(TOMBS, rest);
  }
  push([toRow(g)]);
}

export function deleteGame(id: string) {
  const g = local().find((x) => x.id === id);
  write(K.history, local().filter((x) => x.id !== id));
  const at = Date.now();
  write(TOMBS, { ...tombs(), [id]: at });
  push([{ id, data: g ?? null, finished_at: iso(g ? when(g) : at), deleted: true, updated_at: iso(at) }]);
}

/** Fusionne l'historique local et l'historique commun. */
export function mergeHistory(mine: Game[], tomb: Record<string, number>, rows: Row[]) {
  const byId = new Map(mine.map((g) => [g.id, g]));
  const remote = new Set<string>();
  const toPush: Row[] = [];
  const nextTomb = { ...tomb };
  for (const r of rows) {
    remote.add(r.id);
    const at = Date.parse(r.updated_at) || 0;
    const dead = tomb[r.id];
    if (dead && dead >= at) {
      if (!r.deleted) toPush.push({ ...r, deleted: true, updated_at: iso(dead) });
      byId.delete(r.id);
      continue;
    }
    if (r.deleted) {
      byId.delete(r.id);
      nextTomb[r.id] = at;
      continue;
    }
    const mineG = byId.get(r.id);
    if (!r.data) continue;
    if (!mineG) byId.set(r.id, r.data);
    else {
      const myAt = mineG.updatedAt ?? when(mineG);
      if (myAt < at) byId.set(r.id, r.data);
      else if (myAt > at) toPush.push(toRow(mineG));
    }
  }
  for (const g of byId.values()) if (!remote.has(g.id)) toPush.push(toRow(g));
  return { games: sortGames([...byId.values()]), toPush, tomb: nextTomb };
}

let syncing = false;
export async function syncHistory() {
  if (syncing) return;
  syncing = true;
  try {
    const sb = await client();
    const { data, error } = await sb
      .from('games')
      .select('id,data,finished_at,deleted,updated_at')
      .order('finished_at', { ascending: false })
      .limit(MAX);
    if (error || !data) {
      status(false, `Lecture refusée : ${error?.message ?? 'réponse vide'}`);
      return;
    }
    const res = mergeHistory(local(), tombs(), data as Row[]);
    if (JSON.stringify(res.games.map((g) => g.id)) !== JSON.stringify(local().map((g) => g.id)) || res.games.some((g, i) => g !== local()[i]))
      write(K.history, res.games);
    write(TOMBS, res.tomb);
    status(true, `${res.games.length} parties dans l’historique commun`);
    await push(res.toPush);
  } catch (e) {
    status(false, `Hors ligne (${String(e)})`);
  } finally {
    syncing = false;
  }
}
