import { describe, it, expect, vi } from 'vitest';
vi.mock('../src/lib/live', () => ({ client: async () => { throw new Error('offline'); } }));
import { mergeHistory } from '../src/lib/sharedHistory';
import type { Game } from '../src/lib/darts';

const g = (id: string, at: number, upd = at): Game =>
  ({ id, createdAt: at, finishedAt: at, updatedAt: upd, config: {} as Game['config'], teams: [], darts: [] }) as Game;
const row = (x: Game, deleted = false, upd = x.updatedAt!) => ({ id: x.id, data: x, finished_at: new Date(x.finishedAt!).toISOString(), deleted, updated_at: new Date(upd).toISOString() });

describe('historique commun', () => {
  it('réunit les parties des deux côtés, triées de la plus récente à la plus ancienne', () => {
    const r = mergeHistory([g('a', 100)], {}, [row(g('b', 200))]);
    expect(r.games.map((x) => x.id)).toEqual(['b', 'a']);
    expect(r.toPush.map((x) => x.id)).toEqual(['a']);
  });
  it('une partie supprimée par un pote disparaît', () => {
    const r = mergeHistory([g('a', 100)], {}, [row(g('a', 100), true, 500)]);
    expect(r.games).toEqual([]);
    expect(r.tomb.a).toBe(500);
  });
  it('une partie que j’ai supprimée est supprimée chez tout le monde', () => {
    const r = mergeHistory([], { a: 500 }, [row(g('a', 100))]);
    expect(r.games).toEqual([]);
    expect(r.toPush[0]).toMatchObject({ id: 'a', deleted: true });
  });
  it('ne renvoie rien si tout est déjà à jour', () => {
    const r = mergeHistory([g('a', 100)], {}, [row(g('a', 100))]);
    expect(r.toPush).toEqual([]);
  });
});
