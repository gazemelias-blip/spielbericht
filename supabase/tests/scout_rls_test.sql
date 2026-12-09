-- Beweis Scouting: fremdes Team sieht/ändert keine Berichte, Leitung liest nur, Felder werden zusammengeführt.
-- Läuft in einer Transaktion und wird zurückgerollt. Ausgabe "SCOUT-RLS OK".
begin;
insert into auth.users (id, aud, role, is_anonymous) values
  ('00000000-0000-4000-8000-0000000000a1', 'authenticated', 'authenticated', true), -- Trainer Team A
  ('00000000-0000-4000-8000-0000000000b2', 'authenticated', 'authenticated', true), -- Trainer Team B
  ('00000000-0000-4000-8000-0000000000c3', 'authenticated', 'authenticated', true); -- Leitung Team A
set local role authenticated;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
select public.create_team('aaaaaaaa-0000-4000-8000-000000000001', 'Team A');
select public.sync_push('[{"t":"scouts","id":"sA","team_id":"aaaaaaaa-0000-4000-8000-000000000001","data":{"name":"Leo","r.T":4},"vers":{"name":"0000000001000.0000.d1","r.T":"0000000001000.0000.d1"}}]');
select public.sync_push('[{"t":"scouts","id":"sA","team_id":"aaaaaaaa-0000-4000-8000-000000000001","data":{"r.T":5},"vers":{"r.T":"0000000002000.0000.d2"}}]');
select set_config('test.link', public.create_link('aaaaaaaa-0000-4000-8000-000000000001', 'leitung'), true);
do $$ begin
  if (select data from public.scouts where id = 'sA') <> '{"name":"Leo","r.T":5}'::jsonb then raise exception 'FEHLER: Zusammenführen'; end if;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}', true);
select public.create_team('bbbbbbbb-0000-4000-8000-000000000002', 'Team B');
do $$ begin
  if (select count(*) from public.scouts) <> 0 then raise exception 'FEHLER: fremdes Team sieht Scouting'; end if;
  update public.scouts set data = '{}' where id = 'sA';
  begin
    perform public.sync_push('[{"t":"scouts","id":"sA","team_id":"aaaaaaaa-0000-4000-8000-000000000001","data":{"name":"X"},"vers":{"name":"0000000009000.0000.b"}}]');
    raise exception 'FEHLER: fremdes Team konnte schreiben';
  exception when insufficient_privilege then null; end;
  begin
    perform public.sync_push('[{"t":"scouts","id":"sA","team_id":"bbbbbbbb-0000-4000-8000-000000000002","data":{"name":"X"},"vers":{"name":"0000000009000.0000.b"}}]');
    raise exception 'FEHLER: fremdes Team konnte Bericht übernehmen';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c3","role":"authenticated"}', true);
select public.join_team(current_setting('test.link'));
do $$ begin
  if (select count(*) from public.scouts) <> 1 then raise exception 'FEHLER: Leitung sieht Bericht nicht'; end if;
  update public.scouts set data = '{}' where id = 'sA';
  begin
    delete from public.scouts where id = 'sA';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
select case when data = '{"name":"Leo","r.T":5}'::jsonb then 'SCOUT-RLS OK' else 'FEHLER: verändert' end as ergebnis
from public.scouts where id = 'sA';
rollback;
