-- Faris' Robot: tabellen, beveiliging (alleen eigen rijen) en realtime
create table if not exists public.projecten (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  slug text not null,
  naam text not null,
  kijkt boolean not null default true,
  bijgewerkt date default current_date,
  unique (user_id, slug)
);
create table if not exists public.taken (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_slug text not null,
  titel text not null,
  deadline date,
  tijd time,
  klaar boolean not null default false,
  verwijderd boolean not null default false,
  bron text,
  gemaakt timestamptz not null default now()
);
alter table public.projecten enable row level security;
alter table public.taken enable row level security;
drop policy if exists "eigen projecten" on public.projecten;
create policy "eigen projecten" on public.projecten for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "eigen taken" on public.taken;
create policy "eigen taken" on public.taken for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
alter publication supabase_realtime add table public.projecten, public.taken;
