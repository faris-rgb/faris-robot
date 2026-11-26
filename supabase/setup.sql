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

grant select, insert, update, delete on public.projecten, public.taken to authenticated;

-- Startgegevens: worden bij het eerste account automatisch aan dat account gegeven
create table if not exists public.import_projecten (slug text, naam text);
create table if not exists public.import_taken (project_slug text, titel text, bron text);
alter table public.import_projecten enable row level security;
alter table public.import_taken enable row level security;
insert into public.import_projecten values ('z-coding','Z coding');
insert into public.import_taken values
  ('z-coding','NGO of bedrijf starten: land kiezen en KvK checken','Lijst: wat nog moet voor de website online staat'),
  ('z-coding','Cursussen maken over programmeren (vanaf 2027)','Lijst: wat nog moet voor de website online staat'),
  ('z-coding','zcoding.org kopen','Lijst: wat nog moet voor de website online staat'),
  ('z-coding','Verdeling van je inkomsten vastleggen','Lijst: wat nog moet voor de website online staat'),
  ('z-coding','Kiezen hoe mensen inloggen (e-mail, Google, Microsoft, GitHub, Apple)','Lijst: wat nog moet voor de website online staat'),
  ('z-coding','Kiezen: mails aan klanten met "je" of "u"','Lijst: wat nog moet voor de website online staat'),
  ('z-coding','info@zcoding.org regelen','Lijst: wat nog moet voor de website online staat'),
  ('z-coding','Prijsformule vastleggen: abonnementen + uren + ongeveer €100','Lijst: wat nog moet voor de website online staat'),
  ('z-coding','Privacypagina controleren','Lijst: wat nog moet voor de website online staat'),
  ('z-coding','Kiezen: privacypagina in alle 6 talen of niet','Lijst: wat nog moet voor de website online staat'),
  ('z-coding','De site testen op localhost en zeggen wat anders moet','Lijst: wat nog moet voor de website online staat'),
  ('z-coding','Supabase: wachtwoord kiezen en mail bevestigen','Lijst: wat nog moet voor de website online staat'),
  ('z-coding','Eigen vibe code tool maken (zodra de site online is)','Lijst: wat nog moet voor de website online staat'),
  ('z-coding','Kiezen: algemene voorwaarden ja of nee','Lijst: wat nog moet voor de website online staat');

create or replace function public.robot_import() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.projecten (user_id, slug, naam) select new.id, slug, naam from public.import_projecten on conflict do nothing;
  insert into public.taken (user_id, project_slug, titel, bron) select new.id, project_slug, titel, bron from public.import_taken;
  delete from public.import_projecten; delete from public.import_taken;
  return new;
end $$;
drop trigger if exists robot_import_trigger on auth.users;
create trigger robot_import_trigger after insert on auth.users for each row execute function public.robot_import();
