import { describe, it, expect, vi } from 'vitest';
vi.mock('../src/lib/live', () => ({ client: () => Promise.reject(new Error('offline')) }));
import { mergeRosters } from '../src/lib/roster';

const iso = (t: number) => new Date(t).toISOString();
const row = (id: string, name: string, t: number, deleted = false) => ({ id, name, level: 3, deleted, updated_at: iso(t) });

describe('mergeRosters', () => {
  it('récupère les joueurs ajoutés par les autres', () => {
    const r = mergeRosters([], {}, [row('a', 'Lucas', 1000), row('b', 'Inès', 1000)]);
    expect(r.players.map((p) => p.name)).toEqual(['Lucas', 'Inès']);
    expect(r.toPush).toEqual([]);
  });
  it('envoie les joueurs locaux absents de la liste commune', () => {
    const r = mergeRosters([{ id: 'x', name: 'Zemzou', level: 3, updatedAt: 5 }], {}, []);
    expect(r.toPush.map((x) => x.id)).toEqual(['x']);
    expect(r.players.map((p) => p.name)).toEqual(['Zemzou']);
  });
  it('une suppression faite ailleurs retire le joueur', () => {
    const r = mergeRosters([{ id: 'a', name: 'Lucas', level: 3, updatedAt: 1000 }], {}, [row('a', 'Lucas', 2000, true)]);
    expect(r.players).toEqual([]);
  });
  it('une suppression locale plus récente est propagée', () => {
    const r = mergeRosters([], { a: 3000 }, [row('a', 'Lucas', 2000)]);
    expect(r.players).toEqual([]);
    expect(r.toPush[0]).toMatchObject({ id: 'a', deleted: true });
  });
  it('la modification la plus récente gagne', () => {
    const r = mergeRosters([{ id: 'a', name: 'Lucas', level: 5, updatedAt: 3000 }], {}, [row('a', 'Lucas', 2000)]);
    expect(r.players[0].level).toBe(5);
    expect(r.toPush[0]).toMatchObject({ id: 'a', level: 5 });
  });
  it('même prénom créé sur deux téléphones : un seul gardé', () => {
    const r = mergeRosters([{ id: 'mine', name: 'hugo', level: 3, updatedAt: 2000 }], {}, [row('theirs', 'Hugo', 1000)]);
    expect(r.players.length).toBe(1);
    expect(r.players[0].id).toBe('theirs');
  });
});
