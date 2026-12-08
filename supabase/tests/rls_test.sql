-- Beweis: Ein fremdes Team sieht und ändert nichts; Leitung liest nur; Links lassen sich sperren.
-- Läuft komplett in einer Transaktion und wird am Ende zurückgerollt (keine Spuren in der DB).
-- Ausführen z. B. mit psql oder über das Supabase-MCP (execute_sql). Ausgabe "RLS-TEST OK".
begin;

insert into auth.users (id, aud, role, is_anonymous) values
  ('00000000-0000-4000-8000-0000000000a1', 'authenticated', 'authenticated', true), -- Trainer Team A
  ('00000000-0000-4000-8000-0000000000b2', 'authenticated', 'authenticated', true), -- Trainer Team B
  ('00000000-0000-4000-8000-0000000000c3', 'authenticated', 'authenticated', true); -- Leitung Team A

set local role authenticated;

-- ---------- Trainer A legt Team A mit Daten an ----------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
select public.create_team('aaaaaaaa-0000-4000-8000-000000000001', 'Team A');
insert into public.players (id, team_id, data) values ('pA', 'aaaaaaaa-0000-4000-8000-000000000001', '{"name":"Ben","nr":"1"}');
insert into public.matches (id, team_id, data) values ('mA', 'aaaaaaaa-0000-4000-8000-000000000001', '{"gegner":"FC Test"}');
insert into public.periods (id, team_id, match_id, feld, nr, data) values ('mA:A1', 'aaaaaaaa-0000-4000-8000-000000000001', 'mA', 'A', 1, '{"lu.0":"pA"}');
insert into public.events (id, team_id, match_id, feld, nr, data) values ('eA', 'aaaaaaaa-0000-4000-8000-000000000001', 'mA', 'A', 1, '{"kind":"goal","sc":"pA"}');
select set_config('test.link_leitung', public.create_link('aaaaaaaa-0000-4000-8000-000000000001', 'leitung'), true);

do $$ begin
  if (select count(*) from public.matches) <> 1 then raise exception 'FEHLER: Trainer A sieht sein Spiel nicht'; end if;
  -- Server setzt Team fest: Umhängen in ein anderes Team wird ignoriert
  update public.matches set team_id = 'bbbbbbbb-0000-4000-8000-000000000002' where id = 'mA';
  if (select team_id from public.matches where id = 'mA') <> 'aaaaaaaa-0000-4000-8000-000000000001' then
    raise exception 'FEHLER: Spiel ließ sich in ein anderes Team verschieben';
  end if;
end $$;

-- ---------- Trainer B (fremdes Team) ----------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}', true);
select public.create_team('bbbbbbbb-0000-4000-8000-000000000002', 'Team B');

do $$
declare n int;
begin
  select (select count(*) from public.teams where id = 'aaaaaaaa-0000-4000-8000-000000000001')
       + (select count(*) from public.players) + (select count(*) from public.matches)
       + (select count(*) from public.periods) + (select count(*) from public.events)
    into n;
  if n <> 0 then raise exception 'FEHLER: fremdes Team sieht % Zeilen von Team A', n; end if;

  update public.matches set data = '{"gegner":"gehackt"}' where id = 'mA';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FEHLER: fremdes Team konnte ein Spiel ändern'; end if;

  begin
    insert into public.matches (id, team_id) values ('mX', 'aaaaaaaa-0000-4000-8000-000000000001');
    raise exception 'FEHLER: fremdes Team konnte in Team A schreiben';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.events (id, team_id, match_id, feld, nr) values ('eX', 'bbbbbbbb-0000-4000-8000-000000000002', 'mA', 'A', 1);
    raise exception 'FEHLER: Ereignis an fremdes Spiel gehängt';
  exception when foreign_key_violation then null;
  end;

  begin
    perform public.create_link('aaaaaaaa-0000-4000-8000-000000000001', 'trainer');
    raise exception 'FEHLER: fremdes Team konnte einen Link für Team A erzeugen';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.join_team('falscher-link');
    raise exception 'FEHLER: falscher Link wurde akzeptiert';
  exception when no_data_found then null;
  end;
end $$;

-- ---------- Leitung von Team A: liest, schreibt nicht ----------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c3","role":"authenticated"}', true);

do $$
declare n int; r record;
begin
  select * into r from public.join_team(current_setting('test.link_leitung'));
  if r.role <> 'leitung' or r.name <> 'Team A' then raise exception 'FEHLER: Beitritt Leitung falsch: %', r; end if;
  if (select count(*) from public.matches) <> 1 or (select count(*) from public.events) <> 1 then
    raise exception 'FEHLER: Leitung sieht die Daten von Team A nicht';
  end if;
  if (select count(*) from public.teams) <> 1 then raise exception 'FEHLER: Leitung sieht fremde Teams'; end if;

  update public.matches set data = '{"gegner":"geändert"}' where id = 'mA';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FEHLER: Leitung konnte ändern'; end if;

  begin
    insert into public.players (id, team_id) values ('pX', 'aaaaaaaa-0000-4000-8000-000000000001');
    raise exception 'FEHLER: Leitung konnte Spieler anlegen';
  exception when insufficient_privilege then null;
  end;

  begin
    delete from public.matches where id = 'mA';
    raise exception 'FEHLER: Löschen ist erlaubt';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ---------- neuer Link sperrt den alten ----------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
select public.create_link('aaaaaaaa-0000-4000-8000-000000000001', 'leitung');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}', true);
do $$ begin
  begin
    perform public.join_team(current_setting('test.link_leitung'));
    raise exception 'FEHLER: gesperrter Link funktioniert noch';
  exception when no_data_found then null;
  end;
end $$;

-- ---------- ohne Gerätekennung (anon) gar kein Zugriff ----------
set local role anon;
do $$ begin
  begin
    perform 1 from public.matches;
    raise exception 'FEHLER: anon kann Spiele lesen';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.join_team('x');
    raise exception 'FEHLER: anon kann beitreten';
  exception when insufficient_privilege then null;
  end;
end $$;

select 'RLS-TEST OK' as ergebnis;
rollback;
