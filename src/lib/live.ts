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
}
export interface Peer {
  id: string;
  pseudo: string;
}
export type LiveStatus = 'off' | 'connecting' | 'online' | 'error';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export function newRoomCode(): string {
  return Array.from({ length: 4 }, () => LETTERS[Math.floor(defaultRng() * LETTERS.length)]).join('');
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
function client() {
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } }),
  );
  return clientPromise;
}

// État partagé avec l'interface (un seul canal à la fois pour toute l'appli).
let status: LiveStatus = 'off';
let peers: Peer[] = [];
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
  return { status, peers };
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
}

export function shareLink(code: string): string {
  return `${location.origin}${location.pathname}?salle=${code}`;
}
