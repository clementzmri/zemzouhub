import { describe, it, expect } from 'vitest';
import { replay, checkout, dartPoints, Game, Dart, GameConfig, BULL, MISS } from '../src/lib/darts';

const D = (seg: number, mult: 1 | 2 | 3 = 1): Dart => ({ seg, mult });
const miss = D(MISS);
const game = (config: GameConfig, players: string[][], darts: Dart[]): Game => ({
  id: 'g',
  createdAt: 0,
  config,
  teams: players.map((p, i) => ({ id: 't' + i, name: 'Équipe ' + i, color: '#000', players: p })),
  darts,
});
const cricket = (variant: 'standard' | 'cutthroat' | 'noscore', targets = [20, 19, 18, 17, 16, 15, BULL]): GameConfig => ({
  kind: 'cricket',
  variant,
  targets,
  maxRounds: 0,
});
const x01 = (start = 501, doubleOut = true, doubleIn = false): GameConfig => ({ kind: 'x01', start, doubleOut, doubleIn, maxRounds: 0 });

describe('rotation des joueurs', () => {
  it('alterne les joueurs dans chaque équipe et gère les équipes de 3', () => {
    const g = game(cricket('standard'), [['A1', 'A2'], ['B1', 'B2', 'B3']], []);
    const order: string[] = [];
    for (let i = 0; i < 12; i++) {
      const s = replay(g);
      order.push(s.current!.player);
      g.darts.push(miss, miss, miss);
    }
    expect(order).toEqual(['A1', 'B1', 'A2', 'B2', 'A1', 'B3', 'A2', 'B1', 'A1', 'B2', 'A2', 'B3']);
  });
});

describe('cricket', () => {
  it('ferme avec un triple et marque les points en standard', () => {
    const g = game(cricket('standard'), [['A'], ['B']], [D(20, 3), D(20, 2), miss]);
    const s = replay(g);
    expect(s.teams[0].marks[20]).toBe(3);
    expect(s.teams[0].score).toBe(40);
    expect(s.current!.team).toBe(1);
  });

  it('cut-throat : les points vont aux adversaires qui n’ont pas fermé', () => {
    const g = game(cricket('cutthroat'), [['A'], ['B'], ['C']], [D(20, 3), D(20, 1), miss, D(20, 3), miss, miss, miss, miss, miss, D(20, 3)]);
    const s = replay(g);
    // A : 1 point de 20 à B et C. Puis B ferme. Puis A tape T20 → seul C est encore ouvert.
    expect(s.teams[0].score).toBe(0);
    expect(s.teams[1].score).toBe(20);
    expect(s.teams[2].score).toBe(20 + 60);
  });

  it('un numéro fermé par tout le monde ne rapporte plus rien', () => {
    const g = game(cricket('standard'), [['A'], ['B']], [D(20, 3), miss, miss, D(20, 3), miss, miss, D(20, 3)]);
    expect(replay(g).teams[0].score).toBe(0);
  });

  it('le bull : simple = 1 marque, double = 2 marques, 25 points', () => {
    const g = game(cricket('standard'), [['A'], ['B']], [D(BULL, 2), D(BULL, 1), D(BULL, 2)]);
    const s = replay(g);
    expect(s.teams[0].marks[BULL]).toBe(3);
    expect(s.teams[0].score).toBe(50);
  });

  it('les numéros hors jeu ne comptent pas', () => {
    const g = game(cricket('standard'), [['A'], ['B']], [D(5, 3), D(14, 3), D(1)]);
    const s = replay(g);
    expect(s.teams[0].marks).toEqual({});
    expect(s.visits[0].value).toBe(0);
  });

  it('cricket exotique avec des numéros personnalisés', () => {
    const g = game(cricket('standard', [3, 7]), [['A'], ['B']], [D(3, 3), D(7, 3)]);
    expect(replay(g).winner).toBe(0);
  });

  it('victoire standard : tout fermé ET au moins autant de points', () => {
    const t = [20, 19];
    // B prend de l'avance en points sur le 20 pendant que A ferme seulement le 19.
    const darts = [D(19, 3), miss, miss, D(20, 3), D(20, 3), miss, D(20, 3), miss, miss];
    const g = game(cricket('standard', t), [['A'], ['B']], darts);
    let s = replay(g);
    expect(s.winner).toBeNull(); // A a tout fermé mais 0 < 60
    expect(s.teams[1].score).toBe(60);
    g.darts.push(D(19, 3)); // B : 19 ouvert pour B → impossible de marquer, B ferme le 19
    s = replay(g);
    expect(s.winner).toBe(1);
  });

  it('victoire cut-throat : tout fermé avec le score le plus bas', () => {
    const t = [20];
    const g = game(cricket('cutthroat', t), [['A'], ['B']], [D(20, 3), D(20, 1)]);
    const s = replay(g);
    expect(s.winner).toBe(0);
    expect(s.current).toBeNull();
  });

  it('limite de tours : classement au score', () => {
    const cfg: GameConfig = { kind: 'cricket', variant: 'standard', targets: [20, 19], maxRounds: 1 };
    const g = game(cfg, [['A'], ['B']], [D(20, 3), D(20, 3), miss, miss, miss, miss]);
    const s = replay(g);
    expect(s.winner).toBe(0);
    expect(s.ranking).toEqual([0, 1]);
  });
});

describe('x01', () => {
  it('compte une volée de 180', () => {
    const g = game(x01(), [['A'], ['B']], [D(20, 3), D(20, 3), D(20, 3)]);
    const s = replay(g);
    expect(s.teams[0].score).toBe(321);
    expect(s.stats.find((p) => p.name === 'A')!.max180).toBe(1);
  });

  it('bust : score négatif → la volée est annulée', () => {
    const g = game(x01(100), [['A'], ['B']], [D(20, 3), miss, miss, miss, miss, miss]);
    expect(replay(g).teams[0].score).toBe(40);
    g.darts.push(D(20, 1), D(20, 3)); // 40-20 = 20 puis -40 → bust
    const s = replay(g);
    expect(s.teams[0].score).toBe(40);
    expect(s.visits.at(-1)!.bust).toBe(true);
    expect(s.current!.team).toBe(1);
    expect(s.stats.find((p) => p.name === 'A')!.points).toBe(60);
  });

  it('double out obligatoire, rester à 1 = bust', () => {
    const g = game(x01(41), [['A'], ['B']], [D(20, 2)]);
    expect(replay(g).visits.at(-1)!.bust).toBe(true);
    const g2 = game(x01(40), [['A'], ['B']], [D(20, 1), D(20, 1)]);
    expect(replay(g2).teams[0].score).toBe(40); // finir sur simple → bust
    const g3 = game(x01(40), [['A'], ['B']], [D(20, 2)]);
    expect(replay(g3).winner).toBe(0);
  });

  it('sans double out on peut finir sur un simple', () => {
    const g = game(x01(40, false), [['A'], ['B']], [D(20, 1), D(20, 1)]);
    expect(replay(g).winner).toBe(0);
  });

  it('finir au bull (double bull = 50)', () => {
    const g = game(x01(50), [['A'], ['B']], [D(BULL, 2)]);
    expect(replay(g).winner).toBe(0);
  });

  it('double in : rien ne compte avant une double', () => {
    const g = game(x01(301, true, true), [['A'], ['B']], [D(20, 3), D(5, 2), D(20, 1)]);
    expect(replay(g).teams[0].score).toBe(301 - 10 - 20);
  });

  it('équipes : le score est partagé et les joueurs alternent', () => {
    const g = game(x01(501), [['A1', 'A2'], ['B1', 'B2']], []);
    for (let i = 0; i < 4; i++) g.darts.push(D(20, 3), D(20, 3), D(20, 3));
    const s = replay(g);
    expect(s.teams[0].score).toBe(141);
    expect(s.stats.find((p) => p.name === 'A2')!.points).toBe(180);
  });
});

describe('checkout', () => {
  it('trouve les finishes classiques', () => {
    const fmt = (r: Dart[] | null) => r?.map((d) => (d.seg === BULL ? (d.mult === 2 ? 'BULL' : '25') : (d.mult === 3 ? 'T' : d.mult === 2 ? 'D' : '') + d.seg)).join(' ');
    expect(fmt(checkout(170, 3, true))).toBe('T20 T20 BULL');
    expect(fmt(checkout(40, 3, true))).toBe('D20');
    expect(fmt(checkout(100, 3, true))).toBe('T20 D20');
    expect(checkout(169, 3, true)).toBeNull();
    expect(checkout(100, 1, true)).toBeNull();
  });

  it('chaque finish proposé est valide (2 à 170)', () => {
    for (let r = 2; r <= 170; r++) {
      const c = checkout(r, 3, true);
      if (!c) continue;
      expect(c.reduce((s, d) => s + dartPoints(d), 0)).toBe(r);
      expect(c.at(-1)!.mult).toBe(2);
    }
    const impossible = [169, 168, 166, 165, 163, 162, 159];
    for (const r of impossible) expect(checkout(r, 3, true)).toBeNull();
  });
});
