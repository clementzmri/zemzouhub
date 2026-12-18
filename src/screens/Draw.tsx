import { teamVars } from '../lib/teams';
import { useState, useMemo } from 'preact/hooks';
import { Header, go } from '../app';
import { useStored, K, DEFAULTS, SavedDraw, write } from '../lib/store';
import { drawTeams, teamSizes, teamNames, TEAM_COLORS, Player, pickOne } from '../lib/teams';
import { uid } from '../lib/random';
import { IconPlus, IconTrash, IconShuffle, IconShare, IconTarget, IconX, IconDice, IconCheck } from '../icons';
import { Toggle } from './Settings';

export function Draw() {
  const [players, setPlayers] = useStored(K.players, DEFAULTS.players);
  const [present, setPresent] = useStored(K.present, DEFAULTS.present);
  const [prefs, setPrefs] = useStored(K.drawPrefs, DEFAULTS.drawPrefs);
  const [rules, setRules] = useStored(K.rules, DEFAULTS.rules);
  const [lastDraw, setLastDraw] = useStored(K.lastDraw, DEFAULTS.lastDraw);
  const [history, setHistory] = useStored(K.drawHistory, DEFAULTS.drawHistory);
  const [view, setView] = useState<'setup' | 'result'>('setup');
  const [name, setName] = useState('');
  const [editing, setEditing] = useState(false);
  const [drawCount, setDrawCount] = useState(0);

  const here = players.filter((p) => present.includes(p.id));
  const sizes = teamSizes(here.length, prefs);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const add = () => {
    const n = name.trim();
    if (!n) return;
    if (players.some((p) => p.name.toLowerCase() === n.toLowerCase())) {
      const existing = players.find((p) => p.name.toLowerCase() === n.toLowerCase())!;
      if (!present.includes(existing.id)) setPresent([...present, existing.id]);
      setName('');
      return;
    }
    const p: Player = { id: uid(), name: n, level: 3 };
    setPlayers([...players, p]);
    setPresent([...present, p.id]);
    setName('');
  };

  const toggle = (id: string) => setPresent(present.includes(id) ? present.filter((x) => x !== id) : [...present, id]);
  const remove = (id: string) => {
    setPlayers(players.filter((p) => p.id !== id));
    setPresent(present.filter((x) => x !== id));
    setRules({
      apart: rules.apart.filter((r) => !r.includes(id)),
      together: rules.together.filter((r) => !r.includes(id)),
    });
  };
  const setLevel = (id: string, level: number) => setPlayers(players.map((p) => (p.id === id ? { ...p, level } : p)));

  const doDraw = () => {
    if (here.length < 2) return;
    const r = drawTeams(here, {
      ...prefs,
      previous: lastDraw?.teams.map((t) => t.playerIds),
      apart: rules.apart,
      together: rules.together,
    });
    const names = prefs.funNames ? teamNames(r.teams.length) : r.teams.map((_, i) => `Équipe ${i + 1}`);
    // Les équipes sont rangées dans l'ordre de passage.
    const saved: SavedDraw = {
      at: Date.now(),
      teams: r.order.map((i, k) => ({ name: names[k], color: TEAM_COLORS[k % TEAM_COLORS.length], playerIds: r.teams[i].map((p) => p.id) })),
      order: r.order.map((_, k) => k),
      warnings: r.warnings,
    };
    setLastDraw(saved);
    setHistory([saved, ...history].slice(0, 20));
    setDrawCount((c) => c + 1);
    setView('result');
    if (navigator.vibrate) navigator.vibrate([20, 40, 20]);
  };

  if (view === 'result' && lastDraw) {
    return <DrawResult draw={lastDraw} byId={byId} onRedraw={doDraw} onEdit={() => setView('setup')} key={drawCount} />;
  }

  const activeRules = rules.apart.length + rules.together.length;

  return (
    <>
      <Header
        title="Tirage d’équipes"
        right={
          lastDraw && (
            <button class="btn btn-ghost btn-sm" onClick={() => setView('result')}>
              Dernier tirage
            </button>
          )
        }
      />
      <main class="page with-dock">
        <section class="card">
          <div class="row-between">
            <h2 class="h2">Qui est là ?</h2>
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
                {editing ? 'Terminer' : prefs.balance ? 'Niveaux / supprimer' : 'Supprimer'}
              </button>
            </div>
          )}
          {editing ? (
            <ul class="people">
              {players.map((p) => (
                <li key={p.id} class="person">
                  <span class="person-name">{p.name}</span>
                  {prefs.balance && <Level value={p.level} name={p.name} onChange={(l) => setLevel(p.id, l)} />}
                  <button class="icon-btn danger" aria-label={`Supprimer ${p.name}`} onClick={() => remove(p.id)}>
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
          {!players.length && <p class="hint">Ajoute les joueurs une seule fois : ils resteront enregistrés pour les prochaines soirées.</p>}
        </section>

        <section class="card">
          <h2 class="h2">Format</h2>
          <div class="segmented" role="radiogroup" aria-label="Type de tirage">
            <button role="radio" aria-checked={prefs.mode === 'teams'} onClick={() => setPrefs({ ...prefs, mode: 'teams' })}>
              Nombre d’équipes
            </button>
            <button role="radio" aria-checked={prefs.mode === 'size'} onClick={() => setPrefs({ ...prefs, mode: 'size' })}>
              Joueurs par équipe
            </button>
          </div>
          <Stepper
            label={prefs.mode === 'teams' ? 'équipes' : 'joueurs par équipe'}
            value={prefs.value}
            min={1}
            max={12}
            onChange={(v) => setPrefs({ ...prefs, value: v })}
          />
          <p class="preview" aria-live="polite">
            {here.length < 2
              ? 'Coche au moins 2 joueurs.'
              : `${sizes.length} équipe${sizes.length > 1 ? 's' : ''} : ${sizes.join(' · ')} joueurs`}
          </p>
          <Toggle
            label="Pas les mêmes équipes que la dernière fois"
            checked={prefs.avoidRepeat}
            onChange={(v) => setPrefs({ ...prefs, avoidRepeat: v })}
          />
          <Toggle
            label="Équilibrer selon le niveau"
            hint={prefs.balance ? 'Règle les niveaux (1 à 5) via « Niveaux / supprimer ».' : undefined}
            checked={prefs.balance}
            onChange={(v) => setPrefs({ ...prefs, balance: v })}
          />
          <Toggle label="Noms d’équipes rigolos" checked={prefs.funNames} onChange={(v) => setPrefs({ ...prefs, funNames: v })} />
          <details class="rules">
            <summary>Règles spéciales {activeRules > 0 && <span class="badge">{activeRules}</span>}</summary>
            <RulesEditor players={players} />
          </details>
        </section>

        <PickSomeone players={here} />
      </main>
      <div class="dock">
        <button class="btn btn-primary btn-xl" disabled={here.length < 2} onClick={doDraw}>
          <IconShuffle /> Tirer au sort
        </button>
      </div>
    </>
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

export function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div class="stepper">
      <button class="btn btn-ghost" aria-label="Moins" disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>
        −
      </button>
      <span class="stepper-value">
        <strong>{value}</strong> {label}
      </span>
      <button class="btn btn-ghost" aria-label="Plus" disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>
        +
      </button>
    </div>
  );
}

function RulesEditor({ players }: { players: Player[] }) {
  const [rules, setRules] = useStored(K.rules, DEFAULTS.rules);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [kind, setKind] = useState<'apart' | 'together'>('apart');
  const name = (id: string) => players.find((p) => p.id === id)?.name ?? '?';
  const addRule = () => {
    if (!a || !b || a === b) return;
    setRules({ ...rules, [kind]: [...rules[kind], [a, b]] });
    setA('');
    setB('');
  };
  const del = (k: 'apart' | 'together', i: number) => setRules({ ...rules, [k]: rules[k].filter((_, j) => j !== i) });
  return (
    <div class="rules-body">
      <ul class="rule-list">
        {(['apart', 'together'] as const).flatMap((k) =>
          rules[k].map(([x, y], i) => (
            <li key={k + i}>
              <span>
                <strong>{name(x)}</strong> {k === 'apart' ? 'jamais avec' : 'toujours avec'} <strong>{name(y)}</strong>
              </span>
              <button class="icon-btn" aria-label="Supprimer la règle" onClick={() => del(k, i)}>
                <IconX size={16} />
              </button>
            </li>
          )),
        )}
      </ul>
      <div class="rule-form">
        <label class="sr-only" for="rule-a">Premier joueur</label>
        <select id="rule-a" value={a} onChange={(e) => setA(e.currentTarget.value)}>
          <option value="">Joueur…</option>
          {players.map((p) => (
            <option value={p.id}>{p.name}</option>
          ))}
        </select>
        <label class="sr-only" for="rule-kind">Type de règle</label>
        <select id="rule-kind" value={kind} onChange={(e) => setKind(e.currentTarget.value as 'apart' | 'together')}>
          <option value="apart">jamais avec</option>
          <option value="together">toujours avec</option>
        </select>
        <label class="sr-only" for="rule-b">Second joueur</label>
        <select id="rule-b" value={b} onChange={(e) => setB(e.currentTarget.value)}>
          <option value="">Joueur…</option>
          {players.filter((p) => p.id !== a).map((p) => (
            <option value={p.id}>{p.name}</option>
          ))}
        </select>
        <button class="btn btn-ghost btn-sm" disabled={!a || !b} onClick={addRule}>Ajouter la règle</button>
      </div>
    </div>
  );
}

const QUESTIONS = ['Qui commence ?', 'Qui va chercher les boissons ?', 'Qui range ?', 'Qui choisit le prochain jeu ?'];

function PickSomeone({ players }: { players: Player[] }) {
  const [q, setQ] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  if (players.length < 2) return null;
  return (
    <section class="card pick">
      <h2 class="h2">
        <IconDice size={18} /> Désigner quelqu’un
      </h2>
      <div class="chips">
        {QUESTIONS.map((t, i) => (
          <button class="chip" aria-pressed={q === i} onClick={() => setQ(i)}>{t}</button>
        ))}
      </div>
      <button class="btn btn-ghost" onClick={() => setChosen(pickOne(players)!.name)}>Tirer un nom</button>
      {chosen && (
        <p class="pick-result" aria-live="polite" key={chosen + Math.random()}>
          {QUESTIONS[q].replace(' ?', '')} : <strong>{chosen}</strong>
        </p>
      )}
    </section>
  );
}

function DrawResult({ draw, byId, onRedraw, onEdit }: { draw: SavedDraw; byId: Map<string, Player>; onRedraw: () => void; onEdit: () => void }) {
  const text = draw.teams.map((t, i) => `${i + 1}. ${t.name} : ${t.playerIds.map((id) => byId.get(id)?.name ?? '?').join(', ')}`).join('\n');
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const body = `Tirage zemzou’hub\n${text}`;
    try {
      if (navigator.share) await navigator.share({ text: body });
      else {
        await navigator.clipboard.writeText(body);
        setCopied(true);
      }
    } catch {
      /* partage annulé */
    }
  };
  const playDarts = () => {
    write('dartsFromDraw', draw.at);
    go('flechettes');
  };
  return (
    <>
      <Header title="Les équipes" back="" right={<button class="btn btn-ghost btn-sm" onClick={onEdit}>Modifier</button>} />
      <main class="page with-dock">
        {draw.warnings.map((w) => (
          <p class="warning" role="status">{w}</p>
        ))}
        <ol class="teams-result">
          {draw.teams.map((t, i) => (
            <li class="team-card" style={{ ...teamVars(t.color), '--i': i }}>
              <div class="team-head">
                <span class="team-num">{i + 1}</span>
                <span class="team-name">{t.name}</span>
                <span class="team-size">{t.playerIds.length} joueur{t.playerIds.length > 1 ? 's' : ''}</span>
              </div>
              <ul class="team-players">
                {t.playerIds.map((id) => (
                  <li>{byId.get(id)?.name ?? 'Joueur supprimé'}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
        <p class="hint center">Les équipes sont rangées dans l’ordre de passage, lui aussi tiré au sort.</p>
        <div class="row-gap center">
          <button class="btn btn-ghost" onClick={share}>
            <IconShare size={18} /> {copied ? 'Copié !' : 'Partager'}
          </button>
          <button class="btn btn-ghost" onClick={onRedraw}>
            <IconShuffle size={18} /> Relancer
          </button>
        </div>
      </main>
      <div class="dock">
        <button class="btn btn-primary btn-xl" onClick={playDarts}>
          <IconTarget /> Jouer aux fléchettes
        </button>
      </div>
    </>
  );
}
