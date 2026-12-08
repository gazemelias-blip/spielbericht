-- Spielbericht: Teams, Mitglieder, Team-Links und die synchronisierten Tabellen.
-- Zugriff nur über Zeilenrechte (RLS): Mitglieder sehen ihr Team, nur Trainer schreiben.
-- Personen melden sich nicht an: Jedes Gerät bekommt im Hintergrund einen anonymen
-- Supabase-Nutzer und wird über einen geheimen Team-Link Mitglied.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

/* ---------- Teams ---------- */

create table public.teams (
  id uuid primary key,
  name text not null check (char_length(name) between 1 and 60),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.team_members (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('trainer', 'leitung')),
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index team_members_user_idx on public.team_members (user_id);

-- Nur der SHA-256-Hash des Links wird gespeichert, nie der Link selbst.
create table private.team_links (
  token_hash bytea primary key,
  team_id uuid not null references public.teams (id) on delete cascade,
  role text not null check (role in ('trainer', 'leitung')),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index team_links_team_idx on private.team_links (team_id);

/* ---------- Hilfsfunktionen für die Zeilenrechte ---------- */

create function private.my_teams() returns setof uuid
language sql stable security definer set search_path = ''
as $$ select team_id from public.team_members where user_id = (select auth.uid()) $$;

create function private.my_trainer_teams() returns setof uuid
language sql stable security definer set search_path = ''
as $$ select team_id from public.team_members where user_id = (select auth.uid()) and role = 'trainer' $$;

revoke all on function private.my_teams(), private.my_trainer_teams() from public;
grant usage on schema private to authenticated;
grant execute on function private.my_teams(), private.my_trainer_teams() to authenticated;

/* ---------- Synchronisierte Tabellen ---------- */
-- data: Angaben als flache Schlüssel, vers: Versionsstempel je Schlüssel (Zusammenführen
-- feldgenau, siehe src/db/write.ts). seq steigt bei jeder Änderung (Abholen ab Stand X).

create sequence public.sync_seq;

create table public.players (
  id text primary key check (char_length(id) <= 80),
  team_id uuid not null references public.teams (id) on delete cascade,
  data jsonb not null default '{}' check (octet_length(data::text) < 65536),
  vers jsonb not null default '{}' check (octet_length(vers::text) < 65536),
  seq bigint not null, -- setzt der Trigger private.touch()
  updated_at timestamptz not null default now()
);

create table public.matches (
  id text primary key check (char_length(id) <= 80),
  team_id uuid not null references public.teams (id) on delete cascade,
  data jsonb not null default '{}' check (octet_length(data::text) < 65536),
  vers jsonb not null default '{}' check (octet_length(vers::text) < 65536),
  seq bigint not null, -- setzt der Trigger private.touch()
  updated_at timestamptz not null default now(),
  unique (id, team_id)
);

create table public.periods (
  id text primary key check (char_length(id) <= 120),
  team_id uuid not null,
  match_id text not null,
  feld text not null check (char_length(feld) <= 4),
  nr smallint not null check (nr between 1 and 20),
  data jsonb not null default '{}' check (octet_length(data::text) < 65536),
  vers jsonb not null default '{}' check (octet_length(vers::text) < 65536),
  seq bigint not null, -- setzt der Trigger private.touch()
  updated_at timestamptz not null default now(),
  -- ein Abschnitt gehört immer zu einem Spiel desselben Teams
  foreign key (match_id, team_id) references public.matches (id, team_id) on delete cascade
);

create table public.events (
  id text primary key check (char_length(id) <= 80),
  team_id uuid not null,
  match_id text not null,
  feld text not null check (char_length(feld) <= 4),
  nr smallint not null check (nr between 1 and 20),
  data jsonb not null default '{}' check (octet_length(data::text) < 65536),
  vers jsonb not null default '{}' check (octet_length(vers::text) < 65536),
  seq bigint not null, -- setzt der Trigger private.touch()
  updated_at timestamptz not null default now(),
  foreign key (match_id, team_id) references public.matches (id, team_id) on delete cascade
);

create index players_team_seq_idx on public.players (team_id, seq);
create index matches_team_seq_idx on public.matches (team_id, seq);
create index periods_team_seq_idx on public.periods (team_id, seq);
create index events_team_seq_idx on public.events (team_id, seq);
create index periods_match_idx on public.periods (match_id, team_id);
create index events_match_idx on public.events (match_id, team_id);

-- seq/Zeitstempel setzt immer der Server; Team und Spiel einer Zeile ändern sich nie.
create function private.touch() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.seq := nextval('public.sync_seq');
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    new.id := old.id;
    new.team_id := old.team_id;
    if tg_table_name in ('periods', 'events') then
      new.match_id := old.match_id;
    end if;
  end if;
  return new;
end $$;
revoke all on function private.touch() from public;

create trigger touch before insert or update on public.players for each row execute function private.touch();
create trigger touch before insert or update on public.matches for each row execute function private.touch();
create trigger touch before insert or update on public.periods for each row execute function private.touch();
create trigger touch before insert or update on public.events for each row execute function private.touch();

/* ---------- Rechte ---------- */

revoke all on public.teams, public.team_members, public.players, public.matches, public.periods, public.events from anon, authenticated;
revoke all on sequence public.sync_seq from anon, authenticated;
grant select on public.teams, public.team_members to authenticated;
grant delete on public.team_members to authenticated;
grant select, insert, update on public.players, public.matches, public.periods, public.events to authenticated;

alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.players enable row level security;
alter table public.matches enable row level security;
alter table public.periods enable row level security;
alter table public.events enable row level security;
alter table private.team_links enable row level security;

create policy "Mitglieder sehen ihr Team" on public.teams for select to authenticated
  using (id in (select private.my_teams()));

create policy "eigene Mitgliedschaft sehen" on public.team_members for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Team verlassen" on public.team_members for delete to authenticated
  using (user_id = (select auth.uid()));

-- gleiche Regeln für alle vier Daten-Tabellen: lesen = Mitglied, schreiben = Trainer, kein Löschen
do $$
declare t text;
begin
  foreach t in array array['players', 'matches', 'periods', 'events'] loop
    execute format('create policy "Mitglieder lesen" on public.%I for select to authenticated using (team_id in (select private.my_teams()))', t);
    execute format('create policy "Trainer legen an" on public.%I for insert to authenticated with check (team_id in (select private.my_trainer_teams()))', t);
    execute format('create policy "Trainer ändern" on public.%I for update to authenticated using (team_id in (select private.my_trainer_teams())) with check (team_id in (select private.my_trainer_teams()))', t);
  end loop;
end $$;

/* ---------- Team anlegen, Links erzeugen, beitreten ---------- */

create function private.create_team(p_id uuid, p_name text) returns void
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'nicht angemeldet' using errcode = '42501'; end if;
  if (select count(*) from public.teams where created_by = uid) >= 20 then
    raise exception 'zu viele Teams' using errcode = '54000';
  end if;
  insert into public.teams (id, name, created_by) values (p_id, trim(p_name), uid);
  insert into public.team_members (team_id, user_id, role) values (p_id, uid, 'trainer');
end $$;

-- Neuer Link für eine Rolle; ein älterer Link derselben Rolle wird dabei ungültig.
create function private.create_link(p_team uuid, p_role text) returns text
language plpgsql security definer set search_path = ''
as $$
declare token text;
begin
  if p_team not in (select private.my_trainer_teams()) then
    raise exception 'nur Trainer dürfen Links erstellen' using errcode = '42501';
  end if;
  if p_role not in ('trainer', 'leitung') then raise exception 'unbekannte Rolle' using errcode = '22023'; end if;
  update private.team_links set revoked_at = now() where team_id = p_team and role = p_role and revoked_at is null;
  token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into private.team_links (token_hash, team_id, role) values (sha256(convert_to(token, 'UTF8')), p_team, p_role);
  return token;
end $$;

create function private.join_team(p_token text) returns table (team_id uuid, name text, role text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare uid uuid := auth.uid(); l private.team_links;
begin
  if uid is null then raise exception 'nicht angemeldet' using errcode = '42501'; end if;
  select * into l from private.team_links
    where token_hash = sha256(convert_to(coalesce(p_token, ''), 'UTF8')) and revoked_at is null;
  if not found then raise exception 'Link ungültig oder abgelaufen' using errcode = 'P0002'; end if;
  insert into public.team_members as m (team_id, user_id, role) values (l.team_id, uid, l.role)
    on conflict (team_id, user_id) do update
      set role = case when m.role = 'trainer' then 'trainer' else excluded.role end;
  return query
    select t.id, t.name, m.role from public.teams t
    join public.team_members m on m.team_id = t.id and m.user_id = uid
    where t.id = l.team_id;
end $$;

revoke all on function private.create_team(uuid, text), private.create_link(uuid, text), private.join_team(text) from public;
grant execute on function private.create_team(uuid, text), private.create_link(uuid, text), private.join_team(text) to authenticated;

-- schlanke öffentliche Aufrufe (RPC) für die App
create function public.create_team(p_id uuid, p_name text) returns void
language sql security invoker set search_path = '' as $$ select private.create_team(p_id, p_name) $$;
create function public.create_link(p_team uuid, p_role text) returns text
language sql security invoker set search_path = '' as $$ select private.create_link(p_team, p_role) $$;
create function public.join_team(p_token text) returns table (team_id uuid, name text, role text)
language sql security invoker set search_path = '' as $$ select * from private.join_team(p_token) $$;

revoke all on function public.create_team(uuid, text), public.create_link(uuid, text), public.join_team(text) from public, anon;
grant execute on function public.create_team(uuid, text), public.create_link(uuid, text), public.join_team(text) to authenticated;
