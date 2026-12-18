import { Header } from '../app';
import { useStored, K, DEFAULTS, write } from '../lib/store';

export function SettingsScreen() {
  const [s, setS] = useStored(K.settings, DEFAULTS.settings);
  const set = (patch: Partial<typeof s>) => setS({ ...s, ...patch });

  const reset = () => {
    if (!confirm('Effacer toutes les données de cette appli sur ce téléphone ?')) return;
    for (const key of Object.values(K)) write(key, null);
  };

  return (
    <>
      <Header title="Réglages" />
      <main class="page">
        <section class="card">
          <label class="field">
            <span>Ton pseudo</span>
            <input value={s.pseudo} maxLength={24} placeholder="ex. Zemzou" onInput={(e) => set({ pseudo: e.currentTarget.value })} />
          </label>
          <p class="hint">Pas de compte, pas de mot de passe : ton pseudo et tes données restent sur ce téléphone.</p>
        </section>
        <section class="card">
          <Toggle label="Annonce vocale des scores" hint="« Cent quarante ! », « Bust », le nom du joueur suivant…" checked={s.voice} onChange={(v) => set({ voice: v })} />
          <Toggle label="Vibration à chaque fléchette" hint="Sur les téléphones qui le permettent." checked={s.haptics} onChange={(v) => set({ haptics: v })} />
          <Toggle label="Garder l’écran allumé pendant une partie" checked={s.keepAwake} onChange={(v) => set({ keepAwake: v })} />
        </section>
        <section class="card">
          <h2 class="h2">Installer sur l’écran d’accueil</h2>
          <p class="hint">
            iPhone : ouvre l’appli dans Safari, touche le bouton Partager puis « Sur l’écran d’accueil ». Android : menu ⋮ de Chrome puis « Installer l’application ».
          </p>
        </section>
        <button class="btn btn-danger" onClick={reset}>Tout effacer sur ce téléphone</button>
      </main>
    </>
  );
}

export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label class="toggle">
      <span>
        <span class="toggle-label">{label}</span>
        {hint && <span class="hint">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} />
    </label>
  );
}
