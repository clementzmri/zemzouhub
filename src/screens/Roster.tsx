import { useState } from 'preact/hooks';
import { useStored, K, DEFAULTS } from '../lib/store';
import { addPlayer, removePlayer, setPlayerLevel } from '../lib/roster';
import { eggName } from '../lib/egg';
import { IconPlus, IconTrash, IconCheck } from '../icons';

/** Liste des zays (commune à toute la bande) : on coche les présents, on en ajoute. */
export function RosterPicker({ showLevels = false, title = 'Qui est là ?' }: { showLevels?: boolean; title?: string }) {
  const [players] = useStored(K.players, DEFAULTS.players);
  const [present, setPresent] = useStored(K.present, DEFAULTS.present);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState(false);
  const here = players.filter((p) => present.includes(p.id));

  const add = () => {
    if (!name.trim()) return;
    if (eggName(name)) {
      players.filter((p) => eggName.is(p.name)).forEach((p) => removePlayer(p.id));
      return setName('');
    }
    const p = addPlayer(name);
    if (!present.includes(p.id)) setPresent([...present, p.id]);
    setName('');
  };
  const toggle = (id: string) => setPresent(present.includes(id) ? present.filter((x) => x !== id) : [...present, id]);

  return (
    <section class="card">
      <div class="row-between">
        <h2 class="h2">{title}</h2>
        <span class="count" aria-live="polite">
          {here.length} / {players.length}
        </span>
      </div>
      <form
        class="add-row"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <label class="sr-only" for="new-player">Nom du joueur</label>
        <input id="new-player" value={name} placeholder="Ajouter un zay…" autocomplete="off" enterkeyhint="done" onInput={(e) => setName(e.currentTarget.value)} />
        <button class="btn btn-primary" aria-label="Ajouter" disabled={!name.trim()}>
          <IconPlus />
        </button>
      </form>
      {players.length > 0 && (
        <div class="row-gap quick">
          <button class="btn btn-ghost btn-sm" onClick={() => setPresent(players.map((p) => p.id))}>Tout le monde</button>
          <button class="btn btn-ghost btn-sm" onClick={() => setPresent([])}>Personne</button>
          <button class="btn btn-ghost btn-sm" aria-pressed={editing} onClick={() => setEditing(!editing)}>
            {editing ? 'Terminer' : showLevels ? 'Niveaux / supprimer' : 'Supprimer'}
          </button>
        </div>
      )}
      {editing ? (
        <ul class="people">
          {players.map((p) => (
            <li key={p.id} class="person">
              <span class="person-name">{p.name}</span>
              {showLevels && <Level value={p.level} name={p.name} onChange={(l) => setPlayerLevel(p.id, l)} />}
              <button class="icon-btn danger" aria-label={`Supprimer ${p.name}`} onClick={() => removePlayer(p.id)}>
                <IconTrash size={18} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div class="roster" role="group" aria-label="Joueurs présents">
          {players.map((p) => {
            const on = present.includes(p.id);
            return (
              <button key={p.id} class={'pchip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => toggle(p.id)}>
                {on && <IconCheck size={14} />}
                {p.name}
              </button>
            );
          })}
        </div>
      )}
      {!players.length && <p class="hint">La liste est commune à toute la bande : un zay ajouté ici apparaît chez tout le monde.</p>}
    </section>
  );
}

function Level({ value, name, onChange }: { value: number; name: string; onChange: (v: number) => void }) {
  return (
    <div class="level" role="radiogroup" aria-label={`Niveau de ${name}`}>
      {[1, 2, 3, 4, 5].map((l) => (
        <button key={l} role="radio" aria-checked={value === l} aria-label={`Niveau ${l}`} class={l <= value ? 'filled' : ''} onClick={() => onChange(l)} />
      ))}
    </div>
  );
}
