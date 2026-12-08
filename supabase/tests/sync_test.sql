-- Feldgenaues Zusammenführen auf dem Server (sync_push). Erwartet:
-- data = {"lu.0":"max","lu.1":"tim","gegner":"FC A"}, seq_unveraendert = true. Wird zurückgerollt.
begin;
insert into auth.users (id, aud, role, is_anonymous) values ('00000000-0000-4000-8000-0000000000a1', 'authenticated', 'authenticated', true);
create temp table s (seq bigint);
grant all on s to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
select public.create_team('aaaaaaaa-0000-4000-8000-000000000001', 'Team A');
-- Gerät 1
select public.sync_push('[{"t":"matches","id":"m1","team_id":"aaaaaaaa-0000-4000-8000-000000000001","data":{"gegner":"FC A","lu.0":"ben"},"vers":{"gegner":"0000000001000.0000.dev1","lu.0":"0000000001000.0000.dev1"}}]');
-- Gerät 2 (offline): lu.0 neuer, gegner älter, lu.1 neu
select public.sync_push('[{"t":"matches","id":"m1","team_id":"aaaaaaaa-0000-4000-8000-000000000001","data":{"gegner":"ALT","lu.0":"max","lu.1":"tim"},"vers":{"gegner":"0000000000500.0000.dev2","lu.0":"0000000002000.0000.dev2","lu.1":"0000000002000.0000.dev2"}}]');
insert into s select seq from public.matches where id = 'm1';
-- nochmal dasselbe: nichts ändert sich
select public.sync_push('[{"t":"matches","id":"m1","team_id":"aaaaaaaa-0000-4000-8000-000000000001","data":{"lu.0":"max"},"vers":{"lu.0":"0000000002000.0000.dev2"}}]');
select data, (select seq from s) = seq as seq_unveraendert from public.matches where id = 'm1';
rollback;
