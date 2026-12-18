import { describe, it, expect } from 'vitest';
import { drawTeams, teamSizes, Player } from '../src/lib/teams';
import { seeded } from '../src/lib/random';

const mk = (n: number, levels?: number[]): Player[] =>
  Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'J' + i, level: levels?.[i] ?? 3 }));

describe('teamSizes', () => {
  it('7 joueurs en 3 équipes → 3/2/2', () => {
    expect(teamSizes(7, { mode: 'teams', value: 3 })).toEqual([3, 2, 2]);
  });
  it('7 joueurs par 2 → 3 équipes (3/2/2)', () => {
    expect(teamSizes(7, { mode: 'size', value: 2 })).toEqual([3, 2, 2]);
  });
  it('plus d’équipes que de joueurs', () => {
    expect(teamSizes(3, { mode: 'teams', value: 5 })).toEqual([1, 1, 1]);
  });
  it('toutes les combinaisons restent équilibrées', () => {
    for (let n = 1; n <= 30; n++)
      for (let k = 1; k <= 10; k++) {
        for (const mode of ['teams', 'size'] as const) {
          const s = teamSizes(n, { mode, value: k });
          expect(s.reduce((a, b) => a + b, 0)).toBe(n);
          expect(Math.max(...s) - Math.min(...s)).toBeLessThanOrEqual(1);
        }
      }
  });
});

describe('drawTeams', () => {
  it('chaque joueur apparaît exactement une fois (5000 tirages)', () => {
    const rng = seeded(1);
    for (let i = 0; i < 5000; i++) {
      const n = 2 + (i % 15);
      const ps = mk(n);
      const r = drawTeams(ps, { mode: 'teams', value: 1 + (i % 5), balance: false, avoidRepeat: false }, rng);
      const ids = r.teams.flat().map((p) => p.id).sort();
      expect(ids).toEqual(ps.map((p) => p.id).sort());
      expect(r.order.slice().sort()).toEqual(r.teams.map((_, k) => k));
    }
  });

  it('le hasard est équitable : chaque paire se retrouve ensemble ~ aussi souvent', () => {
    const rng = seeded(42);
    const ps = mk(6);
    const together = new Map<string, number>();
    const N = 30000;
    for (let i = 0; i < N; i++) {
      const r = drawTeams(ps, { mode: 'teams', value: 3, balance: false, avoidRepeat: false }, rng);
      for (const t of r.teams) {
        const key = t.map((p) => p.id).sort().join('-');
        together.set(key, (together.get(key) ?? 0) + 1);
      }
    }
    // 15 paires possibles, chacune attendue N*3/15 = 6000 fois.
    expect(together.size).toBe(15);
    for (const v of together.values()) expect(Math.abs(v - 6000)).toBeLessThan(400);
  });

  it('l’équipe de 3 n’est pas toujours la même position', () => {
    const rng = seeded(7);
    const pos = [0, 0, 0];
    for (let i = 0; i < 3000; i++) {
      const r = drawTeams(mk(7), { mode: 'teams', value: 3, balance: false, avoidRepeat: false }, rng);
      pos[r.teams.findIndex((t) => t.length === 3)]++;
    }
    for (const c of pos) expect(c).toBeGreaterThan(800);
  });

  it('respecte « séparés » et « ensemble »', () => {
    const rng = seeded(3);
    for (let i = 0; i < 300; i++) {
      const r = drawTeams(
        mk(8),
        { mode: 'teams', value: 4, balance: false, avoidRepeat: false, apart: [['p0', 'p1']], together: [['p2', 'p3']] },
        rng,
      );
      const teamOf = (id: string) => r.teams.findIndex((t) => t.some((p) => p.id === id));
      expect(teamOf('p0')).not.toBe(teamOf('p1'));
      expect(teamOf('p2')).toBe(teamOf('p3'));
      expect(r.warnings).toEqual([]);
    }
  });

  it('évite de refaire les mêmes duos que le tirage précédent', () => {
    const rng = seeded(9);
    const ps = mk(8);
    let prev = drawTeams(ps, { mode: 'teams', value: 4, balance: false, avoidRepeat: false }, rng).teams.map((t) => t.map((p) => p.id));
    for (let i = 0; i < 200; i++) {
      const r = drawTeams(ps, { mode: 'teams', value: 4, balance: false, avoidRepeat: true, previous: prev }, rng);
      const prevKeys = new Set(prev.map((t) => t.slice().sort().join('-')));
      for (const t of r.teams) expect(prevKeys.has(t.map((p) => p.id).sort().join('-'))).toBe(false);
      prev = r.teams.map((t) => t.map((p) => p.id));
    }
  });

  it('équilibre les niveaux tout en restant aléatoire', () => {
    const rng = seeded(11);
    const ps = mk(8, [5, 5, 4, 4, 2, 2, 1, 1]);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const r = drawTeams(ps, { mode: 'teams', value: 4, balance: true, avoidRepeat: false }, rng);
      const sums = r.teams.map((t) => t.reduce((s, p) => s + p.level, 0));
      expect(Math.max(...sums) - Math.min(...sums)).toBeLessThanOrEqual(1);
      seen.add(r.teams.map((t) => t.map((p) => p.id).sort().join('-')).sort().join('|'));
    }
    expect(seen.size).toBeGreaterThan(3);
  });
});
