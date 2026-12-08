-- Synchronisierung: Änderungen feldgenau zusammenführen (je Schlüssel gewinnt der neuere
-- Versionsstempel, Vergleich bytegenau wie in der App) und Live-Benachrichtigung.

-- Neue Angaben übernehmen, wo der Stempel neuer ist als der gespeicherte.
create function private.merge_data(od jsonb, ov jsonb, nd jsonb, nv jsonb) returns jsonb
language sql immutable set search_path = ''
as $$
  select od || coalesce(jsonb_object_agg(e.key, coalesce(nd -> e.key, 'null'::jsonb)), '{}'::jsonb)
  from jsonb_each_text(nv) e
  where ov ->> e.key is null or e.value collate "C" > (ov ->> e.key) collate "C"
$$;

create function private.merge_vers(ov jsonb, nv jsonb) returns jsonb
language sql immutable set search_path = ''
as $$
  select ov || coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
  from jsonb_each(nv) e
  where ov ->> e.key is null or (e.value #>> '{}') collate "C" > (ov ->> e.key) collate "C"
$$;

revoke all on function private.merge_data(jsonb, jsonb, jsonb, jsonb), private.merge_vers(jsonb, jsonb) from public;
grant execute on function private.merge_data(jsonb, jsonb, jsonb, jsonb), private.merge_vers(jsonb, jsonb) to authenticated;

-- Mehrere Zeilen auf einmal hochladen (unveränderte Zeilen werden nicht angefasst). Läuft mit den Rechten des Geräts (RLS gilt):
-- nur Trainer des jeweiligen Teams können schreiben.
-- p_rows: [{ "t": "matches", "id": "...", "team_id": "...", "match_id"?, "feld"?, "nr"?, "data": {}, "vers": {} }]
create function public.sync_push(p_rows jsonb) returns integer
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

revoke all on function public.sync_push(jsonb) from public, anon;
grant execute on function public.sync_push(jsonb) to authenticated;

-- Live-Benachrichtigung über Änderungen (Realtime prüft dabei dieselben Zeilenrechte)
alter publication supabase_realtime add table public.players, public.matches, public.periods, public.events;
