-- Scouting-Berichte: gleiche Regeln wie Spiele (Mitglieder lesen, Trainer schreiben, kein Löschen).

create table public.scouts (
  id text primary key check (char_length(id) <= 80),
  team_id uuid not null references public.teams (id) on delete cascade,
  data jsonb not null default '{}' check (octet_length(data::text) < 65536),
  vers jsonb not null default '{}' check (octet_length(vers::text) < 65536),
  seq bigint not null, -- setzt der Trigger private.touch()
  updated_at timestamptz not null default now()
);
create index scouts_team_seq_idx on public.scouts (team_id, seq);
create trigger touch before insert or update on public.scouts for each row execute function private.touch();

revoke all on public.scouts from anon, authenticated;
grant select, insert, update on public.scouts to authenticated;
alter table public.scouts enable row level security;
create policy "Mitglieder lesen" on public.scouts for select to authenticated using (team_id in (select private.my_teams()));
create policy "Trainer legen an" on public.scouts for insert to authenticated with check (team_id in (select private.my_trainer_teams()));
create policy "Trainer ändern" on public.scouts for update to authenticated
  using (team_id in (select private.my_trainer_teams())) with check (team_id in (select private.my_trainer_teams()));

-- sync_push kennt jetzt auch "scouts" (Tabellen ohne Spielbezug gemeinsam behandelt)
create or replace function public.sync_push(p_rows jsonb) returns integer
language plpgsql security invoker set search_path = ''
as $$
declare r jsonb; n integer := 0;
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
    raise exception 'höchstens 500 Zeilen je Aufruf' using errcode = '22023';
  end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    case r ->> 't'
      when 'players' then
        insert into public.players as x (id, team_id, data, vers)
        values (r ->> 'id', (r ->> 'team_id')::uuid, r -> 'data', r -> 'vers')
        on conflict (id) do update set
          data = private.merge_data(x.data, x.vers, excluded.data, excluded.vers),
          vers = private.merge_vers(x.vers, excluded.vers)
        where private.merge_vers(x.vers, excluded.vers) is distinct from x.vers;
      when 'matches' then
        insert into public.matches as x (id, team_id, data, vers)
        values (r ->> 'id', (r ->> 'team_id')::uuid, r -> 'data', r -> 'vers')
        on conflict (id) do update set
          data = private.merge_data(x.data, x.vers, excluded.data, excluded.vers),
          vers = private.merge_vers(x.vers, excluded.vers)
        where private.merge_vers(x.vers, excluded.vers) is distinct from x.vers;
      when 'scouts' then
        insert into public.scouts as x (id, team_id, data, vers)
        values (r ->> 'id', (r ->> 'team_id')::uuid, r -> 'data', r -> 'vers')
        on conflict (id) do update set
          data = private.merge_data(x.data, x.vers, excluded.data, excluded.vers),
          vers = private.merge_vers(x.vers, excluded.vers)
        where private.merge_vers(x.vers, excluded.vers) is distinct from x.vers;
      when 'periods' then
        insert into public.periods as x (id, team_id, match_id, feld, nr, data, vers)
        values (r ->> 'id', (r ->> 'team_id')::uuid, r ->> 'match_id', r ->> 'feld', (r ->> 'nr')::smallint, r -> 'data', r -> 'vers')
        on conflict (id) do update set
          data = private.merge_data(x.data, x.vers, excluded.data, excluded.vers),
          vers = private.merge_vers(x.vers, excluded.vers)
        where private.merge_vers(x.vers, excluded.vers) is distinct from x.vers;
      when 'events' then
        insert into public.events as x (id, team_id, match_id, feld, nr, data, vers)
        values (r ->> 'id', (r ->> 'team_id')::uuid, r ->> 'match_id', r ->> 'feld', (r ->> 'nr')::smallint, r -> 'data', r -> 'vers')
        on conflict (id) do update set
          data = private.merge_data(x.data, x.vers, excluded.data, excluded.vers),
          vers = private.merge_vers(x.vers, excluded.vers)
        where private.merge_vers(x.vers, excluded.vers) is distinct from x.vers;
      else
        raise exception 'unbekannte Tabelle %', r ->> 't' using errcode = '22023';
    end case;
    n := n + 1;
  end loop;
  return n;
end $$;

alter publication supabase_realtime add table public.scouts;
