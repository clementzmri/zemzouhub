/**
 * Liste de joueurs commune à toute la bande : stockée sur ce téléphone (hors ligne) et
 * synchronisée avec la table « players » de Supabase dès qu'il y a du réseau.
 */
import { K, read, write } from './store';
import type { Player } from './teams';
import { uid } from './random';
import { client } from './live';
import { syncHistory } from './sharedHistory';

interface Row {
  id: string;
  name: string;
  level: number;
  deleted: boolean;
  updated_at: string;
}

const now = () => Date.now();
const local = () => read<Player[]>(K.players, []);
const tombs = () => read<Record<string, number>>(K.tombstones, {});

function toRow(p: Player, deleted = false, at = p.updatedAt ?? now()): Row {
  return { id: p.id, name: p.name, level: p.level, deleted, updated_at: new Date(at).toISOString() };
}

export interface SyncStatus {
  ok: boolean;
  msg: string;
  at: number;
}
function status(ok: boolean, msg: string) {
  write<SyncStatus>('rosterStatus', { ok, msg, at: Date.now() });
}

async function push(rows: Row[]) {
  if (!rows.length) return;
  try {
    const sb = await client();
    const { error } = await sb.from('players').upsert(rows);
    if (error) status(false, `Envoi refusé : ${error.message}`);
  } catch (e) {
    status(false, `Hors ligne (${String(e)})`);
  }
}

export function addPlayer(name: string): Player {
  const n = name.trim();
  const existing = local().find((p) => p.name.toLowerCase() === n.toLowerCase());
  if (existing) return existing;
  const p: Player = { id: uid(), name: n, level: 3, updatedAt: now() };
  write(K.players, [...local(), p]);
  push([toRow(p)]);
  return p;
}

export function removePlayer(id: string) {
  const p = local().find((x) => x.id === id);
  write(K.players, local().filter((x) => x.id !== id));
  const t = now();
  write(K.tombstones, { ...tombs(), [id]: t });
  if (p) push([toRow(p, true, t)]);
}

export function setPlayerLevel(id: string, level: number) {
  const list = local().map((p) => (p.id === id ? { ...p, level, updatedAt: now() } : p));
  write(K.players, list);
  const p = list.find((x) => x.id === id);
  if (p) push([toRow(p)]);
}

/** Fusionne la liste locale et la liste commune (la modification la plus récente gagne). */
export function mergeRosters(mine: Player[], tomb: Record<string, number>, rows: Row[]) {
  const byId = new Map(mine.map((p) => [p.id, p]));
  const remoteIds = new Set<string>();
  const toPush: Row[] = [];
  const nextTomb = { ...tomb };
  for (const r of rows) {
    remoteIds.add(r.id);
    const at = Date.parse(r.updated_at) || 0;
    const mineP = byId.get(r.id);
    const dead = tomb[r.id];
    if (dead && dead >= at) {
      if (!r.deleted) toPush.push({ ...r, deleted: true, updated_at: new Date(dead).toISOString() });
      continue;
    }
    if (r.deleted) {
      byId.delete(r.id);
      nextTomb[r.id] = at;
      continue;
    }
    if (!mineP || (mineP.updatedAt ?? 0) < at) byId.set(r.id, { id: r.id, name: r.name, level: r.level, updatedAt: at });
    else if ((mineP.updatedAt ?? 0) > at) toPush.push(toRow(mineP));
  }
  for (const p of byId.values()) if (!remoteIds.has(p.id)) toPush.push(toRow(p, false, p.updatedAt ?? 1));
  for (const [id, at] of Object.entries(tomb)) if (!remoteIds.has(id) && !byId.has(id)) toPush.push({ id, name: '', level: 3, deleted: true, updated_at: new Date(at).toISOString() });
  // Même prénom ajouté sur deux téléphones : on garde le plus ancien.
  const byName = new Map<string, Player>();
  for (const p of [...byId.values()].sort((a, b) => (a.updatedAt ?? 0) - (b.updatedAt ?? 0))) {
    const k = p.name.toLowerCase();
    if (!byName.has(k)) byName.set(k, p);
  }
  const ordered = mine.filter((p) => byName.get(p.name.toLowerCase())?.id === p.id).map((p) => byName.get(p.name.toLowerCase())!);
  for (const p of byName.values()) if (!ordered.includes(p)) ordered.push(p);
  const kept = new Set(ordered.map((p) => p.id));
  const finalPush = toPush.filter((r) => r.deleted || kept.has(r.id));
  for (const p of byId.values())
    if (!kept.has(p.id)) {
      const t = Date.now();
      nextTomb[p.id] = t;
      finalPush.push(toRow(p, true, t));
    }
  return { players: ordered, toPush: finalPush, tomb: nextTomb };
}

let syncing = false;
export async function syncRoster() {
  if (syncing) return;
  syncing = true;
  try {
    const sb = await client();
    const { data, error } = await sb.from('players').select('id,name,level,deleted,updated_at');
    if (error || !data) {
      status(false, `Lecture refusée : ${error?.message ?? 'réponse vide'}`);
      return;
    }
    const res = mergeRosters(local(), tombs(), data as Row[]);
    const before = JSON.stringify(local());
    if (JSON.stringify(res.players) !== before) write(K.players, res.players);
    write(K.tombstones, res.tomb);
    status(true, `${res.players.length} zays dans la liste commune`);
    await push(res.toPush);
  } catch (e) {
    status(false, `Hors ligne (${String(e)})`);
  } finally {
    syncing = false;
  }
}

/** Synchro au démarrage, au retour dans l'appli et toutes les 30 secondes. */
export function startRosterSync() {
  const all = () => {
    syncRoster();
    syncHistory();
  };
  all();
  const onVis = () => document.visibilityState === 'visible' && all();
  document.addEventListener('visibilitychange', onVis);
  const t = setInterval(() => document.visibilityState === 'visible' && all(), 30000);
  return () => {
    document.removeEventListener('visibilitychange', onVis);
    clearInterval(t);
  };
}
