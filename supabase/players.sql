-- Liste de joueurs commune à toute la bande (à coller dans Supabase > SQL Editor > Run).
create table if not exists public.players (
  id text primary key,
  name text not null,
  level int not null default 3,
  deleted boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.players enable row level security;

create policy "zays_lecture" on public.players for select to anon using (true);
create policy "zays_ajout" on public.players for insert to anon with check (true);
create policy "zays_modif" on public.players for update to anon using (true) with check (true);

-- Les nouveaux projets Supabase n'exposent plus automatiquement les tables à l'API :
grant select, insert, update on table public.players to anon;
