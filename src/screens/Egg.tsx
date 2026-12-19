import { useEffect, useRef, useState } from 'preact/hooks';
import { useStored, read } from '../lib/store';
import { egg, showEgg, EggState } from '../lib/egg';
import { go } from '../app';

const TERMINAL = ['> connexion au cerveau de Zemzou…', '> accès refusé', '> accès refusé', '> accès refusé', '> bon ok vas-y, accès autorisé (t’es relou)'];

function Term() {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= TERMINAL.length) return;
    const t = setTimeout(() => setN(n + 1), n === 0 ? 300 : 550);
    return () => clearTimeout(t);
  }, [n]);
  return (
    <pre class="egg-term" aria-live="polite">
      {TERMINAL.slice(0, n).join('\n')}
      {n < TERMINAL.length && <span class="egg-caret">▌</span>}
    </pre>
  );
}

/** Les fenêtres du secret, affichées par-dessus n'importe quel écran. */
export function EggLayer() {
  const [step] = useStored<number | null>('eggDialog', null);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (step && !d.open) d.showModal();
  }, [step]);
  if (!step) return null;
  const close = () => {
    ref.current?.close();
    showEgg(null);
  };
  return (
    <dialog ref={ref} class="info egg" onClose={() => showEgg(null)}>
      {step === 1 && (
        <>
          <h2>Euh… wesh ?</h2>
          <p>Ah le bâtard, t’es pas censé être là toi. Ce coin-là c’est chez moi, y’a que moi qui y touche.</p>
          <p>Remonte gentiment et fais comme si t’avais rien vu, sinon tu vas hacker tout le système et je vais devoir tout recoder un dimanche.</p>
          <p class="egg-ps">
            PS : et quoi que tu fasses, ajoute surtout pas <strong>Tonton Zemzou</strong> dans les zays. Il est pas invité.
          </p>
          <button class="btn btn-primary" onClick={close}>Ok j’ai rien vu</button>
        </>
      )}
      {step === 2 && (
        <>
          <Term />
          <p>Bon. T’as ajouté le Tonton alors que je t’avais dit de pas le faire. Respect. Je l’ai viré de la liste direct, il a rien à faire là.</p>
          <p>Mais avant de partir, il t’a laissé un mot :</p>
          <blockquote class="egg-quote">
            « Il y a une salle que personne n’ouvre jamais. Son code, c’est le petit rond au milieu de la cible. En anglais, quatre lettres. Tu sais où on tape les codes. »
          </blockquote>
          <button class="btn btn-primary" onClick={close}>Je vais voir</button>
        </>
      )}
      {step === 3 && (
        <>
          <h2>Salle secrète… presque</h2>
          <p>Ok t’es chaud. Dernière épreuve, après je te lâche.</p>
          <p>
            Le Chooser fait maison, il déteste les gens tout seuls. Va le voir tout seul quand même : pose <strong>un seul doigt</strong> et lâche rien pendant 10 secondes. Même s’il râle.
          </p>
          <button
            class="btn btn-primary"
            onClick={() => {
              close();
              go('');
            }}
          >
            J’y vais
          </button>
        </>
      )}
    </dialog>
  );
}

/** La récompense finale. */
export function EggFinal() {
  const s: EggState = egg();
  const pseudo = read<{ pseudo?: string }>('settings', {}).pseudo || 'Toi';
  if (s.step < 4 || !s.doneAt) {
    return (
      <main class="page egg-final">
        <h1 class="egg-title">Bien essayé</h1>
        <p>T’as tapé l’adresse à la main, hacker du dimanche ? Ça marche pas comme ça. Va chercher les indices comme tout le monde.</p>
        <button class="btn btn-primary" onClick={() => go('')}>Retour à l’accueil</button>
      </main>
    );
  }
  const when = new Date(s.doneAt).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  return (
    <main class="page egg-final">
      <div class="egg-confetti" aria-hidden="true">
        {Array.from({ length: 28 }, (_, i) => (
          <i style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 7) * 0.35}s`, background: ['#c8102e', '#f4ead5', '#f2b134', '#5bc0eb'][i % 4] }} />
        ))}
      </div>
      <img class="egg-logo" src="./icons/icon-192.png" alt="" width={96} height={96} />
      <h1 class="egg-title">T’as trouvé le secret</h1>
      <p class="egg-lead">
        Si t’es arrivé là, GG <strong>{pseudo}</strong>. C’était le secret du Zemzou’Hub.
      </p>
      <p>T’as rien gagné, mais t’as toute ma reconnaissance éternelle (enfin, au moins jusqu’à la prochaine soirée).</p>
      <div class="egg-cert">
        <span>Trouvé par</span>
        <strong>{pseudo}</strong>
        <span>le {when}</span>
        <span class="egg-proof">Preuve n° {s.proof}</span>
      </div>
      <p>
        Fais un screen de cette page et envoie-le à <strong>Zemzou</strong>. Et chut : laisse les autres galérer.
      </p>
      <button class="btn btn-ghost" onClick={() => go('')}>Retour à l’accueil</button>
    </main>
  );
}
