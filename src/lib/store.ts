import { useEffect, useState, useCallback } from 'preact/hooks';
import type { Player } from './teams';
import type { Game } from './darts';

const PREFIX = 'zh.';
const EVT = 'zh-store';

export function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function write<T>(key: string, value: T) {
  try {
    if (value === undefined || value === null) localStorage.removeItem(PREFIX + key);
    else localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* stockage plein ou désactivé : on continue en mémoire */
  }
  window.dispatchEvent(new CustomEvent(EVT, { detail: key }));
}

/** État persistant dans le téléphone, partagé entre tous les écrans. */
export function useStored<T>(key: string, fallback: T): [T, (v: T | ((old: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => read(key, fallback));
  useEffect(() => {
    const on = (e: Event) => {
      if ((e as CustomEvent).detail === key) setValue(read(key, fallback));
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === PREFIX + key) setValue(read(key, fallback));
    };
    window.addEventListener(EVT, on);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(EVT, on);
      window.removeEventListener('storage', onStorage);
    };
  }, [key]);
  const set = useCallback(
    (v: T | ((old: T) => T)) => {
      const next = typeof v === 'function' ? (v as (o: T) => T)(read(key, fallback)) : v;
      write(key, next);
    },
    [key],
  );
  return [value, set];
}

// ---------------------------------------------------------------------------
// Schéma des données locales

export interface SavedDraw {
  at: number;
  teams: { name: string; color: string; playerIds: string[] }[];
  order: number[];
  warnings: string[];
}

export interface DrawPrefs {
  mode: 'teams' | 'size';
  value: number;
  balance: boolean;
  avoidRepeat: boolean;
  funNames: boolean;
}

export interface Rules {
  apart: [string, string][];
  together: [string, string][];
}

export interface Settings {
  pseudo: string;
  voice: boolean;
  haptics: boolean;
  keepAwake: boolean;
}

export const K = {
  players: 'players',
  present: 'present',
  drawPrefs: 'drawPrefs',
  lastDraw: 'lastDraw',
  drawHistory: 'drawHistory',
  rules: 'rules',
  game: 'game',
  history: 'history',
  settings: 'settings',
  dartsPrefs: 'dartsPrefs',
  live: 'live',
  tombstones: 'playerTombstones',
  deviceId: 'deviceId',
} as const;

export const DEFAULTS = {
  players: [] as Player[],
  present: [] as string[],
  drawPrefs: { mode: 'teams', value: 2, balance: false, avoidRepeat: true, funNames: true } as DrawPrefs,
  lastDraw: null as SavedDraw | null,
  drawHistory: [] as SavedDraw[],
  rules: { apart: [], together: [] } as Rules,
  game: null as Game | null,
  history: [] as Game[],
  settings: { pseudo: '', voice: false, haptics: true, keepAwake: true } as Settings,
};
