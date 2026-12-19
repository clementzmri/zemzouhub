import { useEffect, useRef, useState } from 'preact/hooks';
import { Header } from '../app';
import { TEAM_COLORS, inkOn } from '../lib/teams';
import { eggChooserReady, eggFinish } from '../lib/egg';

/**
 * « Chooser fait maison » : chacun pose un doigt sur l'écran, et après un court
 * compte à rebours l'appli en désigne un au hasard (ou répartit les doigts en équipes).
 * iPhone : 5 doigts maximum en même temps (limite d'iOS) ; Android et iPad : davantage.
 */
interface Finger {
  x: number;
  y: number;
  color: string;
  order: number;
}
type Phase = 'idle' | 'count' | 'done';
type Mode = 'one' | 'teams';

const COUNTDOWN = 2500;
const COLORS = ['#F2B134', '#5BC0EB', '#E63946', '#A7D676', '#F28AB2', '#F08A4B', '#9AD1D4', '#F4EAD5', '#C3A6FF', '#FFE066'];

export function Fingers() {
  const area = useRef<HTMLDivElement>(null);
  const [fingers, setFingers] = useState<Map<number, Finger>>(new Map());
  const [phase, setPhase] = useState<Phase>('idle');
  const [mode, setMode] = useState<Mode>('one');
  const [teams, setTeams] = useState(2);
  const [result, setResult] = useState<Map<number, number>>(new Map()); // id -> index d'équipe (mode équipes) ou 0 = élu
  const [warn, setWarn] = useState('');
  const timer = useRef<number | undefined>(undefined);
  const counter = useRef(0);
  const fingersRef = useRef(fingers);
  fingersRef.current = fingers;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const restart = (n: number) => {
    clearTimeout(timer.current);
    if (phaseRef.current === 'done') return;
    if (n >= 2) {
      setPhase('count');
      timer.current = window.setTimeout(choose, COUNTDOWN);
    } else setPhase('idle');
  };

  const choose = () => {
    const ids = [...fingersRef.current.keys()];
    if (ids.length < 2) return setPhase('idle');
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    const r = new Map<number, number>();
    if (modeRef.current === 'one') r.set(ids[0], 0);
    else ids.forEach((id, i) => r.set(id, i % Math.min(teamsRef.current, ids.length)));
    setResult(r);
    setPhase('done');
    navigator.vibrate?.(80);
  };
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const teamsRef = useRef(teams);
  teamsRef.current = teams;

  useEffect(() => {
    const el = area.current!;
    const pos = (e: PointerEvent) => {
      const b = el.getBoundingClientRect();
      return { x: e.clientX - b.left, y: e.clientY - b.top };
    };
    const down = (e: PointerEvent) => {
      e.preventDefault();
      setWarn('');
      if (phaseRef.current === 'done' && fingersRef.current.size === 0) {
        setPhase('idle');
        setResult(new Map());
        phaseRef.current = 'idle';
      }
      if (phaseRef.current === 'done') return;
      const used = new Set([...fingersRef.current.values()].map((f) => f.color));
      const color = COLORS.find((c) => !used.has(c)) ?? COLORS[counter.current % COLORS.length];
      const next = new Map(fingersRef.current);
      next.set(e.pointerId, { ...pos(e), color, order: counter.current++ });
      fingersRef.current = next;
      setFingers(next);
      restart(next.size);
    };
    const move = (e: PointerEvent) => {
      const f = fingersRef.current.get(e.pointerId);
      if (!f) return;
      e.preventDefault();
      const next = new Map(fingersRef.current);
      next.set(e.pointerId, { ...f, ...pos(e) });
      fingersRef.current = next;
      setFingers(next);
    };
    const up = (e: PointerEvent) => {
      if (!fingersRef.current.has(e.pointerId)) return;
      const next = new Map(fingersRef.current);
      next.delete(e.pointerId);
      fingersRef.current = next;
      if (phaseRef.current === 'done') {
        // On garde l'affichage du résultat tant qu'il reste des doigts, puis on laisse le verdict 2 s.
        setFingers(next);
        return;
      }
      setFingers(next);
      restart(next.size);
    };
    const cancel = (e: PointerEvent) => {
      up(e);
      if (phaseRef.current !== 'done' && /iPhone|iPod/.test(navigator.userAgent)) setWarn('Trop de doigts : l’iPhone en suit 5 au maximum.');
    };
    const block = (e: TouchEvent) => e.preventDefault();
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('touchstart', block, { passive: false });
    el.addEventListener('touchmove', block, { passive: false });
    return () => {
      clearTimeout(timer.current);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
      el.removeEventListener('touchstart', block);
      el.removeEventListener('touchmove', block);
    };
  }, []);

  // Un seul doigt, longtemps… (chut)
  const [grumble, setGrumble] = useState('');
  useEffect(() => {
    setGrumble('');
    if (fingers.size !== 1 || phase !== 'idle' || !eggChooserReady()) return;
    const t = [
      setTimeout(() => setGrumble('…t’es têtu toi'), 6000),
      setTimeout(() => setGrumble('2 doigts j’ai dit !!'), 13000),
      setTimeout(() => setGrumble('Lâche ça wsh'), 20000),
      setTimeout(() => setGrumble('…'), 26000),
      setTimeout(() => eggFinish(), 30000),
    ];
    return () => t.forEach(clearTimeout);
  }, [fingers.size, phase]);

  // Le résultat reste affiché aux positions où les doigts étaient posés.
  const lastPos = useRef(new Map<number, Finger>());
  for (const [id, f] of fingers) lastPos.current.set(id, f);
  const shown: [number, Finger][] = phase === 'done' ? [...result.keys()].map((id) => [id, lastPos.current.get(id)!]) : [...fingers];
  if (phase !== 'done' && fingers.size === 0) lastPos.current.clear();

  const teamColor = (i: number) => TEAM_COLORS[i % TEAM_COLORS.length];
  const hint =
    phase === 'done' ? '' : phase === 'count' ? 'Ne bougez plus…' : fingers.size === 1 ? grumble || 'Il faut au moins 2 doigts' : '';

  return (
    <div class="fingers-screen">
      <Header title="Chooser fait maison" />
      <div class="fingers-opts">
        <div class="segmented small" role="radiogroup" aria-label="Mode">
          <button role="radio" aria-checked={mode === 'one'} onClick={() => setMode('one')}>Désigner 1</button>
          <button role="radio" aria-checked={mode === 'teams'} onClick={() => setMode('teams')}>Équipes</button>
        </div>
        {mode === 'teams' && (
          <div class="segmented small" role="radiogroup" aria-label="Nombre d’équipes">
            {[2, 3, 4].map((n) => (
              <button role="radio" aria-checked={teams === n} onClick={() => setTeams(n)}>{n} éq.</button>
            ))}
          </div>
        )}
      </div>
      <div ref={area} class={`fingers-area phase-${phase}`} aria-label="Zone où poser les doigts">
        <p class="fingers-hint" aria-live="polite">{warn || hint}</p>
        {shown.map(([id, f]) => {
          if (!f) return null;
          const r = result.get(id);
          const chosen = phase === 'done' && mode === 'one' && r === 0;
          const color = phase === 'done' && mode === 'teams' && r !== undefined ? teamColor(r) : f.color;
          return (
            <div
              key={id}
              class={'finger' + (chosen ? ' chosen' : '') + (phase === 'count' ? ' counting' : '')}
              style={{ left: `${f.x}px`, top: `${f.y}px`, '--c': color, '--ink': inkOn(color) }}
            >
              {phase === 'done' && mode === 'teams' && r !== undefined && <span class="finger-label">{r + 1}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
