import { Header, ConfirmButton } from '../app';
import { eggIcon } from '../lib/egg';
import { syncRoster, SyncStatus } from '../lib/roster';
import { useStored, K, DEFAULTS, write } from '../lib/store';

export function SettingsScreen() {
  const [s, setS] = useStored(K.settings, DEFAULTS.settings);
  const set = (patch: Partial<typeof s>) => setS({ ...s, ...patch });

  const reset = () => {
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
        <SyncInfo />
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
        <ConfirmButton class="btn btn-danger" label="Tout effacer sur ce téléphone" confirmLabel="Appuie encore pour tout effacer" onConfirm={reset} />
        <button class="egg-spot" aria-label="?" onClick={eggIcon}>
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M3 21l7-7M14 4l6 6-4 1-3 3-3-3 3-3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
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

function SyncInfo() {
  const [st] = useStored<SyncStatus | null>('rosterStatus', null);
  return (
    <section class="card">
      <h2 class="h2">Liste commune des zays</h2>
      <p class="hint" role="status">
        {!st ? 'Pas encore synchronisée.' : `${st.ok ? 'OK' : 'Problème'} : ${st.msg} (${new Date(st.at).toLocaleTimeString('fr-FR')})`}
      </p>
      <button class="btn btn-ghost btn-sm" onClick={() => syncRoster()}>Synchroniser maintenant</button>
    </section>
  );
}
