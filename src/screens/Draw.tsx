import { teamVars } from '../lib/teams';
import { useState, useMemo } from 'preact/hooks';
import { Header, go } from '../app';
import { useStored, K, DEFAULTS, SavedDraw, write } from '../lib/store';
import { teamSizes, Player, pickOne } from '../lib/teams';
import { IconShuffle, IconShare, IconTarget, IconX, IconDice } from '../icons';
import { Toggle } from './Settings';
import { RosterPicker } from './Roster';
import { makeDraw } from '../lib/drawing';

export function Draw() {
  const [players] = useStored(K.players, DEFAULTS.players);
  const [present] = useStored(K.present, DEFAULTS.present);
  const [prefs, setPrefs] = useStored(K.drawPrefs, DEFAULTS.drawPrefs);
  const [rules] = useStored(K.rules, DEFAULTS.rules);
  const [lastDraw] = useStored(K.lastDraw, DEFAULTS.lastDraw);
  const [view, setView] = useState<'setup' | 'result'>('setup');
  const [drawCount, setDrawCount] = useState(0);

  const here = players.filter((p) => present.includes(p.id));
  const sizes = teamSizes(here.length, prefs);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const doDraw = () => {
    if (here.length < 2) return;
    makeDraw(here, prefs);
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
        <RosterPicker showLevels={prefs.balance} />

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
    const body = `Tirage Zemzou’Hub\n${text}`;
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
