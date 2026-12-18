-- Historique commun des parties (à coller dans Supabase > SQL Editor > Run).
create table if not exists public.games (
  id text primary key,
  data jsonb not null,
  finished_at timestamptz not null default now(),
  deleted boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.games enable row level security;
create policy "zays_lecture" on public.games for select to anon using (true);
create policy "zays_ajout" on public.games for insert to anon with check (true);
create policy "zays_modif" on public.games for update to anon using (true) with check (true);
grant select, insert, update on table public.games to anon;
