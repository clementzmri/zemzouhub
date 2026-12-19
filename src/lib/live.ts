/**
 * Partage en direct d'une partie entre plusieurs téléphones, via Supabase Realtime
 * (canaux « broadcast » + « presence »). Aucune base de données ni compte : un code de
 * salle à 4 lettres et un pseudo suffisent. La clé ci-dessous est la clé publique
 * (« publishable ») du projet : elle est faite pour être embarquée dans l'appli.
 */
import { useEffect, useState } from 'preact/hooks';
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { K, read, write, useStored } from './store';
import type { Game } from './darts';
import { defaultRng, uid } from './random';

const SUPABASE_URL = 'https://grmxpligllqsgtnvsnsz.supabase.co';
const SUPABASE_KEY = 'sb_publishable_hjXJ3CF_CB3N8L53cSs9CQ_a2SQrnEl';

export interface LiveRoom {
  code: string;
  /** Description affichée dans le salon (« Cricket cut-throat · Les Bulls vs Les Fûts »). */
  label?: string;
  /** Vrai quand on vient de rejoindre : on ouvre la partie dès qu'elle arrive. */
  pending?: boolean;
}
/** Une partie en ligne visible dans le salon. */
export interface LobbyGame {
  code: string;
  label: string;
  host: string;
  players: string[];
}
export interface Peer {
  id: string;
  pseudo: string;
}
export type LiveStatus = 'off' | 'connecting' | 'online' | 'error';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export function newRoomCode(): string {
  const c = Array.from({ length: 4 }, () => LETTERS[Math.floor(defaultRng() * LETTERS.length)]).join('');
  return c === 'BULL' ? newRoomCode() : c;
}
export function normalizeCode(s: string): string {
  return s.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
}

export function deviceId(): string {
  let id = read<string | null>(K.deviceId, null);
  if (!id) {
    id = uid();
    write(K.deviceId, id);
  }
  return id;
}

/** Une partie reçue remplace la locale si elle est plus récente. */
export function isNewer(incoming: Game, local: Game | null): boolean {
  if (!local) return true;
  return (incoming.updatedAt ?? incoming.createdAt) > (local.updatedAt ?? local.createdAt);
}

let clientPromise: Promise<SupabaseClient> | null = null;
export function client() {
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } }),
  );
  return clientPromise;
}

// État partagé avec l'interface (un seul canal à la fois pour toute l'appli).
let status: LiveStatus = 'off';
let peers: Peer[] = [];
let lobby: LobbyGame[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

export function useLiveStatus() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, []);
  return { status, peers, lobby };
}

/** À monter une seule fois (dans App) : maintient la connexion tant qu'une salle est active. */
export function useLiveSync() {
  const [room] = useStored<LiveRoom | null>(K.live, null);
  const [settings] = useStored(K.settings, { pseudo: '', voice: false, haptics: true, keepAwake: true });
  const code = room?.code ?? null;
  const pseudo = settings.pseudo || 'Anonyme';

  useEffect(() => {
    if (!code) {
      status = 'off';
      peers = [];
      emit();
      return;
    }
    let channel: RealtimeChannel | null = null;
    let closed = false;
    let lastSent = 0;
    const me = deviceId();
    status = 'connecting';
    emit();

    const sendGame = (g: Game | null) => {
      if (!channel || !g) return;
      lastSent = g.updatedAt ?? g.createdAt;
      channel.send({ type: 'broadcast', event: 'game', payload: { game: g, from: me } });
    };

    const onLocal = (e: Event) => {
      if ((e as CustomEvent).detail !== K.game) return;
      const g = read<Game | null>(K.game, null);
      if (g && (g.updatedAt ?? g.createdAt) > lastSent) sendGame(g);
    };
    window.addEventListener('zh-store', onLocal);

    client()
      .then((sb) => {
        if (closed) return;
        channel = sb.channel('zemzouhub:' + code, { config: { broadcast: { self: false }, presence: { key: me } } });
        channel
          .on('broadcast', { event: 'game' }, ({ payload }) => {
            const g = payload?.game as Game | undefined;
            if (!g || !Array.isArray(g.darts) || !Array.isArray(g.teams)) return;
            const local = read<Game | null>(K.game, null);
            if (isNewer(g, local)) {
              lastSent = g.updatedAt ?? g.createdAt; // pas d'écho
              write(K.game, g);
              const r = read<LiveRoom | null>(K.live, null);
              if (r?.pending) {
                write(K.live, { ...r, pending: false });
                location.hash = '#partie';
              }
            } else if (local && (local.updatedAt ?? 0) > (g.updatedAt ?? 0)) {
              sendGame(local); // on a plus récent : on le renvoie
            }
          })
          .on('broadcast', { event: 'hello' }, () => sendGame(read<Game | null>(K.game, null)))
          .on('presence', { event: 'sync' }, () => {
            const st = channel!.presenceState<{ pseudo: string }>();
            peers = Object.entries(st).map(([id, metas]) => ({ id, pseudo: metas[0]?.pseudo ?? '?' }));
            emit();
          })
          .subscribe(async (s) => {
            if (s === 'SUBSCRIBED') {
              status = 'online';
              emit();
              await channel!.track({ pseudo });
              channel!.send({ type: 'broadcast', event: 'hello', payload: { from: me } });
            } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') {
              status = 'error';
              emit();
            }
          });
      })
      .catch(() => {
        status = 'error';
        emit();
      });

    return () => {
      closed = true;
      window.removeEventListener('zh-store', onLocal);
      channel?.unsubscribe();
      status = 'off';
      peers = [];
      emit();
    };
  }, [code, pseudo]);

  // Salon commun : chaque téléphone y annonce sa partie en ligne, tout le monde voit la liste.
  const label = room?.label ?? '';
  useEffect(() => {
    if (!settings.pseudo) return;
    let ch: RealtimeChannel | null = null;
    let closed = false;
    const me = deviceId();
    client()
      .then((sb) => {
        if (closed) return;
        ch = sb.channel('zemzouhub:salon', { config: { presence: { key: me } } });
        ch.on('presence', { event: 'sync' }, () => {
          const st = ch!.presenceState<{ pseudo: string; room?: string; label?: string }>();
          const byRoom = new Map<string, LobbyGame>();
          for (const metas of Object.values(st)) {
            const m = metas[0];
            if (!m?.room) continue;
            const g = byRoom.get(m.room) ?? { code: m.room, label: m.label || 'Partie', host: m.pseudo, players: [] };
            g.players.push(m.pseudo);
            if (m.label && !g.label) g.label = m.label;
            byRoom.set(m.room, g);
          }
          lobby = [...byRoom.values()];
          emit();
        }).subscribe((s) => {
          if (s === 'SUBSCRIBED') ch!.track({ pseudo, room: code ?? undefined, label: label || undefined });
        });
      })
      .catch(() => {});
    return () => {
      closed = true;
      ch?.unsubscribe();
      lobby = [];
      emit();
    };
  }, [settings.pseudo, code, label]);
}

/** Met la partie courante en ligne (nouvelle salle) pour qu'elle apparaisse chez les zays. */
export function goOnline(label: string) {
  const r = read<LiveRoom | null>(K.live, null);
  write(K.live, { code: r?.code ?? newRoomCode(), label });
}
export function joinRoom(code: string, label?: string) {
  write(K.live, { code, label, pending: true });
}

export function shareLink(code: string): string {
  return `${location.origin}${location.pathname}?salle=${code}`;
}
