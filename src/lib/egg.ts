/** Petit secret de l'appli. Si tu lis ça dans le code : bien joué, mais c'est de la triche. */
import { read, write } from './store';

export interface EggState {
  step: number; // 0 rien, 1 icône trouvée, 2 Bappon ajouté, 3 salle secrète, 4 fini
  doneAt?: number;
  proof?: string;
}
const KEY = 'egg';
export const egg = () => read<EggState>(KEY, { step: 0 });
export const showEgg = (n: number | null) => write<number | null>('eggDialog', n);

function reach(step: number) {
  const s = egg();
  if (s.step < step) write<EggState>(KEY, { ...s, step });
  showEgg(step);
}

export const eggIcon = () => reach(1);

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');

/** Vrai si le prénom tapé est le mot magique (et qu'on a trouvé le premier indice). */
export function eggName(name: string): boolean {
  if (!eggName.is(name) || egg().step < 1) return false;
  reach(2);
  return true;
}
eggName.is = (name: string) => norm(name) === 'mauricebappon';

export function eggCode(code: string): boolean {
  if (code !== 'BULL' || egg().step < 2) return false;
  reach(3);
  return true;
}

export const eggChooserReady = () => egg().step >= 3;

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(-6);
}

export function eggFinish() {
  const s = egg();
  if (s.step < 4) {
    const at = Date.now();
    const pseudo = read<{ pseudo?: string }>('settings', {}).pseudo ?? '';
    write<EggState>(KEY, { step: 4, doneAt: at, proof: `ZH-${hash(`${pseudo}|${at}|tonton`)}` });
  }
  location.hash = '#tonton';
}
